// Indian dish names have many English spellings, so words are compared by sound: idly = idli, wada = vada.
import { NOT_SOLD, SAME_AS } from './words.ts';

export type Vocabulary = ReadonlySet<string>;

/** Every word used in dish names and cuisines. */
export const vocabularyOf = (names: string[]): Vocabulary =>
  new Set(names.flatMap(name => name.toLowerCase().match(/[a-z]+/g) ?? []));

/**
 * A rough sound: ee is i, oo is u, w is v, y is i, kh and ck are k, double letters count once, a final s is
 * dropped.
 */
export const soundOf = (word: string) =>
  word
    .replace(/ee|ea/g, 'i')
    .replace(/oo|ou/g, 'u')
    .replace(/ph/g, 'f')
    .replace(/chh/g, 'ch')
    .replace(/([kgtdbj])h/g, '$1')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/ao/g, 'av')
    .replace(/ck/g, 'k')
    .replace(/e?y/g, 'i')
    .replace(/(.)\1+/g, '$1')
    .replace(/(..)s$/, '$1');

/** One letter added, missing or changed, or two neighbours swapped. */
export function oneLetterOff(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const swapped = a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  const changed = a.slice(i + 1) === b.slice(i + 1);
  const added = a.slice(i + 1) === b.slice(i);
  const missing = a.slice(i) === b.slice(i + 1);
  return swapped || changed || added || missing;
}

// "pao" sounds like "pav" but is only ever part of a name, so it is never a guess.
const guessable = (vocabulary: Vocabulary) => [...vocabulary].filter(word => word.length > 2 && word !== 'pao');

/** The menu word (or words) this one stands for, or undefined if it is nothing we sell. */
export function menuWordFor(word: string, vocabulary: Vocabulary): string | undefined {
  const synonym = SAME_AS.get(word);
  if (synonym) return synonym;
  if (NOT_SOLD.has(word)) return undefined;
  if (vocabulary.has(word)) return word;
  if (word.length < 3) return undefined;

  const candidates = guessable(vocabulary);
  const sound = soundOf(word);
  const sameSound = candidates.find(candidate => soundOf(candidate) === sound);
  if (sameSound || word.length < 5) return sameSound;
  return (
    candidates.find(c => c.length > 3 && c[0] === word[0] && oneLetterOff(word, c)) ??
    candidates.find(
      c => c.length > 4 && sound.length > 4 && soundOf(c)[0] === sound[0] && oneLetterOff(sound, soundOf(c)),
    )
  );
}

/** "panipuri" is two menu words written as one; "ras malai" is one written as two. */
export function joinAndSplit(text: string, vocabulary: Vocabulary) {
  const bySound = new Map<string, string>();
  for (const candidate of guessable(vocabulary)) {
    const sound = soundOf(candidate);
    if (!bySound.has(sound)) bySound.set(sound, candidate);
  }
  const sounding = (word: string) => bySound.get(soundOf(word));

  const join = (pair: string, first: string, second: string) => {
    if (sounding(first) || sounding(second)) return pair;
    const joined = sounding(first + second);
    return joined && joined.length > 5 ? joined : pair;
  };
  const split = (word: string) => {
    if (vocabulary.has(word) || sounding(word)) return word;
    for (let at = 3; at <= word.length - 3; at++) {
      const first = sounding(word.slice(0, at));
      const second = sounding(word.slice(at));
      if (first && second) return `${first} ${second}`;
    }
    return word;
  };
  return text
    .replace(/\b([a-z]{3,}) ([a-z]{3,})\b/g, join)
    .replace(/\bgol gapp?[ae]s?\b/g, 'pani puri')
    .replace(/\bpao(?= bhaj)|(?<=(?:vada|wada) )pao\b/g, 'pav')
    .replace(/\b[a-z]{7,30}\b/g, split);
}
