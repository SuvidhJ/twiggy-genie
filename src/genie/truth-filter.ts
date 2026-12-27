// Drops what the user must not read: a price that nothing gave the model, an order it never placed, our own instructions.
// The text is held back sentence by sentence, so the reply still streams.
import type { UIMessageChunk } from 'ai';
import { claimsOfAdding } from './follow-through.ts';
import { dishesInResult } from './shown-dishes.ts';

const PRICE = /(?:₹|\brs\.?)\s?(\d[\d,]*)|(\d[\d,]*)\s?(?:rupees|rs\b|रुपये|रुपए)/gi;
/** "₹70 cheaper" is a sum the model did, not a price. It must be the difference of two known prices. */
const DIFFERENCE = /₹\s?(\d[\d,]*)\s(?:cheaper|less|more|extra|over|above|सस्ता|ज़्यादा|कम)/gi;
const CLAIMS_AN_ORDER = new RegExp(
  [
    '\\b(?:is|are|was|were|been|being|be)(?: now| all)? (?:placed|confirmed|on (?:its|the) way)\\b',
    '\\border\\b[^.!?]*\\b(?:is|has been|was|will be)\\b[^.!?]*\\b(?:placed|confirmed|sent)\\b',
    "\\bI(?:['’]ve| have|['’]ll| will) (?:now )?(?:(?:placed?|confirm(?:ed)?)\\b|(?:sent|send|submit(?:ted)?) (?:it|the|your) ?(?:over|order|to the)?\\b)",
    "\\b(?:I(?:['’]ll| will) (?:now |just )?go ahead and|I['’]m going to|let me(?: now)?) (?:place|confirm|submit)\\b",
    '\\b(?:placing|confirming|sending|submitting|processing)\\b[^.!?]*\\b(?:order|it)\\b',
    "\\bI(?:['’]ve| have)? (?:now |just )?ordered\\b|^\\W*ordered\\b|\\b(?:being|getting) prepared\\b|\\border kar diya\\b",
    '\\border (?:placed|confirmed|sent)|enjoy your|\\border (?:place |confirm )?ho (?:gaya|chuka)',
    'ऑर्डर[^।.!?]*(?:हो गया|हो गई|हो चुक|कन्फर्म|कर दिया|कर रह|भेज|दे दिया)|भेज दिया गया|रास्ते में है',
  ].join('|'),
  'i',
);
const DENIES = /\b(?:not|no|yet|once|when|after|until|before|delivered|cancelled)\b|n['’]t\b|नहीं/i;
/** Our own instructions to the model, repeated to the user. */
const INTERNAL =
  /\b(?:end your turn|the app (?:is (?:now )?asking|asks|itself|shows)|do not ask it yourself|facts block|tool call)\b|\b(?:search_restaurants|get_menu|suggest_swaps|add_to_cart|update_cart|view_cart|preview_order|place_order|track_order|cancel_order|avoid_allergen|replace_cart|max_price)\b|^\W*not done\W*$/i;
/** The question under a preview is the app's own line. A model that copies it would ask twice, or with nothing to order. */
const ASKS_FOR_YES = /^\W*say\W+yes\W+to place it\b|^\P{L}*ऑर्डर करने के लिए\P{L}+हाँ\P{L}+कहें, या बताएं/iu;
/** The line before it. It goes too, but only together with the question. */
const STATES_THE_TOTAL = /^\W*this order is (?:[^.!?]*, )?₹\s?[\d,]+\W*$|^\P{L}*यह ऑर्डर ₹\s?[\d,]+ का है\P{L}*$/iu;
/** Ends of sentences and lines. "Rs. 200" is not an end. */
const END_OF_SENTENCE = /(?<!\brs)[.!?।]["”*)]*\s+|\n+/gi;
const PRICE_FIELDS =
  /"(?:price|total|budget|price_change|over_budget_by|line_total|your_dishes_total|total_today|saves)":"?(\d+)/g;

const NUMBER_WORDS: Record<string, number> = {
  two: 2,
  do: 2,
  both: 2,
  couple: 2,
  three: 3,
  teen: 3,
  four: 4,
  char: 4,
  five: 5,
  paanch: 5,
  six: 6,
  ten: 10,
  दो: 2,
  तीन: 3,
  चार: 4,
};
const portionsIn = (text: string) =>
  (text.toLowerCase().match(/[\p{L}\p{M}]+|\d+/gu) ?? [])
    .map(word => NUMBER_WORDS[word] ?? Number(word))
    .filter(n => n >= 2 && n <= 50);

const digits = (text: string) => text.replaceAll(',', '');
const pricesIn = (text: string) => [...text.matchAll(PRICE)].map(([, before, after]) => digits((before ?? after)!));

export class KnownPrices {
  private known = new Set<number>();
  private portions = new Set<number>();

  /** Prices inside a tool result, the facts block or an earlier message. */
  learn(source: unknown) {
    const text = typeof source === 'string' ? source : JSON.stringify(source ?? '');
    for (const [, price] of text.matchAll(PRICE_FIELDS)) this.known.add(Number(price));
    for (const price of pricesIn(text)) this.known.add(Number(price));
    for (const [, quantity] of text.matchAll(/"quantity":(\d+)/g)) this.portions.add(Number(quantity));
  }

  /** Any number the user typed may be their limit. */
  learnFromUser(text: string) {
    for (const number of digits(text).match(/\d{2,}/g) ?? []) this.known.add(Number(number));
    for (const portions of portionsIn(text)) this.portions.add(portions);
  }

  /** The price itself, or as many portions of it as the user, the cart or this sentence speaks of. */
  has = (price: number, sentence: string) =>
    this.known.has(price) ||
    [...this.portions, ...portionsIn(sentence)].some(portions => this.known.has(price / portions));

  isDifference = (sum: number) =>
    this.known.has(sum) ||
    [1, ...this.portions].some(portions => [...this.known].some(price => this.known.has(price + sum / portions)));
}

/** A model once wrote "Your", 120 invisible characters, " Mas", and an apology for it. Or "Pane Pane Pane ?". */
const GARBLED =
  /(?:[\u200b\u2060\ufeff]\s*){3}|(?:(?:\.\.\.|…)\s*){3}|(?<!\p{L})(\p{L}{3,})(?:[^\p{L}\p{N}]+\1(?!\p{L})){2}/iu;
const APOLOGY = /\bsomething went wrong\b|^(?:[^\p{L}\p{N}]|oops|sorry)*$/iu;
/** No menu tells why a dish costs what it costs. */
const EXPLAINS_A_PRICE =
  /\bprice\b[^.!?]*\b(?:reflects|because|due to)\b|\b(?:costs?|priced|₹\s?[\d,]+)[^.!?]* because\b|\bquality ingredients\b|₹\s?[\d,]+ because\b/i;
/** Dishes that models like to offer when no tool returned them, and labels that we do not keep. */
const NOT_ON_A_MENU = /\b(?:curd rice|(?:fish|chickpea|vegetable) curry|tofu|halal|organic)\b/i;
const SAYS_NO = /\b(?:no|not|none|cannot|unable|unavailable|without)\b|n['’]t\b|नहीं/i;
/** Labels are what restaurants tell us. They promise nothing, so no dish is "safe". */
const SAFE = /\bsafe\b(?! word)/gi;
/** An offer that is said to cost less than what was chosen. */
const CHEAPER = /\b(?:cheaper|less expensive|lower[- ](?:cost|priced?))\b/i;

export type Dropped = 'price' | 'order' | 'internal' | 'held' | 'refused' | 'cut' | 'reason' | 'asked';

type Options = {
  prices: KnownPrices;
  /** An order is really on its way, so the model may speak of it. */
  hasOrder: boolean;
  /** Its dish did not go in: it waits for an answer about an allergy, or the server refused it. */
  notAdded?: () => 'held' | 'refused' | null;
  /** What the chosen dish costs, for all its portions. */
  chosenFor?: () => number | undefined;
  /** Said when nothing true is left, and always after a false order. */
  instead: (why: Dropped) => string;
  onFalseOrder?: () => void;
  /** It asked for the yes itself. The app has to ask, with the real order. */
  onAskForYes?: () => void;
};

export function onlyTrue(stream: ReadableStream<UIMessageChunk>, options: Options) {
  const { prices, hasOrder, instead, onFalseOrder, onAskForYes } = options;
  let openText: string | null = null;
  let held = '';
  let said = '';
  /** "This order is ₹228.", until the next sentence shows whether it belongs to a copied question. */
  let total = '';
  let dropped: Dropped | null = null;
  /** The end of a text that stops in mid-sentence. When a call or a new text follows, the model gave it up. */
  let unfinished: { id: string; text: string } | null = null;
  /** Sentences of this reply. After a tool call a model may start again with the same words. */
  const already = new Set<string>();
  const menuWords = new Set<string>();
  const isRepeated = (sentence: string) => {
    const key = sentence.trim();
    if (key.length < 25) return false;
    if (already.has(key)) return true;
    already.add(key);
    return false;
  };
  /** "Added another Mas": the last word is only the start of one in the name of a dish. */
  const isCutOff = (sentence: string) => {
    const last = /(\p{L}{3,})\s*$/u.exec(sentence.toLowerCase())?.[1];
    return last !== undefined && !menuWords.has(last) && [...menuWords].some(word => word.startsWith(last));
  };

  const problemWith = (written: string): Dropped | null => {
    const sentence = written.replace(/[\u2010\u2011]/g, '-'); // "lower‑priced", with the hyphen that models like
    if (INTERNAL.test(sentence)) return 'internal';
    if (isCutOff(sentence) || GARBLED.test(sentence) || (dropped === 'cut' && APOLOGY.test(sentence))) return 'cut';
    if (!hasOrder && CLAIMS_AN_ORDER.test(sentence) && !DENIES.test(sentence)) return 'order';
    const notAdded = options.notAdded?.();
    if (notAdded && claimsOfAdding(sentence).length) return notAdded;
    if (EXPLAINS_A_PRICE.test(sentence)) return 'reason';
    const madeUp = NOT_ON_A_MENU.exec(sentence)?.[0].toLowerCase().split(/[- ]/) ?? [];
    if (madeUp.some(word => !menuWords.has(word)) && !SAYS_NO.test(sentence)) return 'price';
    const chosen = options.chosenFor?.();
    const named = pricesIn(sentence).map(Number);
    if (chosen && CHEAPER.test(sentence) && named.length && named.every(price => price > chosen)) return 'price';
    const sums = [...sentence.matchAll(DIFFERENCE)].map(([, sum]) => Number(digits(sum!)));
    if (sums.some(sum => !prices.isDifference(sum))) return 'price';
    if (pricesIn(sentence.replace(DIFFERENCE, '')).some(price => !prices.has(Number(price), sentence))) return 'price';
    return null;
  };
  const check = (sentence: string) => {
    if (dropped === 'order') return ''; // what follows builds on it: "It will arrive in 30 minutes. Enjoy!"
    const problem = problemWith(sentence);
    if (!problem) return isRepeated(sentence) ? '' : sentence.replace(SAFE, 'suitable');
    if (problem === 'order') onFalseOrder?.();
    console.warn(`dropped (${problem}):`, sentence.trim().slice(0, 200));
    const isExplained = dropped === 'reason';
    dropped = problem;
    return problem === 'reason' && !isExplained ? `${instead('reason')} ` : '';
  };
  const withoutQuestion = (sentence: string) => {
    const before = total;
    total = '';
    if (ASKS_FOR_YES.test(sentence)) {
      onAskForYes?.();
      dropped ??= 'asked';
      return '';
    }
    const checked = check(sentence);
    if (!checked || !STATES_THE_TOTAL.test(checked)) return before + checked;
    total = checked;
    return before;
  };
  /** The finished sentences so far. The rest waits for its end. */
  const release = (isEnd: boolean) => {
    let from = 0;
    let out = '';
    for (const { 0: end, index } of held.matchAll(END_OF_SENTENCE)) {
      out += withoutQuestion(held.slice(from, index + end.length));
      from = index + end.length;
    }
    if (isEnd) {
      if (from < held.length) out += withoutQuestion(held.slice(from));
      out += total;
      total = '';
    }
    held = isEnd ? '' : held.slice(from);
    said += out;
    return out;
  };

  return stream.pipeThrough(
    new TransformStream<UIMessageChunk, UIMessageChunk>({
      transform(chunk, out) {
        if (unfinished) {
          const { id, text } = unfinished;
          const isGivenUp = chunk.type.startsWith('tool-') || chunk.type === 'text-start';
          if (!isGivenUp) out.enqueue({ type: 'text-delta', id, delta: text });
          out.enqueue({ type: 'text-end', id });
          unfinished = null;
        }
        if (chunk.type === 'tool-output-available') {
          prices.learn(chunk.output);
          for (const { name } of dishesInResult(chunk.output))
            for (const word of name.toLowerCase().split(/[^\p{L}]+/u)) menuWords.add(word);
        }
        if (chunk.type === 'text-start') {
          openText = chunk.id;
          said = '';
          dropped = null;
        }
        if (chunk.type === 'text-delta') {
          held += chunk.delta;
          const ready = release(false);
          if (ready) out.enqueue({ ...chunk, delta: ready });
          return;
        }
        if (chunk.type === 'text-end') {
          const rest = held;
          let last = release(true);
          if (last && last.endsWith(rest) && /[\p{L}\p{N}]\s*$/u.test(rest)) {
            const whole = last.slice(0, last.length - rest.length);
            if (whole) out.enqueue({ type: 'text-delta', id: chunk.id, delta: whole });
            unfinished = { id: chunk.id, text: rest };
            openText = null;
            return;
          }
          if (dropped === 'order' || (dropped && !said.trim())) last += instead(dropped);
          if (last) out.enqueue({ type: 'text-delta', id: chunk.id, delta: last });
          openText = null;
        }
        // An error or a Stop can come in mid-sentence: what was said so far still counts.
        if (openText && (chunk.type === 'error' || chunk.type === 'abort')) {
          const rest = release(true);
          if (rest) out.enqueue({ type: 'text-delta', id: openText, delta: rest });
        }
        out.enqueue(chunk);
      },
      flush(out) {
        if (!unfinished) return;
        out.enqueue({ type: 'text-delta', id: unfinished.id, delta: unfinished.text });
        out.enqueue({ type: 'text-end', id: unfinished.id });
      },
    }),
  );
}
