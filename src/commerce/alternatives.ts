// What to offer when nothing fits: the nearest dish over one limit, several dishes from one place, or other food.
import { type Criteria, type FoundDish, searchDishes } from './dish-search.ts';

export type ClosestMiss = { limit: string; note: string; result: Record<string, unknown> };
const RELAXABLE: {
  limit: keyof Criteria;
  best: (a: FoundDish, b: FoundDish) => number;
  describe: (dish: FoundDish) => string;
}[] = [
  {
    limit: 'max_eta_minutes',
    best: (a, b) => a.eta_minutes - b.eta_minutes,
    describe: d => `the quickest arrives in ${d.eta_minutes} minutes`,
  },
  { limit: 'max_price', best: (a, b) => a.price - b.price, describe: d => `the cheapest is ₹${d.price}` },
  {
    limit: 'min_spice',
    best: (a, b) => b.spice_level - a.spice_level,
    describe: d => `the spiciest is level ${d.spice_level} of 5`,
  },
  {
    limit: 'max_spice',
    best: (a, b) => a.spice_level - b.spice_level,
    describe: d => `the mildest is level ${d.spice_level} of 5`,
  },
  {
    limit: 'min_rating',
    best: (a, b) => b.restaurant_rating - a.restaurant_rating,
    describe: d => `the best-rated place has ${d.restaurant_rating}`,
  },
];

/**
 * Nothing fits: drop one limit at a time and name the nearest dish. Diet, allergens and closed places are never
 * relaxed.
 */
export async function closestMisses(criteria: Criteria): Promise<ClosestMiss[]> {
  const misses: ClosestMiss[] = [];
  for (const { limit, best, describe } of RELAXABLE) {
    if (criteria[limit] === null) continue;
    const relaxed = {
      ...criteria,
      [limit]: null,
      sort: null,
      limit: 1000,
      ...(limit === 'max_price' && { budget: null }),
    };
    const { dishes } = await searchDishes(relaxed);
    const [dish] = dishes
      .filter(d => d.exact)
      .toSorted((a, b) => best(a, b) || b.rating - a.rating || a.price - b.price);
    if (!dish) continue;
    misses.push({
      limit,
      note:
        `Without ${limit}, ${describe(dish)}: ${dish.name} (${dish.id}) at ${dish.restaurant}, ₹${dish.price}, ${dish.eta_minutes} minutes. ` +
        'Offer it as over the limit; do not add it without asking.',
      result: {
        without: limit,
        id: dish.id,
        name: dish.name,
        restaurant: { id: dish.restaurant_id, name: dish.restaurant },
        price: dish.price,
        eta_minutes: dish.eta_minutes,
        spice_level: dish.spice_level,
      },
    });
  }
  return misses;
}

const wordsOf = (dish: FoundDish) => new Set(`${dish.name} ${dish.cuisine}`.toLowerCase().match(/[a-z0-9]+/g) ?? []);

/**
 * "Idli with medu vada" is two dishes. A cart holds one restaurant, so these are the restaurants where a few dishes
 * have all the words between them, the fewest dishes first.
 */
export async function dishesTogether(criteria: Criteria): Promise<FoundDish[][]> {
  const { dishes } = await searchDishes({ ...criteria, sort: null, limit: 1000 });
  const menus: FoundDish[][] = [];
  for (const menu of Map.groupBy(dishes, dish => dish.restaurant_id).values()) {
    const missing = new Set(criteria.dishes.flat());
    const chosen: FoundDish[] = [];
    const gain = (dish: FoundDish) => [...wordsOf(dish)].filter(word => missing.has(word)).length;
    while (missing.size) {
      const best = menu.toSorted((a, b) => gain(b) - gain(a) || b.rating - a.rating || a.price - b.price)[0]!;
      if (!gain(best)) break;
      chosen.push(best);
      wordsOf(best).forEach(word => missing.delete(word));
    }
    if (!missing.size) menus.push(chosen);
  }
  const rating = (menu: FoundDish[]) => menu.reduce((sum, dish) => sum + dish.rating, 0) / menu.length;
  return menus.toSorted((a, b) => a.length - b.length || rating(b) - rating(a)).slice(0, 3);
}

/** Well-rated food of any kind within the other limits, so that an assistant has something real to offer. */
export async function otherFood(criteria: Criteria) {
  const anyFood = { ...criteria, dishes: [], cuisine: null, restaurant_id: null, limit: 3 };
  // Asked for meat, someone whose diet has none is offered what they can eat.
  return (await searchDishes({ ...anyFood, nonveg_only: criteria.nonveg_only && criteria.diet === 'nonveg' })).dishes;
}

export type OnItsOwn = { name: string; count: number };

/** They named several dishes and no place has them all: how many there are of each, and the ones that there are. */
export async function eachOnItsOwn(criteria: Criteria, dishes: string[][]) {
  const found = await Promise.all(dishes.map(words => searchDishes({ ...criteria, dishes: [words] })));
  const counts: OnItsOwn[] = found.map(({ counts: { matches } }, i) => ({
    name: dishes[i]!.join(' '),
    count: matches,
  }));
  const available = dishes.filter((_, i) => counts[i]!.count > 0);
  return { counts, dishes: available.length ? (await searchDishes({ ...criteria, dishes: available })).dishes : [] };
}

/** What the budget leaves out although the user named a higher price: the cheapest of it, so that it can be offered. */
export async function cheapestOverBudget(criteria: Criteria) {
  const over = { ...criteria, budget: null, above_price: criteria.budget, sort: 'cheapest' as const, limit: 1 };
  return (await searchDishes(over)).dishes[0];
}
