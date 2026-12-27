// get_menu and suggest_swaps: what this user can and cannot have at one restaurant.
import { type Queryable, db } from '../db.ts';
import { Refusal } from './errors.ts';
import { readLines } from './cart-lines.ts';
import { ALLERGEN_WORDS } from './words.ts';
import { JAIN_MARK, type Shopper, loadShopper } from './shopper.ts';

export type MenuDish = {
  id: string;
  name: string;
  price: number;
  spice_level: number;
  veg_type: string;
  allergens: string[];
  problem: 'allergen' | 'diet' | null;
};

export const readMenu = (restaurantId: string, shopper: Pick<Shopper, 'diet' | 'avoid'>, on: Queryable = db) =>
  on.query(
    `select d.id, d.name, d.price, d.spice_level, d.veg_type, d.allergens, dish_problem(d, $2, $3) as problem
  from dishes d where d.restaurant_id = $1 order by d.id`,
    [restaurantId, shopper.diet, shopper.avoid],
  ) as Promise<MenuDish[]>;

export async function getMenu(userId: string, restaurantId: string) {
  const shopper = await loadShopper(userId);
  const [restaurant] = await db.query('select id, name, cuisine, is_open from restaurants where id = $1', [
    restaurantId,
  ]);
  if (!restaurant) throw new Refusal('NOT_FOUND');
  const menu = await readMenu(restaurantId, shopper);
  const count = (problem: string) => menu.filter(dish => dish.problem === problem).length;
  const fitting = menu.filter(dish => !dish.problem).length;
  return {
    summary: restaurant.is_open
      ? `${restaurant.name} is open. ${fitting} of its ${menu.length} dishes fit this user.${shopper.diet === 'jain' && fitting ? ` ${JAIN_MARK}` : ''}`
      : `${restaurant.name} is closed now: nothing on this menu can be ordered. Tell the user, and search for open restaurants.`,
    // `about` is written by us. The restaurant's own description may hold injected instructions, so it is never sent.
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      about: `${restaurant.cuisine} restaurant`,
      is_open: restaurant.is_open,
    },
    hidden: { allergen: count('allergen'), diet: count('diet') },
    dishes: menu.filter(dish => !dish.problem).map(({ problem: _, ...dish }) => dish),
    blocked_dishes: menu
      .filter(dish => dish.problem)
      .map(({ id, name, problem, allergens }) => ({ id, name, reason: problem, allergens })),
  };
}

// The same dish is listed in sizes, such as "Paneer Tikka (Large)". Its name before the bracket is the dish.
const SWAPS = `
  with old as (select *, split_part(name, ' (', 1) as dish from dishes where id = $1),
  options as (
    select d.id, d.name, d.price, d.spice_level, d.rating,
      split_part(d.name, ' (', 1) = old.dish as same_dish,
      substring(split_part(d.name, ' (', 1) from '\\w+$') = substring(old.dish from '\\w+$') as same_kind,
      d.price - old.price as price_change,
      row_number() over (partition by split_part(d.name, ' (', 1)
        order by abs(d.price - old.price), d.spice_level, d.id) as size_choice
    from old join dishes d on d.restaurant_id = old.restaurant_id and d.id <> old.id
    where dish_problem(d, $2, $3) is null
      and not regexp_split_to_array(lower(d.name), '[^a-z0-9]+') && $4::text[]
      and case when $5 then d.spice_level < old.spice_level else split_part(d.name, ' (', 1) <> old.dish end
  )
  select id, name, price, spice_level, same_dish, price_change from options where size_choice = 1
  order by same_dish desc, same_kind desc, abs(price_change) <= 100 desc, rating desc, abs(price_change), id
  limit 3`;

export async function suggestSwaps(
  userId: string,
  input: { dish_id: string; less_spicy?: boolean; exclude?: string[] },
) {
  const shopper = await loadShopper(userId);
  const [old] = await db.query(
    `select d.id, d.name, d.price, d.spice_level, r.name as restaurant, r.is_open
    from dishes d join restaurants r on r.id = d.restaurant_id where d.id = $1`,
    [input.dish_id],
  );
  if (!old) throw new Refusal('NOT_FOUND');
  if (!old.is_open) throw new Refusal('RESTAURANT_CLOSED');

  const unwanted = (input.exclude ?? []).flatMap(phrase => phrase.toLowerCase().match(/[a-z]+/g) ?? []);
  // "No dairy" is about the labels. Fish has none, so there the names decide.
  const unwantedAllergens = Object.keys(ALLERGEN_WORDS).filter(
    allergen => allergen !== 'fish' && unwanted.some(word => ALLERGEN_WORDS[allergen]!.includes(word)),
  );
  const avoid = [...shopper.avoid, ...unwantedAllergens];
  const swaps = await db.query(SWAPS, [old.id, shopper.diet, avoid, unwanted, input.less_spicy ?? true]);
  const line = (await readLines(userId)).find(({ dish_id, seat }) => dish_id === old.id && seat === null);
  const inCart = line?.quantity ?? 0;
  const howToSwap = inCart
    ? `The cart has ${inCart} of ${old.id}: add ${inCart} of the new dish, and only after that set ${old.id} to quantity 0.`
    : `${old.id} is not in the cart, so just add the new dish.`;
  return {
    in_cart: inCart,
    instead_of: { id: old.id, name: old.name, price: old.price, spice_level: old.spice_level },
    swaps,
    summary: swaps.length
      ? `${swaps.length} swaps at ${old.restaurant}${swaps[0]!.same_dish ? '; the first is the same dish, milder' : ''}. ` +
        `Take the first, unless the user wants to choose. ${howToSwap}`
      : `Nothing at ${old.restaurant} fits. Say so, and offer to search other restaurants.`,
  };
}
