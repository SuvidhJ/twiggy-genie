// search_restaurants: reads the request, applies the user's own rules, and explains the result.
import { db } from '../db.ts';
import { tidyWord } from './allergens.ts';
import { cheapestOverBudget, closestMisses, dishesTogether, eachOnItsOwn, otherFood } from './alternatives.ts';
import { compareWithMenus } from './asked-dishes.ts';
import { type Counts, type Criteria, type FoundDish, searchDishes } from './dish-search.ts';
import { Refusal } from './errors.ts';
import { findPlace } from './find-place.ts';
import { type Limits, readQuery, readRequest, type Understood } from './read-query.ts';
import { sortIn } from './read-sort.ts';
import { type Shopper, loadShopper } from './shopper.ts';
import { type Vocabulary, vocabularyOf } from './spelling.ts';
import { summarise } from './search-summary.ts';
import { ALLERGEN_WORDS, CUISINES } from './words.ts';

export type SearchInput = Limits & { query?: string; exclude?: string[]; sort?: string; limit?: number };

type Catalogue = { words: Vocabulary; dishNames: string[][] };
let catalogue: Promise<Catalogue> | undefined;
/** The catalogue does not change while the app runs, so its names are read once. */
const readCatalogue = () =>
  (catalogue ??= db
    .query(
      "select distinct split_part(name, ' (', 1) as dish, name from dishes union select null, cuisine from restaurants",
    )
    .then(rows => ({
      words: vocabularyOf(rows.map(row => row.name)),
      dishNames: rows.flatMap(row => (row.dish ? [row.dish.toLowerCase().split(' ')] : [])),
    }))
    .catch(error => {
      catalogue = undefined;
      throw error;
    }));
export const menuVocabulary = async () => (await readCatalogue()).words;

export async function searchRestaurants(userId: string, input: SearchInput) {
  const shopper = await loadShopper(userId);
  const text = input.query ?? '';
  const named = await findPlace(text, shopper.city);
  const place = named.kind === 'found' ? named.place : null;

  const { words, dishNames } = await readCatalogue();
  const { cuisine, otherWords } = readCuisine(input.cuisine);
  const request = readRequest(
    [named.kind === 'found' ? named.rest : text, otherWords].filter(Boolean).join(', '),
    words,
  );
  const asked = compareWithMenus(request.dishes, request.isChoice, dishNames);
  const { unknown } = request;
  const { city: cityInText, ...understood } = request.understood;
  const understoodSomething = Object.keys(understood).length > 0 || place !== null;
  if (text.trim() && !request.terms.length && !understoodSomething && !/[a-z\p{Script=Devanagari}]/iu.test(text))
    throw new Refusal('EMPTY_QUERY');

  const limits = tighten({ ...input, cuisine }, understood);
  const excluded = readExclusions(input.exclude ?? [], words);
  const sort = sortIn(input.sort ?? '') ?? sortIn(text);
  const criteria: Criteria = {
    city: shopper.city,
    diet: understood.jain ? 'jain' : shopper.diet,
    avoid: [...new Set([...shopper.avoid, ...(understood.avoid ?? []), ...excluded.avoid])],
    lat: shopper.lat,
    lng: shopper.lng,
    budget: shopper.budget,
    dishes: asked.wanted,
    exclude: [...new Set([...(understood.exclude ?? []), ...excluded.words])],
    above_price: null,
    max_price: wholeRupees(limits.max_price),
    max_eta_minutes: wholeRupees(limits.max_eta_minutes),
    min_spice: limits.min_spice === undefined ? null : Math.ceil(limits.min_spice),
    max_spice: limits.max_spice === undefined ? null : Math.floor(limits.max_spice),
    min_rating: limits.min_rating ?? null,
    veg_only: limits.veg_only ?? false,
    nonveg_only: understood.nonveg_only ?? false,
    cuisine: limits.cuisine ?? null,
    restaurant_id: place?.id ?? null,
    sort,
    limit: Math.floor(input.limit ?? 10),
  };

  if (named.kind === 'problem') {
    const others = named.similar.length ? [] : byRestaurant(await otherFood({ ...criteria, exclude: [] }), false);
    return placeProblem(named.reason, named.similar, others, shopper, input);
  }

  const found = await searchDishes(criteria);
  // Text was given, but it names no food that we have ("pizza"), or only shares a word with it ("chicken momos"):
  // nothing matches, whatever the filters found.
  const nothingWeSell = !request.terms.length && !understood.cuisine && unknown.length > 0;
  const isOnNoMenu = nothingWeSell || asked.isAllMissing;
  const counts = isOnNoMenu ? NO_MATCHES : found.counts;
  const matching = isOnNoMenu ? [] : found.dishes.filter(dish => dish.exact);
  const hasNone = !isOnNoMenu && !matching.length;
  const closest = hasNone ? await closestMisses(criteria) : [];
  const several = hasNone && !request.isChoice && request.terms.length > 1;
  const together = several ? await dishesTogether(criteria) : [];
  const parts = request.dishes.map(dish => dish.words).filter(dish => dish.length);
  const onTheirOwn =
    several && !together.length && parts.length > 1 ? await eachOnItsOwn(criteria, parts) : { counts: [], dishes: [] };
  const similar = matching.length
    ? []
    : isOnNoMenu
      ? understoodSomething || request.terms.length
        ? found.dishes
        : []
      : onTheirOwn.dishes.length
        ? onTheirOwn.dishes
        : found.dishes;
  const isEmpty = !matching.length && !similar.length && !closest.length;
  const instead = isEmpty ? await otherFood(criteria) : [];
  const isLimitedByBudget = counts.matches > 0 && counts.over_budget > 0 && limits.max_price! > shopper.budget!;

  return {
    summary: summarise({
      shopper,
      text,
      request,
      excluded,
      asked,
      place,
      counts,
      matching,
      similar,
      closest,
      instead,
      together,
      onTheirOwn: onTheirOwn.counts,
      overBudget: isLimitedByBudget ? await cheapestOverBudget(criteria) : undefined,
      avoid: criteria.avoid,
      diet: criteria.diet,
      sort,
      unknownSort: input.sort && !sortIn(input.sort) ? input.sort : undefined,
      nothingWeSell,
      understoodSomething,
      cityInText,
    }),
    total_matches: counts.matches,
    ...(unknown.length && { not_understood: unknown }),
    restaurants: byRestaurant(matching, true),
    ...(closest.length && { closest: closest.map(miss => miss.result) }),
    ...(together.length && { together: together.map(menu => byRestaurant(menu, false)[0]) }),
    ...(similar.length && { similar: byRestaurant(similar, false) }),
    ...(instead.length && { instead: byRestaurant(instead, false) }),
    hidden: { allergen: counts.allergen, diet: counts.diet, over_budget: counts.over_budget, closed: counts.closed },
    filters_applied: {
      city: shopper.city,
      diet: shopper.diet,
      avoid: criteria.avoid,
      ...withoutQuery(input),
      ...limits,
      ...(sort && { sort }),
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

export type Exclusions = { avoid: string[]; words: string[]; cannot_check: string[] };
/** The `exclude` filter: an allergen, words of our menus, or something that no menu lists. */
function readExclusions(phrases: string[], words: Vocabulary): Exclusions {
  const read = phrases.map(phrase => {
    const { terms, understood } = readQuery(phrase, words);
    const plain = phrase.toLowerCase().match(/[a-z]+/g) ?? [];
    const onMenus = understood.cuisine
      ? ['desserts']
      : [...terms, ...plain].filter(word => words.has(word) && word !== 'food');
    // Fish is no label, so there the names of the dishes decide.
    const allergens = Object.keys(ALLERGEN_WORDS).filter(
      allergen => allergen !== 'fish' && plain.some(word => ALLERGEN_WORDS[allergen]!.includes(word)),
    );
    return { phrase, onMenus, allergens };
  });
  return {
    avoid: read.flatMap(({ allergens }) => allergens),
    words: read.flatMap(({ onMenus }) => onMenus),
    cannot_check: read
      .filter(({ onMenus, allergens, phrase }) => phrase.trim() && !onMenus.length && !allergens.length)
      .map(({ phrase }) => phrase.trim()),
  };
}

/** `isAsked` is false for dishes that are only offered in place of what was asked. */
function byRestaurant(dishes: FoundDish[], isAsked: boolean) {
  return [...Map.groupBy(dishes, dish => dish.restaurant_id).values()].map(menu => ({
    id: menu[0]!.restaurant_id,
    name: menu[0]!.restaurant,
    cuisine: menu[0]!.cuisine,
    rating: menu[0]!.restaurant_rating,
    is_open: true,
    dishes: menu.map(({ id, name, price, eta_minutes, spice_level, veg_type, allergens, rating, over_budget }) => ({
      id,
      name,
      price,
      eta_minutes,
      spice_level,
      veg_type,
      allergens,
      rating,
      exact_match: isAsked,
      over_budget,
    })),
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
