// What the user asked for and we cannot give or check. Models tend to pass over it in silence, so the app says it.
import { allergensIn, allergensMeantBy } from '../commerce/allergens.ts';
import { readQuery } from '../commerce/read-query.ts';
import { menuVocabulary } from '../commerce/search.ts';
import { NOT_SOLD } from '../commerce/words.ts';
import { db } from '../db.ts';
import type { CallTool } from './types.ts';

const isFoodWeLack = (word: string) => NOT_SOLD.has(word) || NOT_SOLD.has(word.replace(/s$/, ''));

/**
 * The foods in the user's own words that are on no menu: "burger" in "chicken burger". `searched` are the words that
 * the search could not use: the model sends it only dish words, so a word in both places is a food too.
 */
export async function foodsNotSold(text: string, searched: Iterable<string>): Promise<string[]> {
  const { unknown } = readQuery(text, await menuVocabulary());
  const inSearch = new Set(searched);
  const missing = new Set(unknown.filter(word => isFoodWeLack(word) || inSearch.has(word)));
  // Words side by side are one food: "garlic naan".
  const phrases = [...text.toLowerCase().matchAll(/[\p{L}\p{M}]+(?: [\p{L}\p{M}]+)*/gu)].flatMap(([part]) =>
    part
      .split(' ')
      .map(word => (missing.has(word) ? word : ','))
      .join(' ')
      .split(',')
      .map(phrase => phrase.trim())
      .filter(Boolean),
  );
  return [...new Set(phrases.length ? phrases : missing)].slice(0, 3);
}

/** "Peanuts and I are enemies. Get me lemon rice": the last part that names food is what they want. */
export async function foodPart(text: string): Promise<string | undefined> {
  const vocabulary = await menuVocabulary();
  return text.split(/[.,;!?।\n]+/).findLast(part => readQuery(part, vocabulary).terms.length);
}

/** The food they want is on the menus here, and all of it is hidden for this user: then what the search says. */
export async function searchIfBlocked(call: CallTool, wanted: string) {
  const query = await foodPart(wanted);
  if (!query) return null;
  const result: Record<string, any> = await call('search_restaurants', { query });
  const isBlocked = result.total_matches === 0 && result.hidden?.allergen + result.hidden?.diet > 0;
  return isBlocked ? { query, result } : null;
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

/** Allergies that are common and have no label here. Only these are read out of a list: "to peanuts and want a dosa". */
const UNLABELLED =
  'sesame|til|mustard|celery|lupin|sulphites?|sulfites?|garlic|onions?|tomato(?:es)?|mushrooms?|corn|coconut|kiwis?' +
  '|bananas?|strawberr(?:y|ies)|mango(?:es)?';
const LISTED = new RegExp(
  `(?:,|\\b(?:and|or|aur)\\b|&)\\s*(${UNLABELLED})(?=\\s*(?:$|[,.!?&]|(?:and|or|aur|too)\\b))`,
  'giu',
);
const IN_A_LIST = /\b(?:allergic|intolerant|allergy|allergies) (?:to|with|from) ([^.!?]+)/iu;

/** The foods in "I am allergic to sesame and kiwi", when our menus have no label for them. */
export function allergyWithoutLabel(text: string): string | null {
  if (NOT_ALLERGIC.test(text)) return null;
  const foods = [
    firstWithoutLabel(text),
    ...(IN_A_LIST.exec(text)?.[1]?.matchAll(LISTED) ?? []).map(found => found[1]!),
  ];
  return [...new Set(foods.filter(food => food !== null).map(food => food.toLowerCase()))].join(', ') || null;
}

const firstWithoutLabel = (text: string) => foodsNamedAsAllergy(text).find(food => !allergensMeantBy(food)) ?? null;

/** What stands where an allergen stands, "sesame" or "moongphali", and is none of the names we look for in a chat. */
export const foodsNamedAsAllergy = (text: string) =>
  NAMED_ALLERGY.flatMap(pattern => pattern.exec(text)?.[1]?.toLowerCase() ?? []).filter(
    food => !NOT_A_FOOD.test(food) && !allergensIn(food.split(' ')[0]!).length,
  );

/** "no onions": menus list no ingredients, and nobody passes a message to the kitchen. */
export async function cannotLeaveOut(text: string): Promise<string[]> {
  return readQuery(text, await menuVocabulary()).understood.cannot_check ?? [];
}

const FOR_EACH = /\b(?:each|per|apiece|ek ka)\b|प्रति|हर एक/i;
/** The most the whole order may cost, when their message says so. */
export async function limitIn(text: string): Promise<number | undefined> {
  return FOR_EACH.test(text) ? undefined : readQuery(text, await menuVocabulary()).understood.max_price;
}
export const saysItCostsMore = (reply: string) => /\b(?:over|above|exceed\w*|more than)\b|ज़्यादा|ज्यादा|ऊपर/i.test(reply);

const LATER = new RegExp(
  [
    '(?<!\\b(?:since|from|until|till|its|it.s|it is|already) )(?<!\\d)\\d{1,2}(?:[:.]\\d\\d)? ?(?:(?:am|pm|baje|o.?clock)\\b|बजे)',
    '\\b(?:at|by|around|before|after) \\d{1,2}(?:[:.]\\d\\d)?(?= *(?:$|[.,!?]|in the|tonight|today|sharp|please))',
    '\\b(?:in|for|by) the (?:morning|afternoon|evening)|\\b(?:at|by|for) (?:noon|midnight)|\\bhalf past\\b',
    '\\b(?:tomorrow|schedule|pre-?order|for later|after an hour|kal (?:ke liye|subah|dopahar|shaam|raat))\\b',
    '\\b(?:in|after) (?:\\d+|two|three|four|a few|a couple of) hours\\b',
    'कल (?:के लिए|सुबह|दोपहर|शाम|रात)',
  ].join('|'),
  'i',
);
/** "One dal makhani at 8 pm". We only order for now, and a yes would bring it at the wrong time. */
export const wantsItLater = (text: string) => LATER.test(text);
export const saysOnlyNow = (reply: string) =>
  /\bschedul|\b(?:later|in advance|pre-?order\w*|for now|right now|only now)\b|बाद में|अभी के लिए/i.test(reply);

const DENIES = /\b(?:no|not|none|nothing|cannot|unable|unavailable|without)\b|n['’]t\b|नहीं/i;
const CANNOT = /\b(?:cannot|unable|not (?:able|possible|list|label)|no (?:label|information|info|way))\b|n['’]t\b|नहीं/i;
const inOneSentence = (reply: string, word: string, words: RegExp) =>
  reply.split(/[.!?।\n]+/).some(sentence => words.test(sentence) && sentence.toLowerCase().includes(word));
/** One sentence of the reply names it and says no. "No peanut listed" does not tell anyone that there is no cake. */
export const saysNoTo = (reply: string, food: string) =>
  food.split(' ').some(word => isFoodWeLack(word) && inOneSentence(reply, word, DENIES)) ||
  inOneSentence(reply, food, DENIES);
/** "With no onions" is a promise, not a warning, so a "no" is not enough here. */
export const saysItCannot = (reply: string, word: string) => inOneSentence(reply, word.replace(/s$/, ''), CANNOT);

/** "Dal Makhani (Large)" is mostly called "Dal Makhani". */
export const plainName = (name: string) => name.replace(/\s*\(.*\)/, '').toLowerCase();
let dishNames: Promise<string[]> | undefined;
/** The catalogue does not change while the app runs. */
export const allDishNames = () =>
  (dishNames ??= db
    .query('select distinct name from dishes')
    .then(rows => [...new Set(rows.map(({ name }) => plainName(name)))])
    .catch(error => {
      dishNames = undefined;
      throw error;
    }));

/** The reply speaks of dishes, but leaves out one that is in the order: "I added Rasmalai", and it is a custard. */
export async function namesOtherDishes(reply: string, inOrder: string[]) {
  const text = reply.toLowerCase().replace(/\s+/g, ' '); // models write some spaces as special ones
  return (
    inOrder.some(name => !text.includes(plainName(name))) && (await allDishNames()).some(name => text.includes(name))
  );
}

const sumOf = (numbers: number[]) => numbers.reduce((sum, n) => sum + n, 0);
/** "Your cart now has two, total ₹544", or "has 2 dosas (₹544)", and the order is ₹272. */
export const misstatesOrder = (reply: string, total: number, quantities: number[]) =>
  [...reply.matchAll(/\bnow (?:has |have )?(\d{1,2})\b(?! ?min)/gi)].some(
    ([, count]) => ![...quantities, quantities.length, sumOf(quantities)].includes(Number(count)),
  ) ||
  [...reply.matchAll(/\b(?:total\w*\b[^₹.\d]{0,20}|cart now has \d+ [^₹.]{0,40})₹\s?(\d[\d,]*)/gi)].some(
    ([, amount]) => Number(amount!.replaceAll(',', '')) !== total,
  );
