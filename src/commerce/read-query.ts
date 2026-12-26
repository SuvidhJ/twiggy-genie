// Reads loose search text, such as "nothing spicy under 300, no peanuts", into dish words and filters.
// It is a safety net: assistants should use the filter fields. What it finds can only narrow a search.
import type { Sort } from './dish-search.ts';
import { menuWordFor, joinAndSplit, type Vocabulary } from './spelling.ts';
import { ALLERGEN_WORDS, CITY_NAMES, COMMON_MENU_WORDS, FROM_HINDI, TALK } from './words.ts';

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
  city?: string;
  /** Allergens to leave out of this search. */
  avoid?: string[];
  /** Menu words the user does not want. */
  exclude?: string[];
  /** Ingredients the user does not want, which our menus do not list. */
  cannot_check?: string[];
};
export type Reading = { terms: string[]; understood: Understood; unknown: string[] };

// "not X" looks forward, "X nahi" looks back.
const NOT_BEFORE =
  /^(?:no|not|never|nothing|without|except|avoid|skip|hate|minus|dont|cant|cannot|neither|less|low|kam|bina|than|hold)$/;
const NOT_AFTER = /^(?:nahi|nahin|mat|chhod|free)$/;
const ALLERGY = /^(?:allergy|allergies|allergic|intolerant|eggless)$/;
const SPICY = /^(?:spicy|spice|hot|teekha|teekhi|tikha|tikhi|masaledar)$/;
const SWEET = /^(?:desserts?|sweets?|meetha|mithai)$/;
const INGREDIENT =
  /^(?:onions?|garlic|sugar|cream|cheese|maida|oil|salt|tomato(?:es)?|potato(?:es)?|mushrooms?|ginger|pyaz|lehsun|प्याज|लहसुन)$/;

const isSmallWord = (word: string) =>
  TALK.has(word) || NOT_BEFORE.test(word) || NOT_AFTER.test(word) || ALLERGY.test(word);

export function readQuery(text: string, vocabulary: Vocabulary): Reading {
  const limits: Understood = {};
  const withoutNumbers = takeNumbers(normalise(text), limits);
  const rest = takeWholeOrderWords(withoutNumbers, limits);

  const found = {
    terms: new Set<string>(),
    avoid: new Set<string>(),
    exclude: new Set<string>(),
    unknown: [] as string[],
    cannotCheck: [] as string[],
  };
  for (const clause of clausesOf(joinAndSplit(rest, vocabulary))) readClause(clause, limits, found, vocabulary);

  if (limits.max_spice) delete limits.min_spice;
  return {
    terms: [...found.terms].filter(word => !found.exclude.has(word)),
    understood: {
      ...limits,
      ...(found.avoid.size && { avoid: [...found.avoid] }),
      ...(found.cannotCheck.length && { cannot_check: found.cannotCheck }),
      ...(found.exclude.size && { exclude: [...found.exclude] }),
    },
    unknown: found.unknown,
  };
}

/** "The cheapest dosa", "sabse sasta", "jaldi", "whichever gets here first". Models also send "price" or "eta". */
export function sortIn(text: string): Sort | null {
  if (/\b(?:cheap\w*|lowest price|least expensive|sast[aei])\b|^(?:by )?price|सस्त/i.test(text)) return 'cheapest';
  if (
    /\b(?:fast\w*|quick\w*|soonest|earliest|jaldi|asap|as soon as possible|in a hurry)\b|^(?:by )?eta\b|\b(?:here|arrives?|comes?|reaches|delivered) first\b|जल्दी/i.test(
      text,
    )
  )
    return 'fastest';
  return null;
}

/** Lower case, Hindi digits and words turned into English ones, "1,500" into "1500". */
const normalise = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x966))
    .replace(/[\p{L}\p{M}]+/gu, word => FROM_HINDI.get(word) ?? word)
    .replace(/['’]/g, '')
    .replace(/(\d),(\d{3})\b/g, '$1$2')
    .replace(/w\/o/g, 'without');

/** Minutes, stars and rupees. Each phrase is removed once read. */
function takeNumbers(text: string, limits: Understood) {
  const take = (pattern: RegExp, use: (match: string[]) => void) => {
    text = text.replace(pattern, (...match) => {
      use(match);
      return ' ';
    });
  };
  take(/half an hour|aadhe ghante/g, () => {
    limits.max_eta_minutes = 30;
  });
  take(/(?:within |in |under )?\b(an|one|\d) hours?\b/g, ([, hours]) => {
    limits.max_eta_minutes = 60 * (Number(hours) || 1);
  });
  take(/(?:(?:not? )?more than |less than |in |within |under )?(\d{1,3}) ?(?:minutes?|mins?)\b/g, ([, minutes]) => {
    limits.max_eta_minutes = Number(minutes);
  });
  take(/([1-5](?:\.\d)?) ?\+? ?(?:stars?|rating)\b|rating (?:above|over|of) ([1-5](?:\.\d)?)/g, ([, before, after]) => {
    limits.min_rating = Number(before ?? after);
  });
  take(
    /between (?:₹|rs\.?)? ?\d{2,5} ?(?:and|to|-) ?(?:₹|rs\.?)? ?(\d{2,5})(?: ?(?:rs|rupees|bucks)\b)?/g,
    ([, highest]) => {
      limits.max_price = Number(highest);
    },
  );
  take(/(?:₹|\brs\.?) ?\d{2,5} ?(?:to|-|–) ?(?:₹|rs\.?)? ?(\d{2,5})(?: ?(?:rs|rupees|bucks)\b)?/g, ([, highest]) => {
    limits.max_price = Number(highest);
  });
  take(
    /(?:(?:not?|no|nothing) (?:more than|above|over|beyond|exceeding)|(?:dont|do not) (?:go|spend) (?:more than|above|over|beyond)|at most|cheaper than|less than|under|below|up ?to|within|max(?:imum)?(?: budget)?|budget|around|about) ?(?:₹|rs\.?|inr)? ?(\d{2,5})(?: ?(?:rs|rupees|bucks)\b)?/g,
    ([, rupees]) => {
      limits.max_price = Number(rupees);
    },
  );
  // A lowest price is no filter here. The word stays, so that the search says it was not used.
  text = text.replace(
    /\b(?:at ?least|minimum|above|over|more than) ?(?:₹|rs\.?|inr)? ?\d{2,5}(?: ?(?:rs|rupees|bucks)\b)?/g,
    ' above ',
  );
  take(/(\d{2,5}) ?(?:rs|rupees|rupaye)? ?(?:ke andar|se kam|se zyada nahi|tak)\b/g, ([, rupees]) => {
    limits.max_price = Number(rupees);
  });
  take(/(?:₹|\brs\.?) ?(\d{2,5})|(\d{2,5}) ?(?:rs|rupees|rupaye|bucks)\b/g, ([, before, after]) => {
    limits.max_price ??= Number(before ?? after);
  });
  return text;
}

/** Words that describe the whole order: vegetarian, Jain, mild, a city. */
function takeWholeOrderWords(text: string, limits: Understood) {
  const cities = new RegExp(`\\b(${Object.keys(CITY_NAMES).join('|')})\\b`, 'g');
  return (
    text
      .replace(/\bnon[ -]?vegan\b|\bnot (?:a )?vegan\b/g, ' ')
      .replace(/\bvegan\b/g, ' veg , no dairy , no egg , ')
      .replace(/\bnon[ -]?veg(?:etarian)?\b|\bnot (?:a )?veg(?:etarian)?\b/g, ' ')
      .replace(/\b(?:vegetarian|veggie|veg|shakahari)\b/g, () => {
        limits.veg_only = true;
        return ' ';
      })
      .replace(/\bjain\b/g, () => {
        limits.jain = true;
        return ' ';
      })
      .replace(/\b(?:mild|light|halka)\b/g, () => {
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

type Found = { terms: Set<string>; avoid: Set<string>; exclude: Set<string>; unknown: string[]; cannotCheck: string[] };

function readClause(words: string[], limits: Understood, found: Found, vocabulary: Vocabulary) {
  const notBefore = words.findIndex(word => NOT_BEFORE.test(word));
  const notAfter = words.findLastIndex(word => NOT_AFTER.test(word));
  const aboutAllergy = words.some(word => ALLERGY.test(word));
  const isDenied = (at: number) => (notBefore >= 0 && at > notBefore) || at < notAfter;
  let notIsUsed = false; // one "not" is spent on the first allergen, spice or ingredient after it

  const dishWords: { word: string; denied: boolean }[] = [];
  words.forEach((word, at) => {
    const denied = isDenied(at);
    const allergens = Object.keys(ALLERGEN_WORDS).filter(allergen => ALLERGEN_WORDS[allergen]!.includes(word));
    // Without an allergy, "no fish" leaves out dishes with that word, like any other dish word.
    if (allergens.length && (aboutAllergy || (denied && !allergens.includes('fish')))) {
      allergens.forEach(allergen => found.avoid.add(allergen));
      notIsUsed = true;
    } else if (SPICY.test(word)) {
      if (denied && !notIsUsed) {
        limits.max_spice = 2;
        notIsUsed = true;
      } else limits.min_spice = 3;
    } else if (INGREDIENT.test(word)) {
      if (denied) {
        found.cannotCheck.push(word);
        notIsUsed = true;
      } else found.unknown.push(word);
    } else dishWords.push({ word, denied });
  });

  for (const { word, denied } of dishWords) {
    const unwanted = denied && !notIsUsed;
    if (SWEET.test(word)) {
      if (unwanted) found.exclude.add('desserts');
      else limits.cuisine = 'Desserts';
      continue;
    }
    const menuWords = isSmallWord(word) ? undefined : menuWordFor(word, vocabulary);
    if (menuWords && !COMMON_MENU_WORDS.has(menuWords)) {
      for (const menuWord of menuWords.split(' ')) (unwanted ? found.exclude : found.terms).add(menuWord);
    } else if (!menuWords && !isSmallWord(word)) found.unknown.push(word);
  }
}
