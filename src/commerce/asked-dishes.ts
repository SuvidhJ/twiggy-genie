// Compares the dishes a user named with the names on our menus. "Chicken momos" is on none, though chicken is.
import type { NamedDish } from './read-query.ts';

export type Asked = {
  /** What to search for: a match has all the words of one of these. */
  wanted: string[][];
  /** On no menu, in the user's words: "chicken momos", or "naan" when the butter chicken beside it is ours. */
  notSold: string[];
  /** True when nothing they named is on a menu. Then `wanted` finds only what has a word in common with it. */
  isAllMissing: boolean;
};

/** `names` are the dish names of all menus, each as its words, without the size. */
export function compareWithMenus(dishes: NamedDish[], isChoice: boolean, names: string[][]): Asked {
  const missing = dishes.filter(dish => dish.missing.length && !namesOurDish(dish.words, names));
  const ours = dishes.filter(dish => dish.words.length && !missing.includes(dish)).map(dish => dish.words);
  const notSold = dishes
    .filter(dish => dish.missing.length)
    .map(dish => (missing.includes(dish) ? dish.name.trim() : dish.missing.join(' ')));

  const isAllMissing = !ours.length && missing.length > 0;
  const words = isAllMissing ? missing.map(dish => dish.words).filter(list => list.length) : ours;
  if (isChoice) return { wanted: withSharedEnding(words, names), notSold, isAllMissing };
  return { wanted: words.length ? [[...new Set(words.flat())]] : [], notSold, isAllMissing };
}

/**
 * "Butter chicken" and "dosa" name a dish of ours. "Chicken" or "paneer" only say what is in it: a dish's own name
 * is all of its words, or a word that always comes last, as dosa does.
 */
function namesOurDish(words: string[], names: string[][]) {
  const isWholeName = names.some(name => name.every(word => words.includes(word)));
  return isWholeName || words.some(word => endsNames(word, names));
}
function endsNames(word: string, names: string[][]) {
  const having = names.filter(name => name.includes(word));
  return having.length > 0 && having.every(name => name.at(-1) === word);
}

/** "Mutton or chicken biryani" means mutton biryani or chicken biryani. */
function withSharedEnding(choices: string[][], names: string[][]) {
  const ending = choices.at(-1)?.at(-1);
  return choices.map(words =>
    ending && words.length === 1 && names.some(name => name.includes(words[0]!) && name.at(-1) === ending)
      ? [...new Set([...words, ending])]
      : words,
  );
}
