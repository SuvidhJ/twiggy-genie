// After a search, small models sometimes write "I added the salad", or name their choice, and add nothing.
// Then the words are made true.
import {
  type LanguageModel,
  type ModelMessage,
  type ToolSet,
  type UIMessageChunk,
  streamText,
  toUIMessageStream,
} from 'ai';
import { allDishNames, plainName } from './gaps.ts';
import { type ShownDish, dishesNamedIn } from './shown-dishes.ts';

const SAYS_ADDED =
  /\b(?:added|adding|(?:let me|I(?:['’]ll| will)) (?:add|swap|switch|put|do (?:that|it)|replace)|I(?:['’]ve| have) put)\b|जोड़|डाल दि/i;
const DENIES = /\b(?:not|nothing|cannot|unable)\b|n['’]t\b|नहीं/i;

const HAS_ADDED = /\badded\b|\bI(?:['’]ve| have) put\b|जोड़ (?:दि|दी)|डाल दि/i;
const CART_HAS_OR_ADDING = /\badding\b|\bcart (?:now |still )*(?:has|holds|contains|includes)\b/i;
/** "I swapped the dosa for the idli": what follows is the new dish. */
const HAS_SWAPPED = /^.*\b(?:swapped|switched|replaced)\b.*?\b(?:for|with|to)\b/i;
const BY_THE_USER = /\byou(?:['’]ve| have)? added\b/i;
const ON_CONDITION = /\?|\b(?:if|once|when|after|until|before|let me know|which|would you|shall I|should I)\b/i;
/** Beside the dish it added, a reply often offers another. */
const ANOTHER_ONE =
  /\b(?:replacing|if you|as an alternative|alternatively|an alternative|or (?:you|try)|you (?:could|can|might|may)|instead of)\b.*/i;

const sentencesOf = (reply: string) => reply.split(/(?<=[.!?।])\s+|\n+/);
/** What it says about the dish it chose, without "if you’d like something else, ...". */
export const withoutOffers = (reply: string) =>
  sentencesOf(reply)
    .map(sentence => sentence.replace(ANOTHER_ONE, ''))
    .join(' ');
/** The parts of a reply with this verb, without denials, offers and the alternatives beside it. */
const claimsWith = (verb: RegExp, reply: string) =>
  sentencesOf(reply)
    .filter(sentence => verb.test(sentence) && !DENIES.test(sentence) && !BY_THE_USER.test(sentence))
    .map(sentence => sentence.replace(ANOTHER_ONE, ''))
    .filter(claim => verb.test(claim) && !ON_CONDITION.test(claim));
export const claimsOfAdding = (reply: string) => [
  ...claimsWith(HAS_ADDED, reply),
  ...claimsWith(HAS_SWAPPED, reply).map(claim => claim.replace(HAS_SWAPPED, '')),
];

/**
 * Out of the dishes it was given: those that the reply says it added, or else the first one it names that is not in
 * the cart.
 */
export function dishesItSaid(reply: string, known: ShownDish[], inCart: { dish_id: string }[] = []): ShownDish[] {
  const listed = new Set(known.map(({ name }) => name.toLowerCase()));
  // "Rasmalai" is "Rasmalai (Large)", unless there is a plain one as well.
  const short = known.map(dish => ({ ...dish, name: plainName(dish.name) })).filter(({ name }) => !listed.has(name));
  const named = (text: string) => dishesNamedIn(text, [...known, ...short]);
  const added = claimsOfAdding(reply).flatMap(named);
  const said = added.length
    ? added
    : named(reply)
        .filter(({ id }) => !inCart.some(({ dish_id }) => dish_id === id))
        .slice(0, 1);
  return said.map(({ id }) => known.find(dish => dish.id === id)!);
}

/** The reply says that it added a dish, and the order holds none of that name. */
export async function saidAnotherDish(reply: string, inOrder: string[]) {
  const names = (await allDishNames()).toSorted((a, b) => b.length - a.length); // "masala dosa" is in "mysore masala dosa"
  const holds = new Set(inOrder.map(plainName));
  return [...claimsOfAdding(reply), ...claimsWith(CART_HAS_OR_ADDING, reply)].some(claim => {
    let rest = claim.toLowerCase().replace(/\s+/g, ' ');
    return names.some(name => {
      if (!rest.includes(name)) return false;
      rest = rest.replaceAll(name, ' ');
      return !holds.has(name);
    });
  });
}

/** The user wants to look or to know, not to order yet. */
const LOOKING =
  /\?|\b(?:show|list|options?|choices|compare|menu|what|which|how|dikha\w*|batao|kya|kaun\w*)\b|दिखा|बता|क्या|कौन/i;
/** A request to see the choices, as opposed to a question about a dish they want ("can you get me a dosa?"). */
const TO_SEE =
  /\b(?:show|list|options?|choices|compare|menu|dikha\w*|batao|kaun\w*)\b|(?:^|\b(?:tell me|know|see|say|and)) (?:which|what)\b|^(?:which|what)\b|^(?:any(?:thing)?|got any|(?:do|have) you|are there|is there)\b.*\?|दिखा|बता|कौन/i;
const TO_ORDER =
  /\b(?:order|add|get|take|pick|choose|send|buy|bring|deliver|swap|replace|mangwa\w*|bhej\w*|chahiye)\b|मंगवा|भेज|चाहिए/i;
/** "What can I get under 100?" orders nothing yet. */
const WHAT_THERE_IS = /\bwhat (?:all )?(?:can|could|should) (?:i|we) (?:get|order|buy|take)\b/gi;
export const onlyAsksToSee = (message: string) =>
  TO_SEE.test(message) && !TO_ORDER.test(message.replace(WHAT_THERE_IS, ''));
const ASKS_WHICH = /\bwhich (?:one|of)\b/i;
const IS_LIST = /^\s*(?:[-*•]|\d[.)])\s/m;

/** The reply says that a dish was added, or names one choice and stops there. */
export function meantToAdd(reply: string, message: string) {
  if (claimsOfAdding(reply).length) return true;
  if (DENIES.test(reply) || onlyAsksToSee(message)) return false;
  if (claimsWith(SAYS_ADDED, reply).length) return true;
  return !(LOOKING.test(message) || reply.includes('?') || IS_LIST.test(reply) || ASKS_WHICH.test(reply));
}
const SAYS_REMOVED = /\b(?:removed|replaced|swapped|taken out|took out|dropped)\b/i;
const SAYS_SWAPPED =
  /\b(?:swapped|switched|changed) (?:it |that |you |this )?(?:to|for|over)\b|\breplaced (?:it|that)\b/i;
/**
 * Dishes that the reply says are gone: "I added the idli and removed the Masala Dosa". "I swapped to idli" means the
 * only dish there was.
 */
export function saidToBeRemoved<Item extends { name: string }>(reply: string, before: Item[]): Item[] {
  const sentences = reply
    .toLowerCase()
    .split(/[.!?\n]+/)
    .filter(sentence => !DENIES.test(sentence) && !/\b(?:one|two|portions?)\b/.test(sentence));
  if (before.length === 1 && sentences.some(sentence => SAYS_SWAPPED.test(sentence))) return before;
  return before.filter(({ name }) =>
    sentences.some(sentence => {
      const verb = SAYS_REMOVED.exec(sentence);
      return (
        verb &&
        sentence
          .slice(verb.index)
          .replace(/\bwith\b.*/, '')
          .includes(plainName(name))
      );
    }),
  );
}
export const refuses = (reply: string) => DENIES.test(reply);

type Options = {
  model: LanguageModel;
  tools: ToolSet;
  instructions: string;
  /** The chat, ending with the reply that promised too much. */
  messages: ModelMessage[];
  /** What it promised, as far as code can tell. */
  dishes: ShownDish[];
  signal: AbortSignal;
  messageMetadata: (options: { part: any }) => any;
};

/** One forced call of add_to_cart. It passes the same guard as any other call. Its words are not needed. */
export async function* addWhatItSaid({ messageMetadata, signal, messages, dishes, ...rest }: Options) {
  // Asked for "the dish you just named", a small model added the alternative that was named last.
  const named = dishes.map(
    ({ id, name, restaurant }) => `${name}${restaurant ? ` from ${restaurant}` : ''}, dish_id ${id}`,
  );
  const request =
    `Add exactly ${named.join(' and ') || 'the dish you just said you added, not an alternative'}, ` +
    'in the portions I asked for. If it takes the place of my cart, send replace_cart.';
  const { stream } = streamText({
    ...rest,
    messages: [...messages, { role: 'user', content: request }],
    toolChoice: { type: 'tool', toolName: 'add_to_cart' },
    temperature: 0,
    maxOutputTokens: 300,
    maxRetries: 1,
    timeout: 15_000,
    abortSignal: signal,
    onError: ({ error }) => console.error('follow-through:', String((error as any)?.message ?? error).slice(0, 300)),
  });
  const chunks: ReadableStream<UIMessageChunk> = toUIMessageStream({ stream, sendStart: false, messageMetadata });
  for await (const chunk of chunks) if (/^tool-|^message-metadata$|-step$/.test(chunk.type)) yield chunk;
}
