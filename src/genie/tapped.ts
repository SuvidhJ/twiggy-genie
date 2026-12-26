// A tap on a dish or on "Order again" sends a message that says exactly what to do. It needs no model: the answer comes
// at once and costs nothing, under the same rules as everything else.
import { db } from '../db.ts';
import { closingLines } from './after-model.ts';
import { askFirst } from './ask-first.ts';
import { noSuchOrder, otherRestaurant, tapRefused } from './lines.ts';
import { nudge } from './live.ts';
import { type Turn, say, showCall, showStatus } from './turn.ts';

const DISH = /^Add .{1,120} \((D\d{1,6})\)( instead of my cart)?$/;
const AGAIN = /^Order again \((ord_[\da-f]{16})\)( instead of my cart)?$/;
type Wish = { dish_id: string; quantity: number };

/** False when the message is not a tap. `wanted` is the tap that came before an answer about an allergy. */
export async function handleTap(turn: Turn): Promise<boolean> {
  const { chatId, userId, call, wanted } = turn;
  const tap = DISH.exec(wanted) ?? AGAIN.exec(wanted);
  if (!tap) return false;
  const [, id, instead] = tap;
  const wishes = id!.startsWith('D') ? [{ dish_id: id!, quantity: 1 }] : await dishesOf(turn, id!);
  if (!wishes.length) {
    say(turn, noSuchOrder);
    await showStatus(turn);
    return true;
  }

  // Before the first dish goes in, or their answer would add it twice.
  for (const { dish_id } of wishes) {
    if (!(await askFirst(chatId, call, dish_id)).length) continue;
    await closingLines(turn, { needsPreview: false });
    return true;
  }

  let mustReplace = Boolean(instead);
  let hasAdded = false;
  for (const wish of wishes) {
    if (turn.isStopped()) break;
    const input = { ...wish, ...(mustReplace && { replace_cart: true }) };
    const result = await call('add_to_cart', input);
    showCall(turn, 'add_to_cart', input, result);
    if (result.code === 'DIFFERENT_RESTAURANT') {
      say(turn, otherRestaurant(result.current));
      await showStatus(turn);
      return true;
    }
    if (result.code) say(turn, tapRefused(await nameOf(wish.dish_id), result));
    else {
      hasAdded = true;
      mustReplace = false;
    }
  }
  nudge(userId);
  await closingLines(turn, { needsPreview: hasAdded });
  return true;
}

/** Their own part of an order of theirs. What friends added to it stays with the friends. */
async function dishesOf({ call }: Turn, orderId: string): Promise<Wish[]> {
  const { orders = [] } = await call('get_order_history', { limit: 20 });
  const items: any[] = orders.find((order: any) => order.order_id === orderId)?.items ?? [];
  return items.filter(item => !item.added_by).map(({ dish_id, quantity }) => ({ dish_id, quantity }));
}

const nameOf = async (dishId: string): Promise<string> =>
  (await db.query('select name from dishes where id = $1', [dishId]))[0]?.name ?? 'That dish';
