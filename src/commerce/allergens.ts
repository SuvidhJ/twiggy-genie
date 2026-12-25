// What people can ask us to keep away from them, and the everyday names they use for it.
import WORDS from './allergen-words.json' with { type: 'json' };

/** Every dish is labelled for these seven. */
export const ALLERGENS = ['dairy', 'egg', 'gluten', 'peanut', 'shellfish', 'soy', 'tree_nut'] as const;
/** Fish has no label, but it can be found by the name of the dish. Everything else we can only warn about. */
export const AVOIDABLE = [...ALLERGENS, 'fish'] as const;

const MEANINGS = new Map<string, string[]>();
for (const [allergen, words] of Object.entries(WORDS)) {
  for (const word of words)
    MEANINGS.set(word.normalize('NFC'), [...(MEANINGS.get(word.normalize('NFC')) ?? []), allergen]);
}

export const tidyWord = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFC')
    .replace(/[\s_\0-]+/g, ' ')
    .trim();

/** What one word stands for. Someone who says "nuts" may mean peanuts or tree nuts, so it stands for both. */
export const allergensIn = (word: string): string[] => MEANINGS.get(word) ?? [];

/** "Tree nuts" is tree_nut, "milk allergy" is dairy. Undefined when neither a label nor a dish's name can tell us. */
export function allergensMeantBy(text: string): string[] | undefined {
  const name = tidyWord(text).replace(/ (allergy|allergies|intolerance|intolerant|free)$/, '');
  if (/^tree nuts?$/.test(name)) return ['tree_nut'];
  const meant = allergensIn(name);
  return meant.length ? meant : undefined;
}
