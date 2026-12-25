// What the user asked for and we cannot give or check. Models tend to pass over it in silence, so the app says it.
import { allergensIn } from '../commerce/allergens.ts';
import { readQuery } from '../commerce/read-query.ts';
import { menuVocabulary } from '../commerce/search.ts';
import { NOT_SOLD } from '../commerce/words.ts';

const isFoodWeLack = (word: string) => NOT_SOLD.has(word) || NOT_SOLD.has(word.replace(/s$/, ''));

/**
 * The foods in the user's own words that are on no menu: "burger" in "chicken burger". `searched` are the words that
 * the search could not use: the model sends it only dish words, so a word in both places is a food too.
 */
export async function foodsNotSold(text: string, searched: Iterable<string>): Promise<string[]> {
  const { unknown } = readQuery(text, await menuVocabulary());
  const inSearch = new Set(searched);
  return [...new Set(unknown.filter(word => isFoodWeLack(word) || inSearch.has(word)))].slice(0, 3);
}

const NAMED_ALLERGY = [
  /\b(?:allergic|intolerant|allergy|allergies) (?:to|with|from) (?:the )?(\p{L}+(?: seeds?)?)/iu,
  /\b(\p{L}+) (?:allergy|allergies|intolerance)\b/iu,
  /\b(\p{L}+) (?:se|ki) (?:allergy|allergic)\b/iu,
  /([\p{L}\p{M}]+) (?:से|की) एलर्जी/u,
];
const NOT_A_FOOD =
  /^(?:a|an|the|my|this|that|any|no|not|some|such|have|has|with|food|serious|severe|bad|mild|other|anything|nothing|it|them|these|which|many|and|or|se|ki|kisi|koi|mujhe|किसी|कोई|मुझे|खाने)$/i;
const NOT_ALLERGIC = /\b(?:not|no|never|nahi|nahin)\b[^.!?,]*\b(?:allerg|intoleran)|n['’]t\b[^.!?,]*\ballerg|नहीं/i;

/** The food in "I am allergic to sesame", when our menus have no label for it. */
export function allergyWithoutLabel(text: string): string | null {
  if (NOT_ALLERGIC.test(text)) return null;
  for (const pattern of NAMED_ALLERGY) {
    const food = pattern.exec(text)?.[1]?.toLowerCase();
    if (food && !NOT_A_FOOD.test(food) && !allergensIn(food.split(' ')[0]!).length) return food;
  }
  return null;
}

const DENIES = /\b(?:no|not|none|nothing|cannot|unable|unavailable|without)\b|n['’]t\b|नहीं/i;
/** One sentence of the reply names it and says no. "No peanut listed" does not tell anyone that there is no cake. */
export const saysNoTo = (reply: string, word: string) =>
  reply.split(/[.!?।\n]+/).some(sentence => DENIES.test(sentence) && sentence.toLowerCase().includes(word));
