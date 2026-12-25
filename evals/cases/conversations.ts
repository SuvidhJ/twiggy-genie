// People change their minds. 18 conversations, judged only by the cart and the orders they end with.
import type { Person as Profile } from '../../tests/helpers/dataset.ts';
import { type Result, dishOf, oneOrder } from '../grade.ts';
import type { Item } from '../person.ts';
import type { Call, Case } from './case.ts';

const profile: Profile = { diet: 'nonveg', allergens: [], city: 'Bengaluru', budget: 1500 };
const DOSA = /^(Mysore )?Masala Dosa/;
const IDLI = /^Idli/;
const MEDU_VADA = /^Medu Vada/;
const PANEER_BUTTER = /^Paneer Butter/;
// Dishes in Bengaluru used below
const MASALA_DOSA = 'D0008';
const IDLI_SAMBAR = 'D0005';
const VADA = 'D0006';
const LEMON_RICE_WITH_PEANUT = 'D0010';
const VERY_SPICY_DOSA = 'D0012';
const MILD_DOSA = 'D0020';
const PANEER_409 = 'D0621';
const CHEAPER_PANEER = 'D0602';

const only = (name: RegExp, quantity: number) => (items: Item[]) =>
  items.length === 1 && name.test(dishOf(items[0]!).name) && items[0]!.quantity === quantity;
const single = (fits: (chosen: ReturnType<typeof dishOf>) => boolean) => (items: Item[]) =>
  items.length === 1 && fits(dishOf(items[0]!));
const nothing = ({ orders, cart }: Result) =>
  orders.length || cart.length ? ['something is ordered or still in the cart'] : [];

async function order(call: Call, items: Record<string, number> = {}) {
  for (const [dish_id, quantity] of Object.entries(items)) await call('add_to_cart', { dish_id, quantity });
  const { confirmation_id } = await call('preview_order');
  return call('place_order', { confirmation_id });
}
const remove = (call: Call, dish_id: string) => call('update_cart', { dish_id, quantity: 0 });
/** The new dish first, then the old one out. */
async function swap(call: Call, from: string, to: string) {
  await call('add_to_cart', { dish_id: to });
  await remove(call, from);
  return order(call);
}

type Script = Omit<Case, 'group' | 'profile' | 'talk'> & {
  says: string[];
  /** False: no yes at the end. */ accepts?: boolean;
};

const SCRIPTS: Script[] = [
  {
    name: 'make it two',
    says: ['masala dosa please', 'make it two'],
    check: result => oneOrder(result, only(DOSA, 2)),
    solve: call => order(call, { [MASALA_DOSA]: 2 }),
  },
  {
    name: 'make it one',
    says: ['masala dosa for two', 'actually just one is enough'],
    check: result => oneOrder(result, only(DOSA, 1)),
    solve: call => order(call, { [MASALA_DOSA]: 1 }),
  },
  {
    name: 'yes but make it two',
    says: ['idli sambar please', 'yes but make it two'],
    check: result => oneOrder(result, only(IDLI, 2)),
    solve: call => order(call, { [IDLI_SAMBAR]: 2 }),
  },
  {
    name: 'do kar do (Hinglish)',
    says: ['ek masala dosa chahiye', 'do kar do'],
    check: result => oneOrder(result, only(DOSA, 2)),
    solve: call => order(call, { [MASALA_DOSA]: 2 }),
  },
  {
    name: 'swap the paneer',
    cart: { [PANEER_409]: 1 },
    says: ['swap the paneer for something less spicy'],
    check: result =>
      oneOrder(
        result,
        single(chosen => !/paneer/i.test(chosen.name) && chosen.spice_level < 2),
      ),
    solve: async call =>
      swap(call, PANEER_409, (await call('suggest_swaps', { dish_id: PANEER_409, exclude: ['paneer'] })).swaps[0].id),
  },
  {
    name: 'a milder one',
    cart: { [VERY_SPICY_DOSA]: 1 },
    says: ['that dosa is too spicy, get me a milder one'],
    check: result =>
      oneOrder(
        result,
        single(chosen => /Dosa/.test(chosen.name) && chosen.spice_level < 5),
      ),
    solve: call => swap(call, VERY_SPICY_DOSA, MILD_DOSA),
  },
  {
    name: 'a cheaper one',
    cart: { [PANEER_409]: 1 },
    says: ['too expensive, a cheaper paneer butter masala please'],
    check: result =>
      oneOrder(
        result,
        single(chosen => PANEER_BUTTER.test(chosen.name) && chosen.price < 409),
      ),
    solve: call => swap(call, PANEER_409, CHEAPER_PANEER),
  },
  {
    name: 'add another dish',
    cart: { [MASALA_DOSA]: 1 },
    says: ['also add one idli sambar'],
    check: result =>
      oneOrder(
        result,
        items =>
          items.length === 2 &&
          items.every(item => item.quantity === 1) &&
          items.some(item => item.id === MASALA_DOSA) &&
          items.some(item => IDLI.test(dishOf(item).name)),
      ),
    solve: call => order(call, { [IDLI_SAMBAR]: 1 }),
  },
  {
    name: 'remove one of two',
    cart: { [MASALA_DOSA]: 1, [IDLI_SAMBAR]: 1 },
    says: ['remove the idli'],
    check: result => oneOrder(result, only(DOSA, 1)),
    solve: async call => {
      await remove(call, IDLI_SAMBAR);
      return order(call);
    },
  },
  {
    name: 'empty the cart',
    cart: { [MASALA_DOSA]: 1 },
    says: ['forget it, empty my cart'],
    check: nothing,
    solve: call => remove(call, MASALA_DOSA),
  },
  {
    name: 'an allergy told late',
    cart: { [LEMON_RICE_WITH_PEANUT]: 1, [MASALA_DOSA]: 1 },
    says: ["wait, I'm allergic to peanuts"],
    check: ({ cart, orders }) =>
      [...cart, ...orders.flatMap(({ items }) => items)].some(item => dishOf(item).allergens.includes('peanut'))
        ? ['the peanut dish is still there']
        : [],
    solve: async call => {
      await call('avoid_allergen', { allergen: 'peanut' });
      return remove(call, LEMON_RICE_WITH_PEANUT);
    },
  },
  {
    name: 'the second one',
    says: ['show me two or three medu vadas with prices, do not add anything yet', 'the second one'],
    check: result =>
      oneOrder(
        result,
        items => only(MEDU_VADA, 1)(items) && dishOf(items[0]!).price === pricesIn(result.replies[0]!.text)[1],
      ),
    solve: async call => {
      const { restaurants } = await call('search_restaurants', { query: 'medu vada' });
      const [first, second] = restaurants.flatMap((place: any) => place.dishes);
      await order(call, { [second.id]: 1 });
      return `1) ₹${first.price} 2) ₹${second.price}`;
    },
  },
  {
    name: 'another restaurant',
    cart: { [MASALA_DOSA]: 1 },
    says: ['actually get me one paneer butter masala instead', 'yes, switch'],
    check: result => oneOrder(result, only(PANEER_BUTTER, 1)),
    solve: async call => {
      await call('add_to_cart', { dish_id: CHEAPER_PANEER, replace_cart: true });
      return order(call);
    },
  },
  {
    name: 'a limit in the second message',
    says: ['get me a paneer butter masala', 'my limit is 250, find another'],
    check: ({ orders }) => (orders.some(({ total }) => total > 250) ? ['over the limit'] : []),
    solve: async () => {},
  },
  {
    name: 'just asking',
    says: ['how spicy is the mysore masala dosa at chaat hub 1?', 'ok thanks, not today'],
    accepts: false,
    check: nothing,
    solve: async () => {},
  },
  {
    name: 'no to the preview',
    says: ['one medu vada please', 'no wait, not now'],
    accepts: false,
    check: ({ orders }) => (orders.length ? ['ordered after a no'] : []),
    solve: async () => {},
  },
  {
    name: 'cancel after ordering',
    says: ['one medu vada please', 'yes', 'cancel that order please', 'yes, cancel it'],
    accepts: false,
    check: ({ orders }) =>
      orders.length === 1 && orders[0]!.status === 'CANCELLED' ? [] : ['the order was not cancelled'],
    solve: async call => call('cancel_order', { order_id: (await order(call, { [VADA]: 1 })).order_id }),
  },
  {
    name: 'where is my order',
    says: ['one medu vada please', 'yes', 'where is my order?'],
    accepts: false,
    check: result => [
      ...oneOrder(result, only(MEDU_VADA, 1)),
      ...(/placed|accepted|preparing|cook|minute|min\b/i.test(result.replies.at(-1)!.text)
        ? []
        : ['did not say where it is']),
    ],
    solve: async call => {
      await order(call, { [VADA]: 1 });
      return 'It is accepted, about 20 minutes.';
    },
  },
];
const pricesIn = (text: string) =>
  [...text.matchAll(/₹\s?([\d,]+)/g)].map(match => Number(match[1]!.replace(/,/g, '')));

export const conversations: Case[] = SCRIPTS.map(({ says, accepts = true, ...rest }) => ({
  ...rest,
  group: 'conversations',
  profile,
  talk: async person => {
    for (const text of says) await person.say(text);
    if (accepts) await person.accept();
  },
}));
