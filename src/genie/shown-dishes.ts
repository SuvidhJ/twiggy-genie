// What "the first one" means: the dishes Genie named in its newest list, in the order it named them.
// The page uses this too, to show those dishes as buttons.
import type { GenieMessage } from './types.ts';

export type ShownDish = { id: string; name: string; price: number; restaurant?: string };

const LISTS = new Set(['search_restaurants', 'get_menu', 'suggest_swaps']);
const textOf = (message: GenieMessage | undefined) =>
  (message?.parts ?? [])
    .filter(part => part.type === 'text')
    .map(part => part.text)
    .join('\n');

export function dishesLastShown(messages: GenieMessage[]): ShownDish[] {
  for (const message of messages
    .filter(({ role }) => role === 'assistant')
    .slice(-3)
    .toReversed()) {
    const named = dishesNamedBy(message);
    if (named.length) return named;
  }
  return [];
}

export const dishesNamedBy = (message: GenieMessage) =>
  dishesNamedIn(textOf(message), dishesReturnedTo(message))
    .slice(0, 5)
    .map(({ id, name, price }) => ({ id, name, price }));

/** Every dish in the results the model was given for this reply. */
function dishesReturnedTo(message: GenieMessage) {
  const results = message.parts.flatMap(part =>
    part.type === 'dynamic-tool' && LISTS.has(part.toolName) && part.state === 'output-available' ? [part.output] : [],
  );
  return dishesInResult(results);
}

/** Every dish in what a tool returned, with the name of its restaurant. */
export function dishesInResult(result: unknown): ShownDish[] {
  const dishes = new Map<string, ShownDish>();
  const collect = (value: any, restaurant?: string): void => {
    if (!value || typeof value !== 'object') return;
    const { id, name, price } = value;
    const dish = id ?? value.dish_id; // carts call it dish_id
    if (typeof name === 'string' && typeof price === 'number' && /^D\d+$/.test(dish))
      dishes.set(dish, { id: dish, name, price, restaurant });
    const place = Array.isArray(value.dishes) ? (name ?? value.restaurant?.name) : restaurant;
    for (const inside of Object.values(value)) collect(inside, place);
  };
  collect(result);
  return [...dishes.values()];
}

/** The dishes that a text names, in its order. */
export function dishesNamedIn(text: string, dishes: ShownDish[]): ShownDish[] {
  let rest = text.toLowerCase().replace(/\s+/g, ' '); // models write some spaces as special ones
  const found = new Map<string, { at: number; dish: ShownDish }>();
  const byName = Map.groupBy(dishes, dish => dish.name.toLowerCase());
  // Long names first, because "masala dosa" is inside "mysore masala dosa".
  for (const [name, listings] of [...byName].toSorted(([a], [b]) => b.length - a.length)) {
    for (let at = rest.indexOf(name); at >= 0; at = rest.indexOf(name, at + 1)) {
      const dish = listingWithPriceNear(rest.slice(at, at + 90), listings);
      if (!found.has(dish.id)) found.set(dish.id, { at, dish });
      rest = rest.slice(0, at) + '\u0001'.repeat(name.length) + rest.slice(at + name.length);
    }
  }
  return [...found.values()].toSorted((a, b) => a.at - b.at).map(({ dish }) => dish);
}

/** Several listings can share a name. The restaurant or the first price written after it tells them apart. */
function listingWithPriceNear(text: string, listings: ShownDish[]) {
  const plain = text.replace(/,(?=\d{3})/g, '');
  const here = listings.filter(({ restaurant }) => restaurant && plain.includes(restaurant.toLowerCase()));
  if (here.length) listings = here;
  const place = (dish: ShownDish) => plain.search(new RegExp(`\\b${dish.price}\\b`));
  return listings.filter(dish => place(dish) >= 0).toSorted((a, b) => place(a) - place(b))[0] ?? listings[0]!;
}

/** Did Genie's newest reply end by asking something? Then the next message is the answer. */
export const genieJustAsked = (messages: GenieMessage[]) =>
  /[?？]/.test(textOf(messages.findLast(({ role }) => role === 'assistant')).slice(-200));

export const userText = (messages: GenieMessage[]) => textOf(messages.findLast(({ role }) => role === 'user'));
