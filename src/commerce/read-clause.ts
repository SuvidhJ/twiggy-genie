// Reads one clause of a search, word by word: what is wanted, what is not, and what we do not know.
import { readAllergens } from './allergens.ts';
import type { NamedDish, Understood } from './read-query.ts';
import { menuWordFor, type Vocabulary } from './spelling.ts';
import { ALLERGEN_WORDS, COMMON_MENU_WORDS, CUISINES, JOINERS, NOT_SOLD, TALK } from './words.ts';

// "not X" looks forward, "X nahi" looks back.
const NOT_BEFORE =
  /^(?:no|not|never|nothing|without|except|avoid|skip|hate|minus|dont|cant|cannot|neither|less|low|kam|bina|than|hold)$/;
const NOT_AFTER = /^(?:nahi|nahin|mat|chhod|free)$/;
const ALLERGY = /^(?:allergy|allergies|allergic|intolerant|intolerance|eggless)$/;
/** "Severe nut allergy": how bad it is, and not what it is to. */
const HOW_BAD = /^(?:severe|severely|serious|seriously|bad|strong|known|mild|slight)$/;
const SPICY = /^(?:spic(?:y|e|ed|ier|iest)|hot|hotter|hottest|fiery|teekha|teekhi|tikha|tikhi|masaledar)$/;
const MEAT = /^(?:nonveg|meat|meaty)$/;
const SWEET = /^(?:desserts?|sweets?|meetha|mithai)$/;
const INGREDIENT =
  /^(?:onions?|garlic|sugar|cream|cheese|maida|oil|salt|tomato(?:es)?|potato(?:es)?|mushrooms?|ginger|pyaz|lehsun|प्याज|लहसुन)$/;
/** "Seriously", "tastiest": they describe a dish and name none. */
const DESCRIBES = /.{3,}(?:ly|iest)$/;

const isSmallWord = (word: string) =>
  word.length < 2 ||
  TALK.has(word) ||
  JOINERS.has(word) ||
  NOT_BEFORE.test(word) ||
  NOT_AFTER.test(word) ||
  ALLERGY.test(word);

/** What the clauses of a request have given so far. */
export type Found = {
  dishes: NamedDish[];
  isChoice: boolean;
  avoid: Set<string>;
  exclude: Set<string>;
  unknown: string[];
  /** Unknown words after a "no". */
  unwanted: string[];
  cannotCheck: string[];
};

// Biryani is a cuisine of ours too, but in a request it is the dish.
const CUISINE_WORDS = CUISINES.filter(name => name !== 'Biryani').map(name => name.toLowerCase().split(' '));
const isCuisineAt = (words: string[], at: number) =>
  CUISINE_WORDS.some(cuisine => cuisine.every((word, i) => words[at + i] === word));

/** Reads one clause into `limits` and `found`. */
export function readClause(words: string[], limits: Understood, found: Found, vocabulary: Vocabulary) {
  const notAfter = words.findLastIndex(word => NOT_AFTER.test(word));
  const aboutAllergy = words.some(word => ALLERGY.test(word));
  // "No paneer north indian" is North Indian food without paneer: a "no" ends where a kind of food follows a dish.
  let isAfterNot = false;
  const afterNot = words.map((word, at) => {
    const wasAfterNot = isAfterNot;
    if (NOT_BEFORE.test(word)) isAfterNot = true;
    else if (isCuisineAt(words, at) && at > 0 && !isSmallWord(words[at - 1]!)) isAfterNot = false;
    return wasAfterNot && isAfterNot;
  });
  const isDenied = (at: number) => afterNot[at]! || at < notAfter;
  /** For allergens a "no" never ends: leaving out too much is the safe side. */
  const mayBeDenied = (at: number) => isDenied(at) || words.slice(0, at).some(word => NOT_BEFORE.test(word));
  const allergyNames = namesOfAllergies(words);
  let notIsUsed = false; // one "not" is spent on the first allergen, spice or ingredient after it

  const dishWords: { word: string; at: number }[] = [];
  words.forEach((word, at) => {
    const isAllergyName = allergyNames.has(at);
    const denied = isDenied(at) || isAllergyName;
    const allergens = allergensNamedBy(word, aboutAllergy, isAllergyName, vocabulary);
    if (aboutAllergy && HOW_BAD.test(word)) return;
    // Without an allergy, "no fish" leaves out dishes with that word, like any other dish word.
    if (allergens.length && (aboutAllergy || (mayBeDenied(at) && !allergens.includes('fish')))) {
      allergens.forEach(allergen => found.avoid.add(allergen));
      notIsUsed ||= aboutAllergy || denied;
    } else if (SPICY.test(word)) {
      if (denied && !notIsUsed) {
        limits.max_spice = 2;
        notIsUsed = true;
      } else limits.min_spice = 3;
    } else if (MEAT.test(word)) {
      if (denied && !notIsUsed) {
        limits.veg_only = true;
        notIsUsed = true;
      } else limits.nonveg_only = true;
    } else if (isAllergyName) {
      // No allergen of ours: "allergic to chicken" is a dish word to leave out, "to sesame" is something we cannot check.
      if (vocabulary.has(word)) found.exclude.add(word);
      else found.cannotCheck.push(word);
    } else if (INGREDIENT.test(word)) {
      if (denied) {
        found.cannotCheck.push(word);
        notIsUsed = true;
      } else found.unknown.push(word);
    } else dishWords.push({ word, at });
  });

  let dish = newDish(found);
  for (const { word, at } of dishWords) {
    const unwanted = isDenied(at) && !notIsUsed;
    if (JOINERS.has(word)) {
      if (unwanted) continue;
      found.isChoice ||= word === 'or' || word === 'ya' || (word === 'and' && words.includes('between'));
      dish = newDish(found);
      continue;
    }
    if (SWEET.test(word)) {
      if (unwanted) found.exclude.add('desserts');
      else limits.cuisine = 'Desserts';
      continue;
    }
    const menuWords = isSmallWord(word) ? undefined : menuWordFor(word, vocabulary);
    if (menuWords && !COMMON_MENU_WORDS.has(menuWords)) {
      if (unwanted) menuWords.split(' ').forEach(menuWord => found.exclude.add(menuWord));
      else {
        dish.words.push(...menuWords.split(' '));
        dish.name += ` ${menuWords}`;
      }
    } else if (!menuWords && !isSmallWord(word) && !DESCRIBES.test(word)) {
      // "Wickedly spicy", "killer hot": what stands before the heat only makes it stronger.
      if (SPICY.test(words[at + 1] ?? '') && !NOT_SOLD.has(word)) continue;
      // "No walnuts" is no food that was asked for: the rest of the request still counts.
      if (unwanted) {
        found.unwanted.push(word);
        continue;
      }
      found.unknown.push(word);
      if (NOT_SOLD.has(word)) {
        dish.missing.push(word);
        dish.name += ` ${word}`;
      }
    }
  }
}

function newDish(found: Found): NamedDish {
  const dish = { words: [], missing: [], name: '' };
  found.dishes.push(dish);
  return dish;
}

/** Where a clause names what somebody is allergic to: "allergic to X and Y", "X allergy", "X intolerant". */
function namesOfAllergies(words: string[]) {
  const names = new Set<number>();
  words.forEach((word, at) => {
    if (!ALLERGY.test(word) || word === 'eggless') return;
    if (words[at + 1] !== 'to') {
      const before = words.findLastIndex((other, i) => i < at && !HOW_BAD.test(other));
      if (before >= 0 && !isSmallWord(words[before]!)) names.add(before);
      return;
    }
    let last = at + 1;
    for (let i = at + 2; i < words.length; i++) {
      if (JOINERS.has(words[i]!)) continue;
      const comesNext = last === at + 1 || JOINERS.has(words[i - 1]!);
      if (!comesNext) break;
      if (isSmallWord(words[i]!)) continue;
      names.add(i);
      last = i;
    }
  });
  return names;
}

/** Next to "allergic", every name we know for an allergen counts, unless it is a dish word: "peanut allergy, paneer". */
function allergensNamedBy(word: string, aboutAllergy: boolean, isAllergyName: boolean, vocabulary: Vocabulary) {
  const named = Object.keys(ALLERGEN_WORDS).filter(allergen => ALLERGEN_WORDS[allergen]!.includes(word));
  if (named.length || !aboutAllergy || isSmallWord(word)) return named;
  return isAllergyName || !vocabulary.has(word) ? readAllergens(word).known : [];
}
