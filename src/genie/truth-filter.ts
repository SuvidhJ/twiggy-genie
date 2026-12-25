// Drops what a model made up, before the user reads it: a price that nothing gave it, or an order it never placed.
// The text is held back sentence by sentence, so the reply still streams.
import type { UIMessageChunk } from 'ai';

const PRICE = /(?:₹|\brs\.?)\s?(\d[\d,]*)|(\d[\d,]*)\s?(?:rupees|rs\b|रुपये|रुपए)/gi;
/** "₹70 cheaper" is a sum the model did, not a price. */
const DIFFERENCE = /₹\s?\d[\d,]*\s(?:cheaper|less|more|extra|over|above|सस्ता|ज़्यादा|कम)/gi;
const CLAIMS_AN_ORDER =
  /\border\b[^.!?]*\b(?:is|has been|was)\b[^.!?]*\b(?:placed|confirmed|on its way)|\bI(?:['’]ve| have) (?:placed|confirmed)|enjoy your|ऑर्डर (?:हो गया|कन्फर्म)/i;
const DENIES = /\b(?:not|no|yet|once|when|until|before|delivered|cancelled)\b|n['’]t\b|नहीं/i;
/** Ends of sentences and lines. "Rs. 200" is not an end. */
const END_OF_SENTENCE = /(?<!\brs)[.!?।]["”*)]*\s+|\n+/gi;
const PRICE_FIELDS = /"(?:price|total|budget|price_change|max_price|over_budget_by)":"?(\d+)/g;

/** Below this, a number is a count or minutes, and its multiples prove nothing. */
const CHEAPEST_DISH = 50;

const digits = (text: string) => text.replaceAll(',', '');
const pricesIn = (text: string) => [...text.matchAll(PRICE)].map(([, before, after]) => digits((before ?? after)!));

export class KnownPrices {
  private known = new Set<number>();

  /** Prices inside a tool result, the facts block or an earlier message. */
  learn(source: unknown) {
    const text = typeof source === 'string' ? source : JSON.stringify(source ?? '');
    for (const [, price] of text.matchAll(PRICE_FIELDS)) this.known.add(Number(price));
    for (const price of pricesIn(text)) this.known.add(Number(price));
  }

  /** Any number the user typed may be their limit. */
  learnFromUser(text: string) {
    for (const number of digits(text).match(/\d+/g) ?? []) this.known.add(Number(number));
  }

  /** Two to ten portions of a known price count as known. */
  has = (price: number) =>
    this.known.has(price) ||
    [2, 3, 4, 5, 6, 7, 8, 9, 10].some(
      portions => price / portions >= CHEAPEST_DISH && this.known.has(price / portions),
    );
}

type Options = {
  prices: KnownPrices;
  /** An order is really on its way, so the model may speak of it. */
  hasOrder: boolean;
  /** Said when nothing true is left. */
  instead: (why: 'price' | 'order') => string;
};

export function onlyTrue(stream: ReadableStream<UIMessageChunk>, { prices, hasOrder, instead }: Options) {
  let openText: string | null = null;
  let held = '';
  let said = '';
  let dropped: 'price' | 'order' | null = null;

  const problemWith = (sentence: string) => {
    if (!hasOrder && CLAIMS_AN_ORDER.test(sentence) && !DENIES.test(sentence)) return 'order';
    if (pricesIn(sentence.replace(DIFFERENCE, '')).some(price => !prices.has(Number(price)))) return 'price';
    return null;
  };
  const check = (sentence: string) => {
    const problem = problemWith(sentence);
    if (!problem) return sentence;
    console.warn(`dropped (${problem}):`, sentence.trim().slice(0, 200));
    dropped ??= problem;
    return '';
  };
  /** The finished sentences so far. The rest waits for its end. */
  const release = (isEnd: boolean) => {
    let from = 0;
    let out = '';
    for (const { 0: end, index } of held.matchAll(END_OF_SENTENCE)) {
      out += check(held.slice(from, index + end.length));
      from = index + end.length;
    }
    if (isEnd) out += check(held.slice(from));
    held = isEnd ? '' : held.slice(from);
    said += out;
    return out;
  };

  return stream.pipeThrough(
    new TransformStream<UIMessageChunk, UIMessageChunk>({
      transform(chunk, out) {
        if (chunk.type === 'tool-output-available') prices.learn(chunk.output);
        if (chunk.type === 'text-start') {
          openText = chunk.id;
          said = '';
        }
        if (chunk.type === 'text-delta') {
          held += chunk.delta;
          const ready = release(false);
          if (ready) out.enqueue({ ...chunk, delta: ready });
          return;
        }
        if (chunk.type === 'text-end') {
          const last = release(true) || (dropped && !said.trim() ? instead(dropped) : '');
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
    }),
  );
}
