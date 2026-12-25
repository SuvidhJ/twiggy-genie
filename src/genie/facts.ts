// The facts block: what the model needs to know now, read from the database before every reply.
import { loadShopper } from '../commerce/shopper.ts';
import type { GenieMessage } from './types.ts';

export type ShownDish = { id: string; name: string; price: number };
type Cart = Record<string, any> | null;

export async function factsFor(userId: string, cart: Cart, latestOrder: Record<string, any>, shown: ShownDish[]) {
  const shopper = await loadShopper(userId);
  const avoids = [...new Set([...shopper.avoid, ...shopper.unverified_allergens])];
  const items = (cart?.items ?? []).map((item: any) =>
    `${item.quantity} x ${item.name} (${item.dish_id}) ₹${item.price}${item.added_by ? ` for ${item.added_by}` : ''}${item.to_share ? ' to share' : ''}`);
  const onItsWay = latestOrder.order_id && !['DELIVERED', 'CANCELLED'].includes(latestOrder.status);
  return [
    `time: ${timeInIndia()} IST | city: ${shopper.city}`,
    `profile: ${shopper.diet}; avoid ${avoids.join(', ') || 'nothing'}; usual budget ${shopper.budget ?? 'not set'}`,
    `cart: ${items.length ? `${cart!.restaurant.name}: ${items.join(', ')} | total ₹${cart!.total}` : 'empty'}`,
    'preview: none waiting',
    onItsWay && `order on its way: ${latestOrder.order_id}, ${latestOrder.status}, ${latestOrder.minutes_left} minutes left`,
    shown.length && `last shown: ${shown.map((dish, i) => `${i + 1}) ${dish.name} (${dish.id}) ₹${dish.price}`).join('  ')}`,
  ].filter(Boolean).join('\n');
}

const timeInIndia = () => new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
}).format(new Date());

// ---------- What "the first one" means: the dishes Genie named in its newest list, in the order it named them

const LISTS = new Set(['search_restaurants', 'get_menu', 'suggest_swaps']);
const textOf = (message: GenieMessage | undefined) =>
  (message?.parts ?? []).filter(part => part.type === 'text').map(part => part.text).join('\n');

export function dishesLastShown(messages: GenieMessage[]): ShownDish[] {
  for (const message of messages.filter(({ role }) => role === 'assistant').slice(-3).reverse()) {
    const named = dishesNamedIn(textOf(message), dishesReturnedTo(message));
    if (named.length) return named.slice(0, 5);
  }
  return [];
}

/** Every dish in the results the model was given for this reply. */
function dishesReturnedTo(message: GenieMessage) {
  const dishes = new Map<string, ShownDish>();
  const collect = (value: any): void => {
    if (!value || typeof value !== 'object') return;
    if (typeof value.name === 'string' && typeof value.price === 'number' && /^D\d+$/.test(value.id)) dishes.set(value.id, value);
    Object.values(value).forEach(collect);
  };
  for (const part of message.parts) {
    if (part.type === 'dynamic-tool' && LISTS.has(part.toolName) && part.state === 'output-available') collect(part.output);
  }
  return [...dishes.values()];
}

function dishesNamedIn(text: string, dishes: ShownDish[]) {
  let rest = text.toLowerCase();
  const found = new Map<string, { at: number; dish: ShownDish }>();
  const byName = Map.groupBy(dishes, dish => dish.name.toLowerCase());
  // Long names first, because "masala dosa" is inside "mysore masala dosa".
  for (const [name, listings] of [...byName].sort(([a], [b]) => b.length - a.length)) {
    for (let at = rest.indexOf(name); at >= 0; at = rest.indexOf(name, at + 1)) {
      const dish = listingWithPriceNear(rest.slice(at, at + 90), listings);
      if (!found.has(dish.id)) found.set(dish.id, { at, dish });
      rest = rest.slice(0, at) + '\u0001'.repeat(name.length) + rest.slice(at + name.length);
    }
  }
  return [...found.values()].sort((a, b) => a.at - b.at).map(({ dish: { id, name, price } }) => ({ id, name, price }));
}

/** Several listings can share a name. The first price written after it tells them apart. */
function listingWithPriceNear(text: string, listings: ShownDish[]) {
  const plain = text.replace(/,(?=\d{3})/g, '');
  const place = (dish: ShownDish) => plain.search(new RegExp(`\\b${dish.price}\\b`));
  return listings.filter(dish => place(dish) >= 0).sort((a, b) => place(a) - place(b))[0] ?? listings[0]!;
}

/** Did Genie's newest reply end by asking something? Then the next message is the answer. */
export const genieJustAsked = (messages: GenieMessage[]) =>
  /[?？]/.test(textOf(messages.findLast(({ role }) => role === 'assistant')).slice(-200));

export const userText = (messages: GenieMessage[]) => textOf(messages.findLast(({ role }) => role === 'user'));
