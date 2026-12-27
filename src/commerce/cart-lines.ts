// Reads the cart with every fact the safety rules need, in one query.
import { type Queryable, db } from '../db.ts';

export type CartLine = {
  dish_id: string;
  name: string;
  quantity: number;
  price: number;
  prep_minutes: number;
  /** The friend who added it, or null for the cart's owner. */
  seat: number | null;
  shared: boolean;
  /** Who may not eat this line, such as "you, Guest 2". Null when it is fine for everyone who eats it. */
  allergen_for: string | null;
  diet_for: string | null;
  restaurant_id: string;
  restaurant: string;
  is_open: boolean;
  restaurant_city: string;
  /** Whole minutes, rounded here as in the search, so that every answer shows the same time. */
  travel: number;
};

// A dish is eaten by the person who added it, or by everyone when it is shared. Each eater's own rules apply.
const CART_LINES = `
  with cart as (select c.id, c.restaurant_id, s.* from carts c join shoppers s using (user_id) where user_id = $1),
  eaters as (
    select null::uuid as guest_id, 'you' as who, diet::text, avoid from cart
    union all
    select g.id, 'Guest ' || g.seat, g.diet::text, g.allergens::text[] from guests g join cart on g.cart_id = cart.id
  ),
  problems as (
    select i.id, e.who, dish_problem(d, e.diet, e.avoid) as problem
    from cart_items i join cart on cart.id = i.cart_id join dishes d on d.id = i.dish_id
    join eaters e on i.shared or e.guest_id is not distinct from i.guest_id
  )
  select i.dish_id, d.name, i.quantity, d.price, d.prep_minutes, g.seat, i.shared,
    (select string_agg(who, ', ' order by who) from problems p where p.id = i.id and problem = 'allergen') as allergen_for,
    (select string_agg(who, ', ' order by who) from problems p where p.id = i.id and problem = 'diet') as diet_for,
    r.id as restaurant_id, r.name as restaurant, r.is_open, r.city as restaurant_city,
    round(travel_minutes(cart.lat, cart.lng, r.lat, r.lng))::int as travel
  from cart
  join cart_items i on i.cart_id = cart.id
  join dishes d on d.id = i.dish_id
  join restaurants r on r.id = cart.restaurant_id
  left join guests g on g.id = i.guest_id
  order by i.dish_id, g.seat nulls first, i.shared`;

export const readLines = (userId: string, on: Queryable = db) => on.query(CART_LINES, [userId]) as Promise<CartLine[]>;

/**
 * Takes the cart's lock. Everything that changes a cart or orders it does this first, so they run one after
 * another.
 */
export async function lockCart(tx: Queryable, userId: string) {
  const [cart] = await tx.query('select id, restaurant_id from carts where user_id = $1 for update', [userId]);
  return cart as { id: string; restaurant_id: string | null };
}

export const totalOf = (lines: { price: number; quantity: number }[]) =>
  lines.reduce((sum, line) => sum + line.price * line.quantity, 0);

export const guestName = (seat: number) => `Guest ${seat}`;
