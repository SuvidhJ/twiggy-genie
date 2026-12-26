// search_restaurants: reads the request, applies the user's own rules, and explains the result.
import { db } from '../db.ts';
import { tidyWord } from './allergens.ts';
import { type Counts, type Criteria, type FoundDish, searchDishes } from './dish-search.ts';
import { Refusal } from './errors.ts';
import { findPlace } from './find-place.ts';
import { type Limits, readQuery, sortIn, type Understood } from './read-query.ts';
import { type Shopper, loadShopper } from './shopper.ts';
import { type Vocabulary, vocabularyOf } from './spelling.ts';
import { summarise } from './search-summary.ts';
import { CUISINES } from './words.ts';

export type SearchInput = Limits & { query?: string; exclude?: string[]; sort?: string; limit?: number };

let vocabulary: Promise<Vocabulary> | undefined;
/** The catalogue does not change while the app runs, so its words are read once. */
export const menuVocabulary = () =>
  (vocabulary ??= db
    .query('select name from dishes union select cuisine from restaurants')
    .then(rows => vocabularyOf(rows.map(row => row.name)))
    .catch(error => {
      vocabulary = undefined;
      throw error;
    }));

export async function searchRestaurants(userId: string, input: SearchInput) {
  const shopper = await loadShopper(userId);
  const text = input.query ?? '';
  const named = await findPlace(text, shopper.city);
  const place = named.kind === 'found' ? named.place : null;

  const words = await menuVocabulary();
  const { cuisine, otherWords } = readCuisine(input.cuisine);
  const reading = readQuery([named.kind === 'found' ? named.rest : text, otherWords].filter(Boolean).join(', '), words);
  const { terms, unknown } = reading;
  const { city: cityInText, ...understood } = reading.understood;
  const understoodSomething = Object.keys(understood).length > 0 || place !== null;
  if (text.trim() && !terms.length && !understoodSomething && !/[a-z\p{Script=Devanagari}]/iu.test(text))
    throw new Refusal('EMPTY_QUERY');

  const limits = tighten({ ...input, cuisine }, understood);
  const criteria: Criteria = {
    city: shopper.city,
    diet: understood.jain ? 'jain' : shopper.diet,
    avoid: [...new Set([...shopper.avoid, ...(understood.avoid ?? [])])],
    lat: shopper.lat,
    lng: shopper.lng,
    budget: shopper.budget,
    terms,
    exclude: [...new Set([...(understood.exclude ?? []), ...excludedWords(input.exclude ?? [], words)])],
    max_price: wholeRupees(limits.max_price),
    max_eta_minutes: wholeRupees(limits.max_eta_minutes),
    min_spice: limits.min_spice === undefined ? null : Math.ceil(limits.min_spice),
    max_spice: limits.max_spice === undefined ? null : Math.floor(limits.max_spice),
    min_rating: limits.min_rating ?? null,
    veg_only: limits.veg_only ?? false,
    cuisine: limits.cuisine ?? null,
    restaurant_id: place?.id ?? null,
    sort: sortIn(input.sort ?? '') ?? sortIn(text),
    limit: Math.floor(input.limit ?? 10),
  };

  if (named.kind === 'problem') {
    const others = named.similar.length ? [] : byRestaurant(await otherFood({ ...criteria, exclude: [] }));
    return placeProblem(named.reason, named.similar, others, shopper, input);
  }

  const found = await searchDishes(criteria);
  // Text was given, but it names no food that we have ("pizza"): nothing matches, whatever the filters found.
  const nothingWeSell = !terms.length && !understood.cuisine && unknown.length > 0;
  const counts = nothingWeSell ? NO_MATCHES : found.counts;
  const matching = nothingWeSell ? [] : found.dishes.filter(dish => dish.exact);
  const similar = nothingWeSell ? (understoodSomething ? found.dishes : []) : found.dishes.filter(dish => !dish.exact);
  const closest = nothingWeSell || matching.length ? [] : await closestMisses(criteria);
  const together = !nothingWeSell && !matching.length && terms.length > 1 ? await dishesTogether(criteria) : [];
  const isEmpty = !matching.length && !similar.length && !closest.length;
  const instead = isEmpty ? await otherFood(criteria) : [];

  return {
    summary: summarise({
      shopper,
      text,
      reading,
      place,
      counts,
      matching,
      similar,
      closest,
      instead,
      together,
      avoid: criteria.avoid,
      diet: criteria.diet,
      sort: criteria.sort,
      nothingWeSell,
      understoodSomething,
      cityInText,
    }),
    total_matches: counts.matches,
    ...(unknown.length && { not_understood: unknown }),
    restaurants: byRestaurant(matching),
    ...(closest.length && { closest: closest.map(miss => miss.result) }),
    ...(together.length && { together: together.map(menu => byRestaurant(menu)[0]) }),
    ...(similar.length && !matching.length && { similar: byRestaurant(similar) }),
    ...(instead.length && { instead: byRestaurant(instead) }),
    hidden: { allergen: counts.allergen, diet: counts.diet, over_budget: counts.over_budget, closed: counts.closed },
    filters_applied: {
      city: shopper.city,
      diet: shopper.diet,
      avoid: criteria.avoid,
      ...withoutQuery(input),
      ...limits,
      ...(criteria.sort && { sort: criteria.sort }),
    },
    ...(understoodSomething && { understood_from_text: { ...understood, ...(place && { restaurant: place.name }) } }),
  };
}

/** "south-indian" is a cuisine of ours. "Dessert" or "Punjabi" is not, so it is read like any other search words. */
function readCuisine(sent = '') {
  const cuisine = CUISINES.find(name => name.toLowerCase() === tidyWord(sent));
  return { cuisine, otherWords: cuisine ? '' : sent };
}

const NO_MATCHES: Counts = { matches: 0, over_budget: 0, allergen: 0, diet: 0, closed: 0 };
const withoutQuery = ({ query: _, cuisine: __, sort: ___, ...rest }: SearchInput) => rest;

/** Joins the filters sent with the ones read from the text. For price and time the lower limit wins. */
function tighten(sent: Limits, read: Understood): Limits {
  const lower = (a?: number, b?: number) => (a === undefined ? b : b === undefined ? a : Math.min(a, b));
  const limits: Limits = {
    max_price: lower(sent.max_price, read.max_price),
    max_eta_minutes: lower(sent.max_eta_minutes, read.max_eta_minutes),
    max_spice: lower(sent.max_spice, read.max_spice),
    min_spice: sent.min_spice ?? read.min_spice,
    min_rating: sent.min_rating ?? read.min_rating,
    veg_only: sent.veg_only || read.veg_only,
    cuisine: sent.cuisine ?? read.cuisine,
  };
  return Object.fromEntries(Object.entries(limits).filter(([, value]) => value !== undefined));
}

/** Rounds down and caps, so that 300.5 or a huge number is a limit and not a database error. */
const wholeRupees = (value?: number) =>
  value === undefined ? null : Math.max(-1, Math.min(Math.floor(value), 1_000_000));

function excludedWords(phrases: string[], words: Vocabulary) {
  return phrases.flatMap(phrase => {
    const { terms, understood } = readQuery(phrase, words);
    if (understood.cuisine) return ['desserts'];
    const plain = phrase.toLowerCase().match(/[a-z]+/g) ?? [];
    return [...terms, ...plain].filter(word => words.has(word) && word !== 'food');
  });
}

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
async function closestMisses(criteria: Criteria): Promise<ClosestMiss[]> {
  const misses: ClosestMiss[] = [];
  for (const { limit, best, describe } of RELAXABLE) {
    if (criteria[limit] === null) continue;
    const relaxed = { ...criteria, [limit]: null, limit: 1000, ...(limit === 'max_price' && { budget: null }) };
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
async function dishesTogether(criteria: Criteria): Promise<FoundDish[][]> {
  const { dishes } = await searchDishes({ ...criteria, limit: 1000 });
  const menus: FoundDish[][] = [];
  for (const menu of Map.groupBy(dishes, dish => dish.restaurant_id).values()) {
    const missing = new Set(criteria.terms);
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
async function otherFood(criteria: Criteria) {
  const { dishes } = await searchDishes({ ...criteria, terms: [], cuisine: null, restaurant_id: null, limit: 3 });
  return dishes;
}

function byRestaurant(dishes: FoundDish[]) {
  return [...Map.groupBy(dishes, dish => dish.restaurant_id).values()].map(menu => ({
    id: menu[0]!.restaurant_id,
    name: menu[0]!.restaurant,
    cuisine: menu[0]!.cuisine,
    rating: menu[0]!.restaurant_rating,
    is_open: true,
    dishes: menu.map(
      ({ id, name, price, eta_minutes, spice_level, veg_type, allergens, rating, exact, over_budget }) => ({
        id,
        name,
        price,
        eta_minutes,
        spice_level,
        veg_type,
        allergens,
        rating,
        exact_match: exact,
        over_budget,
      }),
    ),
  }));
}

/** Told only that a place is not there, a model made one up. `others` are real dishes from other places. */
const placeProblem = (reason: string, similar: unknown[], others: unknown[], shopper: Shopper, input: SearchInput) => ({
  summary: others.length
    ? `${reason} The dishes under instead are from other restaurants here: offer only those.`
    : reason,
  total_matches: 0,
  restaurants: [],
  similar_restaurants: similar,
  ...(others.length && { instead: others }),
  hidden: { allergen: 0, diet: 0, over_budget: 0, closed: 0 },
  filters_applied: { city: shopper.city, diet: shopper.diet, avoid: shopper.avoid, ...withoutQuery(input) },
});
