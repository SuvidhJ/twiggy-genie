// Preview, place, track and cancel. The rule everything here serves:
// an order exists only if this user saw this exact cart and agreed, within ten minutes, and agrees only once.
import { createHash, randomBytes } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { type Queryable, db, transaction } from '../db.ts';
import { type CartLine, guestName, lockCart, readLines, totalOf } from './cart-lines.ts';
import { viewCart } from './cart.ts';
import { Refusal } from './errors.ts';
import { loadShopper } from './shopper.ts';

/** Orders above this need a second yes. The database checks it too. */
const SECOND_YES_ABOVE = 2000;
const CONFIRMATION_LASTS = "interval '10 minutes'";

/** What the user was shown. An order is placed only if the cart still equals it. */
type Snapshot = {
  restaurant_id: string;
  address: string;
  eta_minutes: number;
  items: { dish_id: string; name: string; quantity: number; price: number; seat: number | null; shared: boolean }[];
};
type Checkout = { snapshot: Snapshot; total: number; prepMinutes: number };

const hash = (secret: string) => createHash('sha256').update(secret).digest('hex');

export async function previewOrder(userId: string) {
  const { confirmationId, checkout } = await transaction(async tx => {
    const now = await readCheckout(tx, userId);
    return { checkout: now, confirmationId: await createConfirmation(tx, userId, now, 1) };
  });
  const needsSecond = checkout.total > SECOND_YES_ABOVE;
  const cart = await viewCart(userId);
  return {
    status: 'NOT_PLACED',
    confirmation_id: confirmationId,
    ...cart,
    warnings: needsSecond ? [...cart.warnings, 'This order is above ₹2,000, so it needs a second yes.'] : cart.warnings,
    address: checkout.snapshot.address,
    eta_minutes: checkout.snapshot.eta_minutes,
    needs_second_confirmation: needsSecond,
  };
}

export async function placeOrder(userId: string, confirmationId: string) {
  const outcome = await transaction(async tx => {
    await lockCart(tx, userId);
    const preview = await loadPreview(tx, userId, confirmationId);

    // A repeat after a lost reply: say which order it made, and make no other.
    const [earlier] = await tx.query('select id from orders where preview_hash = $1', [preview.id_hash]);
    if (earlier) return new Refusal('ALREADY_USED', { order_id: earlier.id });
    if (preview.expired) throw new Refusal('CONFIRMATION_EXPIRED');

    // Prices, allergens, opening and the cart itself are all read again now.
    const checkout = await readCheckout(tx, userId);
    if (checkout.total !== preview.total || !isDeepStrictEqual(checkout.snapshot, preview.snapshot))
      throw new Refusal('CART_CHANGED');

    if (checkout.total > SECOND_YES_ABOVE && preview.stage === 1)
      return askAgain(tx, userId, preview.id_hash, checkout);
    return createOrder(tx, userId, preview, checkout);
  });
  if (outcome instanceof Refusal) throw outcome; // after the commit, so that a second id is saved
  return outcome;
}

type Preview = { id_hash: string; stage: 1 | 2; total: number; snapshot: Snapshot; expired: boolean };

async function loadPreview(tx: Queryable, userId: string, confirmationId: string) {
  const [preview] = await tx.query(
    `select id_hash, stage, total, snapshot, expires_at < now() as expired from previews
    where id_hash = $1 and user_id = $2 for update`,
    [hash(confirmationId), userId],
  );
  if (!preview) throw new Refusal('INVALID_CONFIRMATION');
  return preview as Preview;
}

/** The first yes to a large order gives a second id. Only the newest second id works. */
async function askAgain(tx: Queryable, userId: string, firstHash: string, checkout: Checkout) {
  await tx.query('update previews set spent_at = coalesce(spent_at, now()) where id_hash = $1', [firstHash]);
  await tx.query("update previews set expires_at = now() - interval '1 second' where user_id = $1 and stage = 2", [
    userId,
  ]);
  const confirmationId = await createConfirmation(tx, userId, checkout, 2);
  return new Refusal('SECOND_CONFIRMATION_REQUIRED', { confirmation_id: confirmationId, total: checkout.total });
}

async function createOrder(tx: Queryable, userId: string, preview: Preview, checkout: Checkout) {
  const orderId = `ord_${randomBytes(8).toString('hex')}`;
  await tx.query(
    `insert into orders (id, user_id, preview_hash, stage, total, snapshot, prep_minutes, eta_minutes)
    values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      orderId,
      userId,
      preview.id_hash,
      preview.stage,
      checkout.total,
      JSON.stringify(checkout.snapshot),
      checkout.prepMinutes,
      checkout.snapshot.eta_minutes,
    ],
  );
  await tx.query('update previews set spent_at = now() where id_hash = $1', [preview.id_hash]);
  // Older previews of this cart must not order it again once it is refilled.
  await tx.query("update previews set expires_at = now() - interval '1 second' where user_id = $1", [userId]);
  await tx.query('update group_links set order_id = $2 where cart_id = (select id from carts where user_id = $1)', [
    userId,
    orderId,
  ]);
  await tx.query('delete from cart_items where cart_id = (select id from carts where user_id = $1)', [userId]);
  return { status: 'PLACED', order_id: orderId, total: checkout.total, eta_minutes: checkout.snapshot.eta_minutes };
}

async function createConfirmation(tx: Queryable, userId: string, checkout: Checkout, stage: 1 | 2) {
  const id = `cnf_${randomBytes(16).toString('base64url')}`;
  await tx.query(
    `insert into previews (id_hash, user_id, stage, snapshot, total, expires_at)
    values ($1, $2, $3, $4, $5, now() + ${CONFIRMATION_LASTS})`,
    [hash(id), userId, stage, JSON.stringify(checkout.snapshot), checkout.total],
  );
  return id;
}

/** The cart as it would be ordered now. Refuses if anything in it breaks a rule. */
async function readCheckout(tx: Queryable, userId: string): Promise<Checkout> {
  await lockCart(tx, userId);
  const [shopper, lines] = [await loadShopper(userId, tx), await readLines(userId, tx)];
  const first = lines[0];
  if (!first) throw new Refusal('CART_EMPTY');
  if (!first.is_open) throw new Refusal('RESTAURANT_CLOSED');
  const allergen = lines.find(line => line.allergen_for);
  if (allergen) throw new Refusal('ALLERGEN_BLOCKED', blocked(allergen, allergen.allergen_for!));
  const diet = lines.find(line => line.diet_for);
  if (diet) throw new Refusal('DIET_BLOCKED', blocked(diet, diet.diet_for!));

  const prepMinutes = Math.max(...lines.map(line => line.prep_minutes)); // the kitchen cooks the dishes side by side
  return {
    total: totalOf(lines),
    prepMinutes,
    snapshot: {
      restaurant_id: first.restaurant_id,
      address: shopper.address,
      eta_minutes: prepMinutes + first.travel,
      items: lines.map(({ dish_id, name, quantity, price, seat, shared }) => ({
        dish_id,
        name,
        quantity,
        price,
        seat,
        shared,
      })),
    },
  };
}

const blocked = (line: CartLine, who: string) => ({
  in_cart: line.name,
  dish: line.dish_id,
  who,
  ...(line.seat !== null && { added_by: guestName(line.seat) }),
  ...(line.shared && { to_share: true }),
});

// ---------- After the order

export async function trackOrder(userId: string, orderId?: string) {
  const [order] = await db.query(
    `select o.id, o.total, o.eta_minutes, order_status(o, now()) as status, r.name as restaurant,
      greatest(0, ceil(o.eta_minutes - extract(epoch from now() - o.placed_at) / 60 * o.speed))::int as minutes_left
    from orders o join restaurants r on r.id = o.snapshot->>'restaurant_id'
    where o.user_id = $1 and ($2::text is null or o.id = $2)
    order by o.placed_at desc limit 1`,
    [userId, orderId ?? null],
  );
  if (!order) throw new Refusal('NOT_FOUND', orderId ? {} : { no_orders: true });
  const isOver = order.status === 'DELIVERED' || order.status === 'CANCELLED';
  return {
    order_id: order.id,
    status: order.status,
    restaurant: order.restaurant,
    total: order.total,
    eta_minutes: order.eta_minutes,
    minutes_left: isOver ? 0 : order.minutes_left,
  };
}

export async function cancelOrder(userId: string, orderId: string) {
  const [cancelled] = await db.query(
    `update orders o set cancelled_at = now()
    where id = $1 and user_id = $2 and order_status(o, now()) in ('PLACED', 'ACCEPTED') returning id`,
    [orderId, userId],
  );
  if (cancelled) return { order_id: orderId, status: 'CANCELLED' };
  const { status } = await trackOrder(userId, orderId); // refuses with NOT_FOUND if it is not theirs
  throw new Refusal('CANNOT_CANCEL', { status });
}

/**
 * For the demo: the simulator's clock runs up to thirty times faster for this order, so a visitor sees it arrive. The
 * speed counts from the order on, so an older order gets a lower one: it then arrives a minute from now, not at once.
 */
export async function speedUpOrder(userId: string, orderId: string) {
  await db.query(
    `update orders set speed = greatest(speed, 1, least(30, eta_minutes / (extract(epoch from now() - placed_at) / 60 + 1)))
    where id = $1 and user_id = $2 and cancelled_at is null`,
    [orderId, userId],
  );
  return trackOrder(userId, orderId);
}
