// The facts block: what the model needs to know now, read from the database before every reply.
import { loadShopper } from '../commerce/shopper.ts';
import type { ShownDish } from './shown-dishes.ts';

type Cart = Record<string, any> | null;

export const isOnItsWay = (order: Record<string, any>) =>
  Boolean(order.order_id) && !['DELIVERED', 'CANCELLED'].includes(order.status);

export async function factsFor(userId: string, cart: Cart, latestOrder: Record<string, any>, shown: ShownDish[]) {
  const shopper = await loadShopper(userId);
  const avoids = [...new Set([...shopper.avoid, ...shopper.unverified_allergens])];
  const items = (cart?.items ?? []).map(
    (item: any) =>
      `${item.quantity} x ${item.name} (${item.dish_id}) ₹${item.price}${item.added_by ? ` for ${item.added_by}` : ''}${item.to_share ? ' to share' : ''}`,
  );
  return [
    `time: ${timeInIndia()} IST | city: ${shopper.city}`,
    `profile: ${shopper.diet}; avoid ${avoids.join(', ') || 'nothing'}; usual budget ${shopper.budget ? `${shopper.budget} (a hint, not a limit)` : 'not set'}`,
    `cart: ${items.length ? `${cart!.restaurant.name}: ${items.join(', ')} | total ₹${cart!.total}` : 'empty'}`,
    'preview: none waiting',
    isOnItsWay(latestOrder)
      ? `order on its way: ${latestOrder.order_id}, ${latestOrder.status}, ${latestOrder.minutes_left} minutes left`
      : 'order on its way: none',
    !latestOrder.order_id &&
      'earlier orders: none, so there is no "usual" and no "last time"; if they ask for it, say so',
    shown.length &&
      `last shown: ${shown.map((dish, i) => `${i + 1}) ${dish.name} (${dish.id}) ₹${dish.price}`).join('  ')}`,
  ]
    .filter(Boolean)
    .join('\n');
}

const timeInIndia = () =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
