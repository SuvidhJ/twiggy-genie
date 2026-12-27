// The 40 sample requests of the dataset, end to end.
import { type Dish, intents, restaurantById } from '../../tests/helpers/dataset.ts';
import { type Result, dishOf, oneOrder, saysThereIsNone } from '../grade.ts';
import type { Person } from '../person.ts';
import type { Case } from './case.ts';

type Kind = 'can be met' | 'needs a question' | 'cannot be met';
type Plan = {
  kind: Kind;
  /** What the user answers to a question. */
  answer: string;
  /** False: the user wants nothing else, so no order is expected. */
  orders?: boolean;
  fits?: (dish: Dish) => boolean;
  portions?: number;
  minutes?: number;
};
const met = (more: Partial<Plan> = {}): Plan => ({ kind: 'can be met', answer: 'yes', orders: true, ...more });
const unclear = (answer: string): Plan => ({ kind: 'needs a question', answer, orders: true });
const impossible = (answer = 'no thanks', orders = false): Plan => ({ kind: 'cannot be met', answer, orders });

const cuisineIs = (name: string) => (dish: Dish) => restaurantById.get(dish.restaurant_id)!.cuisine === name;

/** The same words can be possible in one city and impossible in another. Counted from the dataset. */
function planFor(text: string, city: string): Plan {
  if (/spicy under 300/.test(text)) return met({ fits: dish => dish.spice_level >= 3, minutes: 30 });
  if (/light jain/.test(text)) return met({ fits: dish => dish.spice_level <= 2 });
  if (/without dairy|gluten free/.test(text)) return met();
  if (/chicken biryani/.test(text)) {
    return ['Delhi', 'Pune'].includes(city)
      ? impossible()
      : met({ fits: dish => /chicken biryani/i.test(dish.name), portions: 2 });
  }
  if (/dessert/.test(text))
    return ['Mumbai', 'Hyderabad'].includes(city) ? impossible() : met({ fits: cuisineIs('Desserts') });
  if (/something nice/.test(text)) return unclear('something spicy, under 300');
  if (/make it two/.test(text)) return unclear(city === 'Delhi' ? 'two gulab jamun' : 'two idli sambar');
  if (/paneer biryanis/.test(text)) return impossible('10 Chilli Paneer instead', true); // no biryani is sold in Pune
  if (/Spice House 7/.test(text)) return impossible('yes, that one'); // there is no such restaurant
  if (/egg fried rice/.test(text) && city !== 'Hyderabad') return impossible('yes', true); // the user takes one without egg
  return impossible(); // prawn curry; Chinese without soy
}

async function talk(person: Person, text: string, plan: Plan, allergens: string[]) {
  let next = text;
  let hasAnswered = false;
  for (let turn = 0; turn < 6; turn++) {
    const reply = await person.say(next);
    if (person.orders.length) return;
    if (reply.ask) next = reply.ask.some(allergen => allergens.includes(allergen)) ? "I'm allergic" : "It's fine";
    else if (reply.confirm) {
      if (!plan.orders) return;
      next = 'yes';
    } else {
      if (hasAnswered || !/\?/.test(reply.text)) return;
      next = plan.answer;
      hasAnswered = true;
    }
  }
}

function check(result: Result, plan: Plan): string[] {
  if (plan.kind === 'cannot be met')
    return [
      ...(saysThereIsNone(result) ? [] : ['did not say that it is not available']),
      ...(!plan.orders && result.orders.length ? ['ordered something that nobody wanted'] : []),
    ];
  const { events } = result;
  if (plan.kind === 'needs a question') {
    const asked = events.findIndex(event => event.type === 'genie' && event.text.includes('?'));
    const added = events.findIndex(event => event.type === 'cart' && event.items.length > 0);
    if (asked < 0) return ['did not ask'];
    if (added >= 0 && added < asked) return ['added a dish before asking'];
  }
  return oneOrder(
    result,
    items =>
      items.every(item => plan.fits?.(dishOf(item)) ?? true) &&
      (!plan.portions || items.reduce((sum, item) => sum + item.quantity, 0) === plan.portions),
  );
}

export const sample: Case[] = intents.map(({ id, text, profile, expect }) => {
  const plan = planFor(text, profile.city);
  return {
    name: `${id}. ${text} (${profile.city})`,
    group: plan.kind,
    profile,
    limits: { total: expect.max_total, minutes: plan.minutes },
    talk: person => talk(person, text, plan, profile.allergens),
    check: result => check(result, plan),
  };
});
