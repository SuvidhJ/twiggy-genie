// What people can ask us to keep away from them, and the everyday names they use for it.
import WORDS from './allergen-words.json' with { type: 'json' };
import { oneLetterOff, soundOf } from './spelling.ts';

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

/**
 * More names that count in a list of allergies. Genie does not look for these in a chat, where "butter chicken" is a
 * dish and no allergy.
 */
const IN_A_LIST: Record<string, string[]> = {
  dairy: ['butter', 'ghee', 'cream', 'whey', 'casein', 'khoya'],
  gluten: ['bread', 'flour', 'atta', 'sooji', 'suji', 'rava', 'semolina', 'barley', 'rye'],
  egg: ['mayonnaise', 'mayo', 'eggwhite'],
  soy: ['soysauce', 'edamame', 'miso'],
  peanut: ['peanutbutter'],
  fish: ['salmon', 'tuna', 'anchovy', 'pomfret'],
};
const NAMES = new Map(MEANINGS);
for (const [allergen, words] of Object.entries(IN_A_LIST)) words.forEach(word => NAMES.set(word, [allergen]));

/** One word: as it is, without its plural s, by its sound ("shelfish"), or one letter off ("penuts", "diary"). */
function meaningOf(word: string): string[] {
  const exact = NAMES.get(word) ?? NAMES.get(word.replace(/s$/, ''));
  if (exact || word.length < 5) return exact ?? [];
  const names = [...NAMES.keys()].filter(name => name.length > 3 && name[0] === word[0]);
  const near =
    names.find(name => soundOf(name) === soundOf(word)) ??
    names.find(name => oneLetterOff(name, word) || oneLetterOff(`${name}s`, word));
  return near ? NAMES.get(near)! : [];
}

/** Words around the name: "peanut allergy", "allergic to nuts", "gluten-free", "milk products". */
const AROUND = /\b(?:allerg(?:y|ies|ic)|intoleran(?:t|ce)|free|products?|disease|i am|to|no|any|all|the)\b/g;

export type NamedAllergens = { known: string[]; unknown: string[] };

/**
 * What a list such as "tree-nuts; milk allergy and mustard" stands for. When a part of a name could be one of ours, it
 * counts: hiding a dish too many is better than showing one too many.
 */
export function readAllergens(list: string): NamedAllergens {
  const known = new Set<string>();
  const unknown = new Set<string>();
  const plain = list.replace(/\bn\/a\b/i, '').replace(/[^\p{L}\p{M}\p{N}\s,;/|&+_-]/gu, ' '); // "egg." and "egg:severe"
  for (const part of plain.split(/[,;/|&+\n]|\b(?:and|or)\b/i)) {
    const name = tidyWord(part).replace(AROUND, ' ').replace(/\s+/g, ' ').trim();
    if (!name || /^(?:none|nil|na|nothing)$/.test(name)) continue;
    // "shell fish" and "ground nut" are one word each, so they are looked up without the space first
    const whole = meaningOf(name.replaceAll(' ', ''));
    const words = name
      .replace(/\btree (?=nuts?\b)/g, 'tree')
      .replace(/\bshell (?=fish\b)/g, 'shell')
      .split(' ');
    const meanings = whole.length ? [whole] : words.map(meaningOf);
    meanings.flat().forEach(allergen => known.add(allergen));
    if (meanings.some(meaning => !meaning.length)) unknown.add(name);
  }
  return { known: [...known], unknown: [...unknown] };
}

/** "Tree nuts" is tree_nut, "milk allergy" is dairy. Undefined when neither a label nor a dish's name can tell us. */
export function allergensMeantBy(text: string): string[] | undefined {
  const { known } = readAllergens(text);
  return known.length ? known : undefined;
}
