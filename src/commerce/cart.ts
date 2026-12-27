// Adding, changing and showing a cart. Every dish is checked against the person's allergens and diet before it goes in.
import { type Queryable, db, transaction } from '../db.ts';
import { ALLERGENS, readAllergens } from './allergens.ts';
import { type CartLine, guestName, lockCart, readLines, totalOf } from './cart-lines.ts';
import { Refusal } from './errors.ts';
import { readMenu } from './menu.ts';
import { JAIN_MARK, type Shopper, loadShopper } from './shopper.ts';

const MOST_PORTIONS = 50;
type Dish = { id: string; restaurant_id: string; price: number; allergens: string[]; is_open: boolean };

/** Adds portions to any already there. Another restaurant's dish needs `replace_cart`. */
export async function addDish(userId: string, input: { dish_id: string; quantity?: number; replace_cart?: boolean }) {
  const quantity = input.quantity ?? 1;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MOST_PORTIONS) throw new Refusal('INVALID_QUANTITY');
  const dish = await findDish(input.dish_id);

  await transaction(async tx => {
    const cart = await lockCart(tx, userId);
    await refuseIfUnsafe(tx, userId, dish);
    if (cart.restaurant_id !== dish.restaurant_id)
      await switchRestaurant(tx, cart, dish.restaurant_id, input.replace_cart ?? false);
    const line = await ownLine(tx, cart.id, dish.id);
    const inCart = line?.quantity ?? 0;
    if (inCart + quantity > MOST_PORTIONS)
      throw new Refusal('INVALID_QUANTITY', { in_cart: inCart, most: MOST_PORTIONS, asked: quantity });
    await writeLine(tx, cart.id, dish, inCart + quantity, line?.shared ?? false);
  });
  return withTwinNote(await viewCart(userId), dish.id);
}

/** "A cheaper one, please" is easily done by half: the new dish is in, and the old one still there. */
function withTwinNote(cart: Awaited<ReturnType<typeof viewCart>>, newId: string) {
  const kind = (name = '') => name.split(' (')[0];
  const added = cart.items.find(item => item.dish_id === newId);
  const twin = cart.items.find(
    item => item.dish_id !== newId && !item.added_by && kind(item.name) === kind(added?.name),
  );
  if (!twin) return cart;
  const note = `The cart now has two kinds of ${kind(twin.name)}. If the new one replaces the old one, set ${twin.dish_id} to quantity 0.`;
  return { ...cart, note };
}

/**
 * Sets the exact quantity of a dish already in the cart. 0 removes it, even when it has become unsafe or its
 * restaurant closed.
 */
export async function setQuantity(userId: string, input: { dish_id: string; quantity: number }) {
  const { quantity } = input;
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > MOST_PORTIONS) throw new Refusal('INVALID_QUANTITY');
  const dish = await findDish(input.dish_id, { evenIfClosed: quantity === 0 });

  await transaction(async tx => {
    const cart = await lockCart(tx, userId);
    const line = await ownLine(tx, cart.id, dish.id);
    if (!line) throw await notYourLine(tx, cart.id, dish.id);
    if (quantity === 0) {
      await tx.query('delete from cart_items where cart_id = $1 and dish_id = $2 and guest_id is null', [
        cart.id,
        dish.id,
      ]);
      return;
    }
    await refuseIfUnsafe(tx, userId, dish);
    await writeLine(tx, cart.id, dish, quantity, line.shared);
  });
  return viewCart(userId);
}

async function findDish(id: string, { evenIfClosed = false } = {}): Promise<Dish> {
  const [dish] = await db.query(
    `select d.id, d.restaurant_id, d.price, d.allergens, r.is_open
    from dishes d join restaurants r on r.id = d.restaurant_id where d.id = $1`,
    [id],
  );
  if (!dish) throw new Refusal('NOT_FOUND');
  if (!dish.is_open && !evenIfClosed) throw new Refusal('RESTAURANT_CLOSED');
  return dish as Dish;
}

/** Read inside the transaction, so an allergen named a moment ago counts. */
async function refuseIfUnsafe(tx: Queryable, userId: string, dish: Dish) {
  const shopper = await loadShopper(userId, tx);
  const menu = await readMenu(dish.restaurant_id, shopper, tx);
  const problem = menu.find(other => other.id === dish.id)!.problem;
  if (!problem) return;

  const closeInPrice = menu
    .filter(other => !other.problem)
    .toSorted((a, b) => Math.abs(a.price - dish.price) - Math.abs(b.price - dish.price));
  throw new Refusal(problem === 'allergen' ? 'ALLERGEN_BLOCKED' : 'DIET_BLOCKED', {
    hit: hitBy(dish, shopper.avoid),
    diet: shopper.diet,
    allergens: dish.allergens,
    alternatives: closeInPrice.slice(0, 3).map(({ id, name, price, allergens }) => ({ id, name, price, allergens })),
  });
}

/** What in a blocked dish the user avoids. Fish is found by the dish's name, so it is the reason when no label is. */
function hitBy(dish: { allergens: string[] }, avoid: string[]) {
  const labelled = dish.allergens.filter(allergen => avoid.includes(allergen));
  return labelled.length ? labelled : avoid.filter(allergen => allergen === 'fish');
}

async function switchRestaurant(
  tx: Queryable,
  cart: { id: string; restaurant_id: string | null },
  to: string,
  mayReplace: boolean,
) {
  const items = await tx.query('select guest_id from cart_items where cart_id = $1', [cart.id]);
  if (items.length && !mayReplace) {
    const [current] = await tx.query('select name from restaurants where id = $1', [cart.restaurant_id]);
    throw new Refusal('DIFFERENT_RESTAURANT', { current: current!.name });
  }
  if (items.some(item => item.guest_id)) throw new Refusal('GROUP_OPEN');
  await tx.query('delete from cart_items where cart_id = $1', [cart.id]);
  await tx.query('update carts set restaurant_id = $2 where id = $1', [cart.id, to]);
}

async function ownLine(tx: Queryable, cartId: string, dishId: string) {
  const [line] = await tx.query(
    `select quantity, shared from cart_items where cart_id = $1 and dish_id = $2 and guest_id is null
    order by shared limit 1`,
    [cartId, dishId],
  );
  return line as { quantity: number; shared: boolean } | undefined;
}

async function writeLine(tx: Queryable, cartId: string, dish: Dish, quantity: number, shared: boolean) {
  await tx.query(
    `insert into cart_items (cart_id, restaurant_id, dish_id, quantity, shared) values ($1, $2, $3, $4, $5)
    on conflict (cart_id, dish_id, guest_id, shared) do update set quantity = excluded.quantity`,
    [cartId, dish.restaurant_id, dish.id, quantity, shared],
  );
}

async function notYourLine(tx: Queryable, cartId: string, dishId: string) {
  const [guest] = await tx.query(
    `select g.seat from cart_items i join guests g on g.id = i.guest_id
    where i.cart_id = $1 and i.dish_id = $2 order by g.seat limit 1`,
    [cartId, dishId],
  );
  return guest ? new Refusal('GUEST_DISH', { seat: guest.seat }) : new Refusal('NOT_IN_CART');
}

// ---------- Showing the cart

export async function viewCart(userId: string) {
  const [shopper, lines] = await Promise.all([loadShopper(userId), readLines(userId)]);
  const own = lines.filter(line => line.seat === null);
  const total = totalOf(lines);
  const ownTotal = totalOf(own);
  const isGroup = own.length < lines.length || lines.some(line => line.shared);
  // The budget is the user's own, so it is compared with their own dishes.
  const overBy = shopper.budget === null ? 0 : Math.max(0, ownTotal - shopper.budget);
  const cheaper = overBy ? await cheaperSizes(own, shopper) : [];

  return {
    restaurant: lines[0] ? { id: lines[0].restaurant_id, name: lines[0].restaurant } : null,
    items: lines.map(line => ({
      dish_id: line.dish_id,
      name: line.name,
      quantity: line.quantity,
      price: line.price,
      line_total: line.price * line.quantity,
      ...(line.seat !== null && { added_by: guestName(line.seat) }),
      ...(line.shared && { to_share: true }),
    })),
    total,
    ...(isGroup && { your_dishes_total: ownTotal }),
    budget: shopper.budget,
    over_budget: overBy > 0,
    over_budget_by: overBy,
    ...(cheaper.length && { cheaper_same_dish: cheaper }),
    warnings: warningsFor(shopper, lines, { total, ownTotal, overBy, cheaper }),
  };
}

type Cheaper = { instead_of: string; dish_id: string; name: string; price: number; spice_level: number; saves: number };

/** The same dish at the same place, listed for less: a kinder answer to "over budget" than a bare warning. */
const cheaperSizes = (lines: CartLine[], shopper: Shopper) =>
  db.query(
    `select distinct on (mine.id) mine.id as instead_of, other.id as dish_id, other.name, other.price, other.spice_level,
    (mine.price - other.price) * wanted.quantity as saves
  from unnest($1::text[], $2::int[]) as wanted(dish_id, quantity)
  join dishes mine on mine.id = wanted.dish_id
  join dishes other on other.restaurant_id = mine.restaurant_id and other.price < mine.price
    and split_part(other.name, ' (', 1) = split_part(mine.name, ' (', 1)
  where dish_problem(other, $3, $4) is null
  order by mine.id, other.price, abs(other.spice_level - mine.spice_level), other.id`,
    [lines.map(line => line.dish_id), lines.map(line => line.quantity), shopper.diet, shopper.avoid],
  ) as Promise<Cheaper[]>;

function warningsFor(
  shopper: Shopper,
  lines: CartLine[],
  cart: { total: number; ownTotal: number; overBy: number; cheaper: Cheaper[] },
) {
  const warnings: string[] = [];
  // An allergy can be named after the dish went in. The order is refused then, and the cart says so before.
  for (const line of lines) {
    const reasons = [
      line.allergen_for && `contains an allergen avoided by ${line.allergen_for}`,
      line.diet_for && `does not fit the diet of ${line.diet_for}`,
    ].filter(Boolean);
    if (reasons.length)
      warnings.push(
        `${line.name} (${line.dish_id}) ${reasons.join(' and ').replace(/\byou\b/g, 'the user')}. It cannot be ordered: tell the user, and take it out.`,
      );
  }
  if (cart.overBy) {
    const what = cart.ownTotal < cart.total ? "user's own dishes come to" : 'total is';
    warnings.push(
      `The ${what} ₹${cart.overBy} above the user's ₹${shopper.budget} budget. Tell the user before they confirm.`,
    );
  }
  if (cart.cheaper.length) {
    const offers = cart.cheaper.map(dish => `${dish.name} (${dish.dish_id}) at ₹${dish.price}`).join(', ');
    const lowest = cart.total - cart.cheaper.reduce((sum, dish) => sum + dish.saves, 0);
    warnings.push(
      `The same dish is listed for less here: ${offers}. That would make the total ₹${lowest}. Offer it; do not swap without asking.`,
    );
  }
  if (lines[0] && lines[0].restaurant_city !== shopper.city) {
    warnings.push(`This restaurant is in ${lines[0].restaurant_city}, but the user's address is in ${shopper.city}.`);
  }
  if (lines.length && shopper.unverified_allergens.length) {
    warnings.push(
      `Dishes are not labelled for ${shopper.unverified_allergens.join(', ')}, which the user avoids. Tell them we cannot check it.`,
    );
  }
  if (lines.length && shopper.diet === 'jain') warnings.push(JAIN_MARK);
  return warnings;
}

// ---------- An allergy named in conversation

/** Adds to what the user avoids, from now on. It can never remove: only the user can, on the profile page. */
export async function avoidAllergen(userId: string, named: string) {
  const { known: allergens, unknown } = readAllergens(named);
  if (!allergens.length) throw new Refusal('UNKNOWN_ALLERGEN', { known: [...ALLERGENS] });

  const { avoid, conflicts } = await transaction(async tx => {
    await lockCart(tx, userId);
    await tx.query(
      `update profiles set chat_allergens = array(select distinct unnest(chat_allergens::text[] || $2::text[]) order by 1)
      where user_id = $1`,
      [userId, allergens],
    );
    const shopper = await loadShopper(userId, tx);
    const inCart = await tx.query(
      `select d.id, d.name, d.allergens from carts c join cart_items i on i.cart_id = c.id join dishes d on d.id = i.dish_id
      where c.user_id = $1 and (i.guest_id is null or i.shared) and has_allergen(d.allergens, d.name, $2) order by d.id`,
      [userId, shopper.avoid],
    );
    return { avoid: shopper.avoid, conflicts: inCart };
  });
  return {
    avoiding: avoid,
    cart_conflicts: conflicts.map(dish => ({
      dish_id: dish.id,
      name: dish.name,
      contains: hitBy(dish as Dish, avoid),
    })),
    summary:
      `Now avoiding ${avoid.join(', ')}.` +
      (avoid.includes('fish') ? ' Fish has no label, so it is found by the name of the dish only.' : '') +
      (unknown.length ? ` We cannot check for ${unknown.join(', ').slice(0, 60)}. Tell the user.` : '') +
      (conflicts.length
        ? ` Already in the cart and must be removed: ${conflicts.map(dish => dish.name).join(', ')}.`
        : ''),
  };
}
