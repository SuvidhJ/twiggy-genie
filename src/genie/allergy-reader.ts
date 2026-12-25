// Finds allergens in the user's own words before the model sees them, so that safety never depends on the model
// noticing.
// "avoid": said as an allergy. "ask": only named ("no egg please"), so we ask before such a dish goes in the cart.
import { allergensIn } from '../commerce/allergens.ts';
import { readQuery } from '../commerce/read-query.ts';
import { menuVocabulary } from '../commerce/search.ts';
import { NOT_SOLD } from '../commerce/words.ts';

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
    'hospital(?! road)|kills? me|deadly|dangerous|sensitive|off limits|must not (?:eat|have)|can(?:not| not|t) (?:eat|have)',
    'medical|health reasons|upsets? my|doctor (?:said|says|told)|coeliac|celiac|bimar|beemar|tabiyat|suit nahi|nahi pach',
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
const NOT = anyOf(START, 'no|not|dont|cant|never|without|avoid|nahi|nahin|bina|free|off|hate|skip|नहीं|बिना', END);
/** The word just before the food shows that they want it. */
const WANTS = anyOf(
  '',
  'want|get|get me|order|add|give|give me|show|show me|extra|craving|love|like|need|some|more|another|bring|have|swap|replace|change',
  '$',
);
/** The word just after it, in Hindi order: "egg chahiye". */
const WANTS_AFTER = new Set(['chahiye', 'dikhao', 'do', 'dena', 'lao', 'mangwa', 'चाहिए', 'दिखाओ', 'दो']);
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
  const text = plain(message);
  const avoid = medicalMentions(text);
  const ask = await plainMentions(text);
  avoid.forEach(allergen => ask.delete(allergen));
  return {
    avoid: [...avoid].toSorted(),
    ask: [...ask].toSorted(),
    unknown: !avoid.size && !ask.size && MEDICAL.test(text),
  };
}

/**
 * "Prawns make me ill": the allergen and the sign share a sentence. "Paneer dosa. I have an allergy": look
 * everywhere.
 */
function medicalMentions(text: string) {
  const sentences = text.split(/[.!?;\n।]+|\bbut\b|\blekin\b|लेकिन/).filter(sentence => MEDICAL.test(sentence));
  const near = new Set(sentences.flatMap(sentence => [...allergensNamedIn(sentence)]));
  return near.size || !sentences.length ? near : allergensNamedIn(text);
}

async function plainMentions(text: string) {
  const vocabulary = await menuVocabulary();
  const isDishWord = (word: string) =>
    !allergensIn(word).length &&
    !['and', 'do', 'aur'].includes(word) &&
    (NOT_SOLD.has(word) || isOnMenu(word, vocabulary));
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
        if (neighbours.some(isDishWord)) return; // part of a dish name: "egg biryani"
        const before = words.slice(0, at).filter(other => !SMALL.has(other));
        const after = words.slice(at + 1);
        const alone = !before.length && ((!after.length && wholeLength === words.length) || after.join() === 'please');
        if (/\b(?:that|which) has$/.test(before.join(' '))) return; // "a main dish that has paneer in it"
        if (alone || WANTS.test(before.at(-1) ?? '') || WANTS_AFTER.has(after[0] ?? '')) return; // a plain request
      }
      allergens.forEach(allergen => ask.add(allergen));
    });
  }
  return ask;
}

/** The search reader knows plurals, Hindi and misspellings, which a plain word list would miss. */
const isOnMenu = (word: string, vocabulary: Awaited<ReturnType<typeof menuVocabulary>>) =>
  word === 'चिक्की' || readQuery(word, vocabulary).terms.length > 0;
