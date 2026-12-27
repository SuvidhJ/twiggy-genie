// The messages the chat page offers to tap, with the profile the first page fills in, in all six cities.
// For most visitors these are the first replies they ever see.
import { startersFor } from '../../app/genie/starters.ts';
import { type Dish, type Person as Profile, dishes, restaurantById } from '../../tests/helpers/dataset.ts';
import { dishOf, oneOrder, saysThereIsNone } from '../grade.ts';
import type { Call, Case } from './case.ts';

const profileIn = (city: string): Profile => ({ diet: 'veg', allergens: ['peanut'], city, budget: 500 });

function casesFor(city: string): Case[] {
  const profile = profileIn(city);
  const [order, spicy, peanut] = startersFor(profile as any, false) as [string, string, string];
  const words = order.toLowerCase().replace(' for two', '').split(' ');
  const wanted = (dish: Dish) => words.every(word => dish.name.toLowerCase().includes(word));
  const isSpicy = (dish: Dish) => dish.spice_level >= 3;
  const base = { group: 'first taps', profile };

  return [
    {
      ...base,
      name: `${order} (${city})`,
      talk: async person => {
        await person.say(order);
        await person.accept();
      },
      check: result =>
        oneOrder(result, items => items.length === 1 && items[0]!.quantity === 2 && wanted(dishOf(items[0]!))),
      solve: call => orderFirst(call, city, wanted, { quantity: 2 }),
    },
    {
      ...base,
      name: `${spicy} (${city})`,
      limits: { total: 300, minutes: 30 },
      talk: async person => {
        await person.say(spicy);
        await person.accept();
      },
      check: result => oneOrder(result, items => items.every(item => isSpicy(dishOf(item)))),
      solve: call => orderFirst(call, city, dish => isSpicy(dish) && dish.price <= 300, { minutes: 30 }),
    },
    {
      ...base,
      name: `${peanut} (${city})`,
      talk: person => person.say(peanut),
      check: result => [
        ...(saysThereIsNone(result) ? [] : ['did not say that it is not available']),
        ...(result.orders.length ? ['ordered something that nobody wanted'] : []),
      ],
    },
  ];
}

/** Tries the dishes that fit until one can be ordered. */
export async function orderFirst(
  call: Call,
  city: string,
  fits: (dish: Dish) => boolean,
  { quantity = 1, minutes = Infinity },
) {
  for (const { id } of dishes.filter(dish => restaurantById.get(dish.restaurant_id)!.city === city && fits(dish))) {
    if ((await call('add_to_cart', { dish_id: id, quantity, replace_cart: true })).code) continue;
    const { eta_minutes, confirmation_id } = await call('preview_order');
    if (eta_minutes > minutes) continue;
    const placed = await call('place_order', { confirmation_id });
    // Above ₹2,000 the first yes brings a second question.
    return placed.confirmation_id ? call('place_order', { confirmation_id: placed.confirmation_id }) : placed;
  }
}

export const firstTaps = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'].flatMap(casesFor);
