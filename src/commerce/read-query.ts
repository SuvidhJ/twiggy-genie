// Reads loose search text, such as "nothing spicy under 300, no peanuts", into dish words and filters.
// It is a safety net: assistants should use the filter fields. What it finds can only narrow a search.
import { readAllergens } from './allergens.ts';
import { type Found, readClause } from './read-clause.ts';
import { takeNumbers } from './read-numbers.ts';
import { joinAndSplit, type Vocabulary } from './spelling.ts';
import { CITY_NAMES, FROM_HINDI } from './words.ts';

export type Limits = {
  max_price?: number;
  max_eta_minutes?: number;
  min_rating?: number;
  min_spice?: number;
  max_spice?: number;
  veg_only?: boolean;
  cuisine?: string;
};
export type Understood = Limits & {
  jain?: boolean;
  /** Only dishes with meat, fish or seafood. Egg has its own label, so it is not one of them. */
  nonveg_only?: boolean;
  city?: string;
  /** Allergens to leave out of this search. */
  avoid?: string[];
  /** Menu words the user does not want. */
  exclude?: string[];
  /** Ingredients the user does not want, which our menus do not list. */
  cannot_check?: string[];
};
export type Reading = { terms: string[]; understood: Understood; unknown: string[] };

/** One dish in the user's words: "chicken momos" has the menu word chicken, and names something no menu has. */
export type NamedDish = { words: string[]; missing: string[]; name: string };
/** With `isChoice` ("dosa or idli") any one of the dishes will do. */
export type Request = Reading & { unwanted: string[]; dishes: NamedDish[]; isChoice: boolean };

/** Genie reads messages with this. Search needs to know which words belong together too: see readRequest. */
export function readQuery(text: string, vocabulary: Vocabulary): Reading {
  const { terms, understood, unknown } = readRequest(text, vocabulary);
  return { terms, understood, unknown };
}

export function readRequest(text: string, vocabulary: Vocabulary): Request {
  const limits: Understood = {};
  const withoutNumbers = takeNumbers(normalise(text), limits).replace(/[&+]/g, ' and ').replace(/\//g, ' or ');
  const rest = takeWholeOrderWords(joinAllergies(withoutNumbers), limits);

  const found: Found = {
    dishes: [],
    isChoice: false,
    avoid: new Set(),
    exclude: new Set(),
    unknown: [],
    unwanted: [],
    cannotCheck: [],
  };
  for (const clause of clausesOf(joinAndSplit(rest, vocabulary))) readClause(clause, limits, found, vocabulary);

  if ((limits.min_spice ?? 0) > (limits.max_spice ?? 5)) delete limits.min_spice;
  const dishes = found.dishes
    .map(dish => ({ ...dish, words: dish.words.filter(word => !found.exclude.has(word)) }))
    .filter(dish => dish.words.length || dish.missing.length);
  return {
    terms: [...new Set(dishes.flatMap(dish => dish.words))],
    understood: {
      ...limits,
      ...(found.avoid.size && { avoid: [...found.avoid] }),
      ...(found.cannotCheck.length && { cannot_check: found.cannotCheck }),
      ...(found.exclude.size && { exclude: [...found.exclude] }),
    },
    unknown: found.unknown,
    unwanted: found.unwanted,
    dishes,
    isChoice: found.isChoice && dishes.length > 1,
  };
}

/** Lower case, Hindi digits and words turned into English ones, "1,500" and "1.5k" into "1500". */
const normalise = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x966))
    .replace(/[\p{L}\p{M}]+/gu, word => FROM_HINDI.get(word) ?? word)
    .replace(/['’]/g, '')
    .replace(/(\d),(\d{3})\b/g, '$1$2')
    .replace(/\b(\d(?:\.\d)?)k\b/g, (_, thousands) => String(Number(thousands) * 1000))
    .replace(/(\d) ?\/-/g, '$1')
    .replace(/\bw\/o\b/g, 'without')
    .replace(/\bw\/(?= ?[a-z])/g, 'with ');

/** "Allergic to peanuts, dairy and soy" is one list: its commas must not start a new clause. "Tree nuts" is one word. */
const joinAllergies = (text: string) =>
  text
    .replace(/\btree[ -](?=nuts?\b)/g, 'tree')
    .replace(/\bshell[ -](?=fish\b)/g, 'shell')
    .replace(/\b(?:allerg(?:ic|y|ies)|intolerant|intolerance) to [^.;!?]*/g, list =>
      list.replace(/,\s*(?=(\p{L}+)\s*(?:[,.;!?]|\band\b|\bor\b|$))/gu, (comma, name) =>
        readAllergens(name).known.length ? ' and ' : comma,
      ),
    );

const HEAT = '(?:spicy|spice|spiced|hot|heat|teekha|teekhi)';
const SOME_HEAT = new RegExp(
  `(?<!\\b(?:no|not|even|without|nothing) )\\b(?:(?:medium|moderate|moderately|slightly|(?:a )?(?:little|bit)(?: bit)?) (?:level )?${HEAT}|spice level medium)\\b`,
  'g',
);

/** Words that describe the whole order: vegetarian, Jain, mild, a city. */
function takeWholeOrderWords(text: string, limits: Understood) {
  const cities = new RegExp(`\\b(${Object.keys(CITY_NAMES).join('|')})\\b`, 'g');
  return (
    text
      .replace(/\bnon[ -]?vegan\b|\bnot (?:a )?vegan\b/g, ' ')
      .replace(/\bvegan\b/g, ' veg , no dairy , no egg , ')
      // "nonveg" stays in the text as one word, so that "no non-veg" is read like any other "no"
      .replace(/\bnon[ _-]*(?:veg(?:etarians?|gies?)?)\b|\b(?:no|without) (?:any )?veg(?:etarian)?\b/g, ' nonveg ')
      .replace(/\bmeat[ -]?(?:less|free)\b/g, ' veg ')
      // said about the person, or both kinds are fine: no filter
      .replace(/\b(?:i am|im|we are|i eat|i also eat) (?:a |an |also )? *nonveg\b/g, ' ')
      .replace(
        /\bveg(?:etarian)? +(?:or|and|ya|aur|both)? *nonveg\b|\bnonveg +(?:or|and|ya|aur) +veg(?:etarian)?\b|\bnonveg +(?:is |also |bhi )*(?:fine|ok|okay|chalega)\b/g,
        ' ',
      )
      .replace(/\bnot (?:a )?veg(?:etarian)?\b/g, ' ')
      .replace(/\b(?:vegetarian|veggie|veg|shakahari)\b/g, () => {
        limits.veg_only = true;
        return ' ';
      })
      .replace(/\bjain\b/g, () => {
        limits.jain = true;
        return ' ';
      })
      .replace(SOME_HEAT, () => {
        limits.min_spice = 2;
        limits.max_spice = 3;
        return ' ';
      })
      .replace(/\b(?:mild|light|halka)\b(?! (?:[a-z]+ ){0,2}(?:allerg|intoleran))/g, () => {
        limits.max_spice = 2;
        return ' ';
      })
      .replace(cities, city => {
        limits.city = CITY_NAMES[city];
        return ' ';
      })
      // phrases whose "not" means something else
      .replace(/\b(?:anything|everything) but\b/g, 'except')
      .replace(/ ke bina\b/g, ' nahi ,')
      .replace(/\bna zyada\b/g, 'kam')
      .replace(
        /\b(?:why not|not sure|cannot decide|cant decide|dont mind|do not mind|no (?:problem|issues?) with|not? more than)\b/g,
        ' ',
      )
  );
}

/** A "not" applies only to its own clause. */
const clausesOf = (text: string) =>
  text
    .split(/[,;!?]|\.(?!\d)|\b(?:but|lekin|then|just|only|get|sirf|toh)\b/)
    .map(clause => clause.match(/[\p{L}\p{M}]+/gu) ?? []);
