// Group orders. The cart stays the host's: friends come in by a link, without an account, and may change only what
// they added.
// Each dish is checked against the person who eats it, and a dish to share against everyone.
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { type Queryable, db, transaction } from '../db.ts';
import { Problem } from '../route.ts';
import { AVOIDABLE } from './allergens.ts';
import { lockCart, readLines } from './cart-lines.ts';
import { readMenu } from './menu.ts';
import type { Shopper } from './shopper.ts';

const LASTS_MS = 60 * 60_000;
const MOST_FRIENDS = 10;
const MOST_PORTIONS_EACH = 10;
const DIETS = ['veg', 'jain', 'eggetarian', 'nonveg'];
const OPEN = 'l.order_id is null and l.expires_at > now()';
const hash = (text: string) => createHash('sha256').update(text).digest('hex');

const MESSAGES = {
  GROUP_ENDED: 'This group order has ended.',
  GROUP_CLOSED: 'This group order is closed, so it can no longer be changed.',
  GROUP_FULL: `This group is full: ${MOST_FRIENDS} friends at most.`,
  BAD_GUEST: 'Choose what you eat, and only allergies from the list.',
  BAD_AMOUNT: `Up to ${MOST_PORTIONS_EACH} portions each.`,
  NOT_ON_MENU: 'That dish is not on this menu.',
  RESTAURANT_CLOSED: 'This restaurant has closed.',
  ALLERGEN: 'Not added: it contains something you avoid.',
  DIET: 'Not added: it does not fit your diet.',
  NOT_FOR_ALL: 'This cannot be shared: it is not suitable for everyone in the group.',
  NOT_IN_CART: 'That dish is no longer in the cart.',
};
const no = (code: keyof typeof MESSAGES) => new Problem(code === 'GROUP_ENDED' ? 404 : 409, MESSAGES[code], code);

// ---------- The host

/**
 * The code in the link is worked out from the row, so the host can see the link again although we store only its
 * hash.
 */
const codeFor = (link: { cart_id: string; expires_at: Date }) =>
  createHmac('sha256', process.env.BETTER_AUTH_SECRET!)
    .update(`group|${link.cart_id}|${link.expires_at.getTime()}`)
    .digest('base64url')
    .slice(0, 24);

/** Opens the user's cart to friends for an hour. When it is open already, gives the same link again. */
export const openGroup = (userId: string) =>
  transaction(async tx => {
    const cart = await lockCart(tx, userId);
    const [open] = await tx.query(`select cart_id, expires_at from group_links l where cart_id = $1 and ${OPEN}`, [
      cart.id,
    ]);
    if (open) return { code: codeFor(open as any) };

    await tx.query('delete from group_links where cart_id = $1', [cart.id]); // an old group goes, with its guests
    const link = { cart_id: cart.id, expires_at: new Date(Date.now() + LASTS_MS) };
    const code = codeFor(link);
    await tx.query('insert into group_links (cart_id, code_hash, expires_at) values ($1, $2, $3)', [
      cart.id,
      hash(code),
      link.expires_at,
    ]);
    return { code };
  });

/** Friends and their dishes leave the cart. */
export const endGroup = (userId: string) =>
  transaction(async tx => {
    await tx.query('delete from group_links where cart_id = $1', [(await lockCart(tx, userId)).id]);
  });

/** The host may take out any line, a friend's too. */
export const removeLine = (userId: string, lineId: string) =>
  transaction(async tx => {
    const cart = await lockCart(tx, userId);
    const removed = await tx.query('delete from cart_items where cart_id = $1 and id::text = $2 returning 1', [
      cart.id,
      lineId,
    ]);
    if (!removed.length) throw no('NOT_IN_CART');
  });

/** Marks one of the host's own dishes as for everyone, or for the host alone again. */
export const shareDish = (userId: string, dishId: string, shared: boolean) =>
  transaction(async tx => {
    const cart = await lockCart(tx, userId);
    const own = await tx.query(
      `delete from cart_items where cart_id = $1 and dish_id = $2 and guest_id is null returning restaurant_id, quantity`,
      [cart.id, dishId],
    );
    if (!own.length) throw no('NOT_IN_CART');
    await tx.query(
      'insert into cart_items (cart_id, restaurant_id, dish_id, quantity, shared) values ($1, $2, $3, $4, $5)',
      [cart.id, own[0]!.restaurant_id, dishId, own.reduce((sum, line) => sum + line.quantity, 0), shared],
    );
    await refuseIfUnsafe(tx, userId, { dishId, shared, seat: null });
  });

/** The same reading of the cart that guards the order decides here too. A refusal undoes the change. */
async function refuseIfUnsafe(
  tx: Queryable,
  hostId: string,
  { dishId, shared, seat }: { dishId: string; shared: boolean; seat: number | null },
) {
  const line = (await readLines(hostId, tx)).find(
    other => other.dish_id === dishId && other.shared === shared && other.seat === seat,
  )!;
  if (line.allergen_for || line.diet_for) throw no(shared ? 'NOT_FOR_ALL' : line.allergen_for ? 'ALLERGEN' : 'DIET');
}

// ---------- A friend. Their key is in a cookie; we store its hash.

/** Names are shown to people only. Assistants are told "Guest 2", because a name could hold an instruction. */
const cleanName = (name: unknown) =>
  String(name ?? '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N} .'-]/gu, '')
    .replace(/ +/g, ' ')
    .trim()
    .slice(0, 20) || 'Friend';

export function joinGroup(input: Record<string, unknown>) {
  const { diet, allergens } = input;
  const code = hash(String(input.code ?? ''));
  const isKnown = (allergen: unknown) => (AVOIDABLE as readonly unknown[]).includes(allergen);
  if (!DIETS.includes(String(diet)) || !Array.isArray(allergens) || !allergens.every(isKnown)) throw no('BAD_GUEST');

  return transaction(async tx => {
    // The lock comes first: two friends joining at once must not get one seat.
    const [cart] = await tx.query(
      `select c.id, c.user_id from group_links l join carts c on c.id = l.cart_id where l.code_hash = $1 for update of c`,
      [code],
    );
    if (!cart) throw no('GROUP_ENDED');
    const [link] = await tx.query(`select ${OPEN} as open from group_links l where cart_id = $1 and code_hash = $2`, [
      cart.id,
      code,
    ]);
    if (!link?.open) throw no('GROUP_CLOSED');
    const [free] = await tx.query(
      `select seat from generate_series(1, ${MOST_FRIENDS}) seat
      where not exists (select from guests where cart_id = $1 and guests.seat = seat.seat) order by seat limit 1`,
      [cart.id],
    );
    if (!free) throw no('GROUP_FULL');

    const key = `gst_${randomBytes(24).toString('base64url')}`;
    await tx.query(
      'insert into guests (cart_id, seat, key_hash, label, diet, allergens) values ($1, $2, $3, $4, $5, $6)',
      [cart.id, free.seat, hash(key), cleanName(input.name), diet, [...new Set(allergens)]],
    );
    return { key, hostId: cart.user_id as string };
  });
}

/**
 * Everything a friend may see. Never the address, the host's profile, other people's allergies or past orders.
 * With `code`, only if the key belongs to that group: a friend may open the link of a second one.
 */
export async function readAsGuest(key: string, code?: string) {
  const [guest] = await db.query(
    `select g.id, g.cart_id, g.label, g.diet, g.allergens::text[] as avoid, c.restaurant_id, r.name as restaurant, ${OPEN} as open, l.order_id
    from guests g join group_links l on l.cart_id = g.cart_id join carts c on c.id = g.cart_id
    left join restaurants r on r.id = c.restaurant_id
    where g.key_hash = $1 and ($2::text is null or l.code_hash = $2)`,
    [hash(key), code ? hash(code) : null],
  );
  if (!guest) throw no('GROUP_ENDED');

  // The host keeps the same cart row for the next order, which is private. So the cart is read only while the group is open.
  const lines = guest.open
    ? await db.query(
        `select i.dish_id, d.name, d.price, i.quantity, i.shared, coalesce(o.label, 'Host') as by, i.guest_id is not distinct from $2 as mine
        from cart_items i join dishes d on d.id = i.dish_id left join guests o on o.id = i.guest_id
        where i.cart_id = $1 order by o.seat nulls first, i.dish_id`,
        [guest.cart_id, guest.id],
      )
    : guest.order_id
      ? await db.query(
          `select i.dish_id, i.name, i.price, i.quantity, i.shared, coalesce(g.label, 'Host') as by, g.id is not distinct from $2 as mine
          from orders o cross join jsonb_to_recordset(o.snapshot->'items')
            as i(dish_id text, name text, price integer, quantity integer, shared boolean, seat integer)
          left join guests g on g.cart_id = $3 and g.seat = i.seat
          where o.id = $1 order by i.seat nulls first, i.dish_id`,
          [guest.order_id, guest.id, guest.cart_id],
        )
      : [];
  const [order] = guest.order_id
    ? await db.query(
        `select order_status(o, now()) as status, o.eta_minutes, o.total, r.name as restaurant
        from orders o join restaurants r on r.id = o.snapshot->>'restaurant_id' where o.id = $1`,
        [guest.order_id],
      )
    : [];
  const menu =
    guest.open && guest.restaurant_id
      ? await readMenu(guest.restaurant_id, guest as unknown as Pick<Shopper, 'diet' | 'avoid'>)
      : [];
  return {
    name: guest.label,
    restaurant: guest.open ? guest.restaurant : (order?.restaurant ?? null),
    open: guest.open,
    order: order ? { status: order.status, eta_minutes: order.eta_minutes, total: order.total } : null,
    lines,
    menu: menu.map(({ id, name, price, spice_level, veg_type, problem }) => ({
      id,
      name,
      price,
      spice_level,
      veg_type,
      problem,
    })),
  };
}

/** Takes the same lock as every change by the host, so a friend's change and the final order can never overlap. */
async function lockAsGuest(tx: Queryable, key: string) {
  const [guest] = await tx.query(
    `select g.id, g.seat, g.cart_id, c.user_id, c.restaurant_id from guests g join carts c on c.id = g.cart_id
    where g.key_hash = $1 for update of c`,
    [hash(key)],
  );
  // Read again: the group may have closed while we waited.
  const [link] = guest
    ? await tx.query(`select ${OPEN} as open from group_links l join guests g using (cart_id) where g.id = $1`, [
        guest.id,
      ])
    : [];
  if (!link) throw no('GROUP_ENDED');
  if (!link.open) throw no('GROUP_CLOSED');
  return guest as { id: string; seat: number; cart_id: string; user_id: string; restaurant_id: string | null };
}

/** Sets how many of a dish the friend wants; 0 removes it. Returns the host's id. */
export function setGuestDish(key: string, input: Record<string, unknown>) {
  const dishId = String(input.dish_id ?? '');
  const quantity = Number(input.quantity);
  const shared = input.shared === true;
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > MOST_PORTIONS_EACH) throw no('BAD_AMOUNT');

  return transaction(async tx => {
    const guest = await lockAsGuest(tx, key);
    if (quantity === 0) {
      await tx.query('delete from cart_items where cart_id = $1 and guest_id = $2 and dish_id = $3 and shared = $4', [
        guest.cart_id,
        guest.id,
        dishId,
        shared,
      ]);
      return guest.user_id;
    }
    const [dish] = await tx.query(
      `select r.is_open from dishes d join restaurants r on r.id = d.restaurant_id where d.id = $1 and r.id = $2`,
      [dishId, guest.restaurant_id],
    );
    if (!dish) throw no('NOT_ON_MENU');
    if (!dish.is_open) throw no('RESTAURANT_CLOSED');
    await tx.query(
      `insert into cart_items (cart_id, restaurant_id, dish_id, guest_id, quantity, shared) values ($1, $2, $3, $4, $5, $6)
      on conflict (cart_id, dish_id, guest_id, shared) do update set quantity = excluded.quantity`,
      [guest.cart_id, guest.restaurant_id, dishId, guest.id, quantity, shared],
    );
    const [{ portions }] = (await tx.query(
      'select sum(quantity)::int as portions from cart_items where guest_id = $1',
      [guest.id],
    )) as [any];
    if (portions > MOST_PORTIONS_EACH) throw no('BAD_AMOUNT');
    await refuseIfUnsafe(tx, guest.user_id, { dishId, shared, seat: guest.seat });
    return guest.user_id;
  });
}

/** Their dishes go with them. Returns the host's id. */
export const leaveGroup = (key: string) =>
  transaction(async tx => {
    const guest = await lockAsGuest(tx, key);
    await tx.query('delete from guests where id = $1', [guest.id]);
    return guest.user_id;
  });
