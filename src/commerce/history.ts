// Past orders, and the user's "usual": the set of dishes they order most often.
import { db } from '../db.ts';
import { guestName } from './cart-lines.ts';
import { loadShopper, type Shopper } from './shopper.ts';

type PastOrder = {
  id: string;
  total: number;
  placed_at: Date;
  status: string;
  items: { dish_id: string; name: string; quantity: number; price: number; seat: number | null; shared: boolean }[];
  restaurant_id: string;
  restaurant: string;
  is_open: boolean;
};

// Every word given must be a whole word of the restaurant's name.
const NAMED = "(r.id = upper($2) or string_to_array(lower(r.name), ' ') @> $3::text[])";

export async function orderHistory(userId: string, input: { restaurant?: string; limit?: number }) {
  const shopper = await loadShopper(userId);
  const place = (input.restaurant ?? '').trim();
  const words = place
    ? (place
        .toLowerCase()
        .replace(/['’]s\b/g, '')
        .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [place])
    : [];
  const orders = (await db.query(
    `select o.id, o.total, o.placed_at, order_status(o, now()) as status, o.snapshot->'items' as items,
      r.id as restaurant_id, r.name as restaurant, r.is_open
    from orders o join restaurants r on r.id = o.snapshot->>'restaurant_id'
    where o.user_id = $1 and ${NAMED} order by o.placed_at desc`,
    [userId, place, words],
  )) as PastOrder[];

  const favourite = mostOrdered(orders);
  const usual = favourite && (await priceToday(favourite.order, favourite.times, shopper));
  return {
    summary: usual ? describeUsual(usual) : await explainNone(orders, place, words, shopper.city),
    usual,
    orders: orders.slice(0, input.limit ?? 5).map(order => ({
      order_id: order.id,
      status: order.status,
      total: order.total,
      placed_at: order.placed_at.toISOString(),
      restaurant: { id: order.restaurant_id, name: order.restaurant },
      items: order.items.map(item => ({
        dish_id: item.dish_id,
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        ...(item.seat !== null && { added_by: guestName(item.seat) }),
      })),
    })),
  };
}

/**
 * The same dishes and quantities count as one habit; the newest wins a tie. Cancelled and group orders are not
 * habits.
 */
function mostOrdered(orders: PastOrder[]) {
  const personal = orders.filter(
    order => order.status !== 'CANCELLED' && !order.items.some(item => item.seat !== null || item.shared),
  );
  const habits = Map.groupBy(personal, order =>
    order.items
      .map(item => `${item.dish_id} x${item.quantity}`)
      .toSorted()
      .join(),
  );
  const [top] = [...habits.values()].toSorted((a, b) => b.length - a.length);
  return top ? { order: top[0]!, times: top.length } : null;
}

/** Yesterday's favourite may be unsafe, closed or dearer today. */
async function priceToday(order: PastOrder, times: number, shopper: Shopper) {
  const today = await db.query(
    'select d.id, d.name, d.price, dish_problem(d, $2, $3) as problem from dishes d where d.id = any($1)',
    [order.items.map(item => item.dish_id), shopper.diet, shopper.avoid],
  );
  const items = order.items.map(item => {
    const dish = today.find(row => row.id === item.dish_id)!;
    const reason = !order.is_open
      ? 'RESTAURANT_CLOSED'
      : dish.problem === 'allergen'
        ? 'ALLERGEN_BLOCKED'
        : dish.problem === 'diet'
          ? 'DIET_BLOCKED'
          : null;
    return {
      dish_id: item.dish_id,
      name: dish.name,
      quantity: item.quantity,
      price: dish.price,
      can_order: !reason,
      ...(reason && { reason }),
    };
  });
  return {
    restaurant: { id: order.restaurant_id, name: order.restaurant, is_open: order.is_open },
    times_ordered: times,
    items,
    total_today: items.filter(item => item.can_order).reduce((sum, item) => sum + item.price * item.quantity, 0),
  };
}

function describeUsual(usual: Awaited<ReturnType<typeof priceToday>>) {
  const dishes = usual.items.map(item => `${item.quantity} x ${item.name}`).join(', ');
  const missing = usual.items.filter(item => !item.can_order);
  const opening = `Usual order: ${dishes} from ${usual.restaurant.name}, ordered ${usual.times_ordered} time${usual.times_ordered > 1 ? 's' : ''}.`;
  if (!missing.length) return `${opening} Offer it with these ids and ask before adding.`;
  if (missing.length === usual.items.length) {
    return `${opening} ${usual.restaurant.is_open ? 'None of it can be ordered now.' : 'That restaurant is closed now.'}`;
  }
  return `${opening} Cannot be ordered now: ${missing.map(item => item.name).join(', ')}. Tell the user what is left out.`;
}

async function explainNone(orders: PastOrder[], place: string, words: string[], city: string) {
  if (orders.length)
    return 'There are past orders, listed under orders, but none is a usual: cancelled and group orders do not count. Ask what they would like.';
  if (!words.length) return 'No past orders yet, so there is no usual. Ask what they would like.';
  const [known] = await db.query(`select name from restaurants r where city = $1 and ${NAMED} limit 1`, [
    city,
    place,
    words,
  ]);
  return known
    ? `No past orders from ${known.name}. Ask what they would like there.`
    : `No restaurant called "${place.slice(0, 60)}" in ${city}, and no past orders from one. Say so, and offer to search.`;
}
