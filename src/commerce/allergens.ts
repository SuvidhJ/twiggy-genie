// The seven allergens our dishes are labelled for, and the everyday names people use for them.
export const ALLERGENS = ['dairy', 'egg', 'gluten', 'peanut', 'shellfish', 'soy', 'tree_nut'] as const;

const MEANS: Record<string, string[]> = {
  dairy: ['dairy'], milk: ['dairy'], lactose: ['dairy'], paneer: ['dairy'], cheese: ['dairy'],
  gluten: ['gluten'], wheat: ['gluten'], maida: ['gluten'],
  soy: ['soy'], soya: ['soy'],
  peanut: ['peanut'], groundnut: ['peanut'],
  nut: ['peanut', 'tree_nut'],  // someone who says "nuts" may mean either, so avoid both
  'tree nut': ['tree_nut'], cashew: ['tree_nut'], almond: ['tree_nut'], walnut: ['tree_nut'], pistachio: ['tree_nut'],
  egg: ['egg'],
  shellfish: ['shellfish'], prawn: ['shellfish'], shrimp: ['shellfish'], crab: ['shellfish'],
};
const LOOKUP = new Map(Object.entries(MEANS));

export const tidyWord = (text: string) => text.toLowerCase().replace(/[\s_\0-]+/g, ' ').trim();

/** "Peanuts" is peanut, "nuts" is peanut and tree_nut. Undefined when our labels do not cover it. */
export function allergensMeantBy(text: string): string[] | undefined {
  const word = tidyWord(text);
  return LOOKUP.get(word) ?? LOOKUP.get(word.replace(/s$/, ''));
}
