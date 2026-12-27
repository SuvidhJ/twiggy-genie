// Says in plain words what a search found, what it hid, and what the assistant should do about it.
// Weak models read little more than the first sentence, so that one carries the point.
import type { ClosestMiss, OnItsOwn } from './alternatives.ts';
import type { Asked } from './asked-dishes.ts';
import type { Counts, FoundDish, Sort } from './dish-search.ts';
import type { Request } from './read-query.ts';
import type { Exclusions } from './search.ts';
import { JAIN_MARK, type Shopper } from './shopper.ts';

type Outcome = {
  shopper: Shopper;
  text: string;
  request: Request;
  excluded: Exclusions;
  asked: Asked;
  place: { name: string } | null;
  counts: Counts;
  matching: FoundDish[];
  similar: FoundDish[];
  closest: ClosestMiss[];
  /** The profile's diet, or Jain when this search asks for it. */
  diet: string;
  instead: FoundDish[];
  /** Restaurants whose dishes have all the words between them. */
  together: FoundDish[][];
  /** Each of several dishes, when no place has them all. */
  onTheirOwn: OnItsOwn[];
  /** The cheapest dish that only the budget leaves out, when the user named a higher price. */
  overBudget: FoundDish | undefined;
  avoid: string[];
  sort: Sort | null;
  unknownSort: string | undefined;
  nothingWeSell: boolean;
  understoodSomething: boolean;
  cityInText?: string;
};

const SORTED: Record<Sort, string> = {
  cheapest: 'the cheapest first',
  fastest: 'the fastest first',
  best_dish: 'the best rated dishes first',
  best_restaurant: 'the best rated restaurants first, by restaurant rating, up to three dishes from each',
};

export function summarise(o: Outcome): string {
  const { shopper, counts, request } = o;
  const leftOut = new Set([...(request.understood.avoid ?? []), ...o.excluded.avoid]);
  const newAllergens = [...leftOut].filter(allergen => !shopper.avoid.includes(allergen));
  const cannotCheck = [...(request.understood.cannot_check ?? []), ...o.excluded.cannot_check];
  const hasMatches = counts.matches > 0 || o.matching.length > 0;
  const hasSome = o.onTheirOwn.some(({ count }) => count);

  const sentences: [when: unknown, say: string | undefined][] = [
    [
      o.cityInText && o.cityInText !== shopper.city,
      `Only ${shopper.city} was searched, the user's city. ${o.cityInText} cannot be delivered to this address.`,
    ],
    [true, headline(o)],
    [o.sort && o.matching.length, `They are sorted with ${SORTED[o.sort!]}.`],
    [/\b(?:popular|famous|trending)\b/i.test(o.text), 'We do not record what is popular, so this goes by rating.'],
    [o.unknownSort, `Cannot sort by "${o.unknownSort?.slice(0, 40)}".`],
    [request.understood.nonveg_only && hasMatches, 'Only dishes with meat, fish or seafood; egg dishes are left out.'],
    [counts.matches && counts.over_budget, leftOutByBudget(o)],
    [
      counts.allergen,
      `${counts.allergen} are hidden because they contain an allergen this user avoids (${o.avoid.join(', ')}).`,
    ],
    [counts.diet, `${counts.diet} are hidden because they do not fit a ${o.diet} diet.`],
    [o.diet === 'jain' && (o.matching.length || o.similar.length || o.instead.length), JAIN_MARK],
    [
      counts.closed && !hasMatches,
      `${counts.closed} would fit, but only at restaurants that are closed now. Tell the user.`,
    ],
    [
      !o.nothingWeSell && request.unknown.length,
      `Not understood, so not used: ${request.unknown.join(' ').slice(0, 60)}. If that is part of the dish they asked for, first tell them that it is on no menu.`,
    ],
    [
      request.unwanted.length,
      `Not understood, so not left out: ${request.unwanted.join(', ').slice(0, 60)}. If that is an ingredient they do not want, tell them that menus do not list it.`,
    ],
    [
      newAllergens.length,
      `${newAllergens.join(', ')} was left out of this search only. If the user has an allergy, call avoid_allergen so the cart is checked too.`,
    ],
    [
      shopper.unverified_allergens.length,
      `Dishes are not labelled for ${shopper.unverified_allergens.join(', ')}, which this user avoids. Tell the user we cannot check it.`,
    ],
    [
      cannotCheck.length,
      `Menus do not list ingredients, so "no ${cannotCheck.join(', ').slice(0, 60)}" could not be checked. Tell the user.`,
    ],
    [
      !o.nothingWeSell && !hasMatches && o.similar.length,
      hasSome
        ? 'The ones that there are, are listed under similar.'
        : 'Dishes under similar are different dishes. Offer them only as alternatives.',
    ],
    [o.together.length, togetherLine(o.together)],
    [o.instead.length, 'Dishes under instead are other food that fits this user. Offer only these.'],
    [!hasMatches && !hasSome && !o.together.length, 'First tell the user that what they asked for is not available.'],
    ...o.closest.map(miss => [true, miss.note] as [unknown, string]),
  ];
  return sentences
    .filter(([when]) => when)
    .map(([, say]) => say)
    .join(' ');
}

const togetherLine = ([menu]: FoundDish[][]) =>
  menu &&
  `If they asked for several dishes, ${menu[0]!.restaurant} has them: ${menu.map(dish => `${dish.name} (${dish.id})`).join(' and ')}. ` +
    'Add each of them, in the portions they asked for; more places are under together. If they asked for one dish, first tell them that it is not available.';

function leftOutByBudget({ shopper, counts, overBudget: dish }: Outcome) {
  const said = `${counts.over_budget} more are left out because they cost more than the user's budget of ₹${shopper.budget}.`;
  if (!dish) return said;
  return (
    `${said} A higher max_price does not change the budget. The cheapest of them is ${dish.name} (${dish.id}) at ` +
    `${dish.restaurant}, ₹${dish.price}: tell the user, and add it only if they agree to go over. They can raise the budget on their profile page.`
  );
}

const quoted = (names: string[]) => names.map(name => `"${name.slice(0, 40)}"`).join(' and ');

function headline(o: Outcome): string {
  const { asked, counts, request, shopper } = o;
  const at = o.place ? ` at ${o.place.name}` : '';
  const text = o.text ? `"${o.text.slice(0, 60)}"` : 'these filters';
  if (o.nothingWeSell) {
    const similar = o.similar.length
      ? ' Dishes under similar only fit the rest of the request. Say so before offering them.'
      : '';
    return `Nothing on any menu matches "${request.unknown.join(' ').slice(0, 40)}".${similar}`;
  }
  if (asked.isAllMissing)
    return `No menu has ${quoted(asked.notSold)}: tell the user that first.${o.similar.length ? ` Dishes under similar only share "${request.terms.join(' ')}" with it.` : ''}`;
  if (o.text.trim() && !request.terms.length && !o.understoodSomething && !o.sort)
    return `${text} names no dish, cuisine or limit, so these are simply the top-rated of ${counts.matches} dishes. Ask the user what they would like.`;

  const notSold = asked.notSold.length ? `No menu has ${quoted(asked.notSold)}: tell the user that first. ` : '';
  // "Zingy dosa" matched only "dosa", so that is what the first sentence says.
  const what =
    request.unknown.length && asked.wanted.length ? quoted(asked.wanted.map(words => words.join(' '))) : text;
  if (counts.matches)
    return `${notSold}${counts.matches} ${counts.matches === 1 ? 'dish matches' : 'dishes match'} ${what}${at}.`;
  if (o.matching.length) {
    const listed = o.sort && o.sort !== 'cheapest' ? 'Some' : `The cheapest, from ₹${o.matching[0]!.price},`;
    return (
      `${notSold}Nothing for ${what} is within the user's budget of ₹${shopper.budget}; ${counts.over_budget} dishes cost more. ` +
      `${listed} are listed, marked over_budget. Tell the user the price, and add one only if they agree to go over their budget.`
    );
  }
  if (o.onTheirOwn.some(({ count }) => count)) return `${notSold}${whichThereAre(o.onTheirOwn)}`;
  return `${notSold}No dish${at} matches ${what} for this user.`;
}

/** "Idli and butter chicken" where no one sells butter chicken: say which of them can be had. */
function whichThereAre(dishes: OnItsOwn[]) {
  const have = quoted(dishes.filter(({ count }) => count).map(({ name }) => name));
  const lack = quoted(dishes.filter(({ count }) => !count).map(({ name }) => name));
  return lack
    ? `This user can have ${have}, but not ${lack}.`
    : `This user can have ${have}, but no one restaurant has them all, and an order comes from one restaurant.`;
}
