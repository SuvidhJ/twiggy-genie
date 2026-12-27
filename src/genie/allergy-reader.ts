// Finds allergens in the user's own words before the model sees them, so that safety never depends on the model
// noticing.
// "avoid": said as an allergy. "ask": only named ("no egg please"), so we ask before such a dish goes in the cart.
import { allergensIn, allergensMeantBy } from '../commerce/allergens.ts';
import { readQuery } from '../commerce/read-query.ts';
import { menuVocabulary } from '../commerce/search.ts';
import { NOT_SOLD } from '../commerce/words.ts';
import { foodsNamedAsAllergy } from './gaps.ts';

export type Mentions = {
  avoid: string[];
  ask: string[];
  /** They spoke of an allergy or an illness, but named nothing we know, such as "allergic to sesame". */
  unknown: boolean;
};

/** \b knows only English letters. These mark the edges of a word in any script. */
const START = '(?<![\\p{L}\\p{M}\\p{N}])';
const END = '(?![\\p{L}\\p{M}\\p{N}])';
const anyOf = (start: string, words: string, end: string) =>
  new RegExp(`${start}(?:${words.replace(/\s*\n\s*/g, '')})${end}`, 'u');

/** Words that make it medical. */
const MEDICAL = new RegExp(
  [
    // the beginning of a word is enough
    'allerg|alerg|intoleran|anaphyla|एलर्जी|ऐलर्जी|अलर्जी|reaction|react |reacts|swell|throat|epi ?pen',
    'hospital(?! road)|kills? me|deadly|dangerous(?!ly)|sensitive|off limits|must not (?:eat|have)|can(?:not| not|t) (?:eat|have)',
    'medical|health reasons|upsets? my|doctor (?:said|says|told)(?!(?: me)? to (?:eat|have))|coeliac|celiac|bimar|beemar|tabiyat|suit nahi|nahi pach',
    'तबीयत|बीमार|नहीं पचता|सूट नहीं',
    // these must start or be a word: "hill" is not "ill", and "kitchen" is not "itch"
    `${START}(?:hives|itch)`,
    `${START}sick${END}(?! of)`,
    `${START}ill${END}`,
    `${START}rash`,
  ].join('|'),
  'u',
);
/** Tired of the food, not ill from it. */
const BORED = anyOf(START, 'done with|bored of|tired of|sick of|enough of|fed up with', END);
const NOT = anyOf(
  START,
  'no|not|dont|cant|never|without|avoid|nahi|nahin|bina|se door|se dur|mat|free|off|hate|skip|नहीं|बिना|से दूर|मत',
  END,
);
/** The word just before the food shows that they want it. */
const WANTS = anyOf(
  '',
  'want|get|get me|order|add|give|give me|show|show me|extra|craving|love|like|need|some|more|another|bring|have|swap|replace|change|best|good|nice|tasty|cheap|cheapest|prefer|make it|kuch',
  '$',
);
/** "Something with egg", and nothing after it: "anything with soy ruins my night" is no request. */
const SOMETHING_WITH = /\b(?:something|dish|food|meal|snack|one) with$/;
const AFTER_WITH = /^(?:in|for|and|or|please|around|upto|under|below|within|pls)$/;
/** The word just after it, in Hindi order: "egg chahiye". */
const WANTS_AFTER = new Set([
  'chahiye',
  'dikhao',
  'do',
  'dena',
  'lao',
  'mangwa',
  'wala',
  'wali',
  'wale',
  'dish',
  'चाहिए',
  'दिखाओ',
  'दो',
]);
const SMALL = new Set(['a', 'an', 'the', 'any', 'me', 'ek', 'do', 'two', 'of']);

const wordsOf = (text: string) => text.match(/[\p{L}\p{M}\p{N}_]+/gu) ?? [];
const allergensNamedIn = (text: string) =>
  new Set(wordsOf(text.replace(/\btree nuts?\b/g, ' cashew ')).flatMap(allergensIn));

const plain = (message: string) => message.toLowerCase().normalize('NFC').replace(/['’]/g, '');

/** "Egg fried rice please" names egg as food. A model may take that for an allergy. */
export async function onlyWantsToEat(message: string, allergens: string[]) {
  const named = allergensNamedIn(plain(message));
  const { avoid, ask } = await readAllergies(message);
  return (
    allergens.length > 0 && allergens.every(name => named.has(name) && !avoid.includes(name) && !ask.includes(name))
  );
}

export async function readAllergies(message: string): Promise<Mentions> {
  const text = withoutDenials(plain(message));
  const avoid = await medicalMentions(text);
  const ask = await plainMentions(text);
  avoid.forEach(allergen => ask.delete(allergen));
  return {
    avoid: [...avoid].toSorted(),
    ask: [...ask].toSorted(),
    unknown: !avoid.size && !ask.size && MEDICAL.test(text),
  };
}

const HOW = '(?:(?:been|really|actually|even|at all|that|a|an|any|known|food|such|severely|severe) )*';
/** "I'm not allergic to peanuts", "no allergies", "peanut se allergy nahi hai": taken out, up to where it ends. */
const DENIALS = new RegExp(
  [
    '\\b(?:dont|do not) have (?:a|an|any) [a-z]+ allerg(?:y|ies)\\b|\\bnot (?:lactose|gluten) intolerant\\b',
    `\\b(?:not|never|isnt|arent|(?:dont|do not|doesnt|does not) have|no) ${HOW}(?:allergic|allerg(?:y|ies)|intoleran(?:t|ce|ces))\\b` +
      '(?: to [^,.;!?\\n]*?)?(?=\\s*(?:$|[,.;!?\\n]|(?:but|and|so|though|get|give|want|order|show|add)\\b))',
    '(?:[\\p{L}\\p{M}]+ (?:se|ki) )?(?:koi )?\\ballerg(?:y|ic) (?:bhi )?(?:nahi|nahin|nhi)(?= (?:hai|hain|he|hoon|hun|hu)\\b|\\s*(?:$|[,.;!?]))',
    '(?:[\\p{L}\\p{M}]+ (?:से|की) )?(?:कोई )?(?:एलर्जी|ऐलर्जी|अलर्जी) (?:भी )?(?:नहीं|नही)',
  ].join('|'),
  'gu',
);
/** "Not allergic to anything except peanuts", "not to milk, only to peanuts": the last part is an allergy. */
const EXCEPT =
  /(?<=allerg[^.!?\n]*?),? (?:(?:except|apart from|other than|besides|bar)(?: for| to)?|(?:only|just|rather) to) /g;
const withoutDenials = (text: string) =>
  text
    .replace(EXCEPT, ' but allergic to ')
    .replace(/\bnot (?:only|just) (?=allerg)/g, '')
    .replace(/\bbut also\b/g, 'and')
    .replace(/\bbut (?=to\b)/g, 'but allergic ')
    .replace(DENIALS, ' . ');

/** Where a request starts. What follows is food they want: "I'm allergic to peanuts, get me an egg biryani". */
const REQUEST =
  /\b(?=(?:can i (?:get|have)|could i (?:get|have)|get|give|want|wanna|order|show|bring|add|find|suggest|looking for|something|anything|maybe|instead|chahiye|mangwa|mangwao|dikhao)\b)/;
/** "Allergic to X", "can't eat X": the food comes after. */
const FOOD_AFTER =
  /\b(?:(?:allergic|allergy|allergies|intolerant|intolerance|sensitive|sensitivity|reaction|reactions|react|reacts) (?:to|with|from)|(?:must not|can(?:not| not|t)) (?:eat|have))\s+/;
/** "X allergy", "X and Y se allergy": the food comes before. */
const FOOD_BEFORE =
  /((?:[\p{L}\p{M}]+(?:\s*(?:,|&|\band\b|\bor\b|\baur\b|और)\s*))*(?:tree )?[\p{L}\p{M}]+) (?:(?:se|ki|ka|से|की) )?(?:(?:mujhe|hame|bahut|severe) )?(?:allerg(?:y|ies|ic)\b|intoleran|एलर्जी|ऐलर्जी|अलर्जी)/u;
const ONLY_AN_ALLERGY = /allerg|alerg|intoleran|anaphyla|एलर्जी|ऐलर्जी|अलर्जी/;

/**
 * What they must avoid. The food that belongs to the medical word is looked for first, then its part of the sentence:
 * "prawns make me ill". Only "Paneer dosa. I have an allergy", which names no food for it, looks everywhere.
 */
async function medicalMentions(text: string) {
  const found = new Set<string>();
  let isOpen = false;
  for (const sentence of text.split(/[.!?;\n।]+|\bbut\b|\blekin\b|लेकिन/)) {
    for (const part of sentence.split(REQUEST)) {
      if (!MEDICAL.test(part)) continue;
      const after = FOOD_AFTER.exec(part);
      const listed = after && (await listAt(part.slice(after.index + after[0].length)));
      const before = FOOD_BEFORE.exec(part)?.[1];
      const named = [...(listed ?? []), ...(before ? allergensNamedIn(before) : [])];
      const near = named.length || after ? named : [...allergensNamedIn(part)];
      near.forEach(allergen => found.add(allergen));
      isOpen ||= !near.length && !after && ONLY_AN_ALLERGY.test(part);
    }
  }
  // "Moongphali", "penuts", "butter": other spellings and names, read as on the profile page.
  const others = foodsNamedAsAllergy(text);
  others.flatMap(food => allergensMeantBy(food) ?? []).forEach(allergen => found.add(allergen));
  return found.size || others.length || !isOpen ? found : allergensNamedIn(text);
}

/** "peanuts, milk and paneer dosa please": a list ends where a dish or a request begins. Its first food always counts. */
async function listAt(text: string) {
  const vocabulary = await menuVocabulary();
  const found = new Set<string>();
  const items = text.split(/,|&|\/|\b(?:and|or|aur|plus)\b/).filter(item => item.trim());
  for (const [at, item] of items.entries()) {
    const words = wordsOf(item);
    const isDish = words.some(word => isDishWord(word, vocabulary));
    if (at > 0 && (isDish || /\bplease\b/.test(item))) break;
    allergensNamedIn(item).forEach(allergen => found.add(allergen));
  }
  return found;
}

const isDishWord = (word: string, vocabulary: Awaited<ReturnType<typeof menuVocabulary>>) =>
  !allergensIn(word).length &&
  !['and', 'do', 'aur'].includes(word) &&
  (NOT_SOLD.has(word) || isOnMenu(word, vocabulary));

async function plainMentions(text: string) {
  const vocabulary = await menuVocabulary();
  const wholeLength = wordsOf(text).length;
  const ask = new Set<string>();

  for (const part of text.split(/[.!?;,\n।]+|\bbut\b|\blekin\b/)) {
    const words = wordsOf(part);
    if (BORED.test(part)) continue;
    const refused = NOT.test(part);
    words.forEach((word, at) => {
      const allergens = allergensIn(word);
      if (!allergens.length) return;
      if (!refused) {
        if (word === 'seafood') return; // also a cuisine
        const neighbours = [...words.slice(Math.max(0, at - 2), at), ...words.slice(at + 1, at + 3)];
        if (neighbours.some(neighbour => isDishWord(neighbour, vocabulary))) return; // part of a dish name: "egg biryani"
        const before = words.slice(0, at).filter(other => !SMALL.has(other));
        const after = words.slice(at + 1);
        const alone = !before.length && ((!after.length && wholeLength === words.length) || after.join() === 'please');
        if (/\b(?:that|which) has$/.test(before.join(' '))) return; // "a main dish that has paneer in it"
        const isWith = SOMETHING_WITH.test(before.join(' ')) && (!after.length || AFTER_WITH.test(after[0]!));
        if (isWith) return;
        if (
          alone ||
          WANTS.test(before.slice(-2).join(' ')) ||
          (WANTS_AFTER.has(after[0] ?? '') && !after.includes('se'))
        )
          return; // a plain request
      }
      allergens.forEach(allergen => ask.add(allergen));
    });
  }
  return ask;
}

/** The search reader knows plurals, Hindi and misspellings, which a plain word list would miss. */
const isOnMenu = (word: string, vocabulary: Awaited<ReturnType<typeof menuVocabulary>>) =>
  word === 'चिक्की' || readQuery(word, vocabulary).terms.length > 0;
