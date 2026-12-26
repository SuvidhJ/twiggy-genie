// Says in plain words what a search found, what it hid, and what the assistant should do about it.
import type { Counts, FoundDish, Sort } from './dish-search.ts';
import type { Reading } from './read-query.ts';
import type { ClosestMiss } from './search.ts';
import type { Shopper } from './shopper.ts';

type Outcome = {
  shopper: Shopper;
  text: string;
  reading: Reading;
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
  avoid: string[];
  sort: Sort | null;
  nothingWeSell: boolean;
  understoodSomething: boolean;
  cityInText?: string;
};

export function summarise(o: Outcome): string {
  const { shopper, counts, reading } = o;
  const asked = o.text ? `"${o.text.slice(0, 60)}"` : 'these filters';
  const newAllergens = (reading.understood.avoid ?? []).filter(allergen => !shopper.avoid.includes(allergen));
  const hasMatches = counts.matches > 0 || o.matching.length > 0;

  const sentences: [when: unknown, say: string | undefined][] = [
    [
      o.cityInText && o.cityInText !== shopper.city,
      `Only ${shopper.city} was searched, the user's city. ${o.cityInText} cannot be delivered to this address.`,
    ],
    [true, headline(o, asked)],
    [o.sort && o.matching.length, `They are sorted with the ${o.sort} first.`],
    [
      counts.allergen,
      `${counts.allergen} are hidden because they contain an allergen this user avoids (${o.avoid.join(', ')}).`,
    ],
    [counts.diet, `${counts.diet} are hidden because they do not fit a ${o.diet} diet.`],
    [
      counts.closed && !hasMatches,
      `${counts.closed} would fit, but only at restaurants that are closed now. Tell the user.`,
    ],
    [
      !o.nothingWeSell && reading.unknown.length,
      `Not understood, so not used: ${reading.unknown.join(' ').slice(0, 60)}. If that is part of the dish they asked for, first tell them that it is on no menu.`,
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
      reading.understood.cannot_check,
      `Menus do not list ingredients, so "no ${reading.understood.cannot_check?.join(', ').slice(0, 60)}" could not be checked. Tell the user.`,
    ],
    [
      !o.nothingWeSell && !hasMatches && o.similar.length,
      'Dishes under similar are different dishes. Offer them only as alternatives.',
    ],
    [o.together.length, togetherLine(o.together)],
    [o.instead.length, 'Dishes under instead are other food that fits this user. Offer only these.'],
    [!hasMatches && !o.together.length, 'First tell the user that what they asked for is not available.'],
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

function headline(o: Outcome, asked: string) {
  const at = o.place ? ` at ${o.place.name}` : '';
  if (o.nothingWeSell) {
    const instead = o.similar.length
      ? ' Dishes under similar only fit the rest of the request. Say so before offering them.'
      : '';
    return `Nothing on any menu matches "${o.reading.unknown.join(' ').slice(0, 40)}".${instead}`;
  }
  if (o.text.trim() && !o.reading.terms.length && !o.understoodSomething) {
    return `${asked} names no dish, cuisine or limit, so these are simply the top-rated of ${o.counts.matches} dishes. Ask the user what they would like.`;
  }
  if (o.counts.matches) return `${o.counts.matches} dishes match ${asked}${at}.`;
  if (o.matching.length)
    return `Nothing for ${asked} is within the user's budget of ₹${o.shopper.budget}. The cheapest are listed, marked over_budget.`;
  return `No dish${at} matches ${asked} for this user.`;
}
