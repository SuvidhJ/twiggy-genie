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
import { plainName } from './gaps.ts';

const SAYS_ADDED =
  /\b(?:added|adding|(?:let me|I(?:['’]ll| will)) (?:add|swap|switch|put|do (?:that|it)|replace)|I(?:['’]ve| have) put)\b|जोड़|डाल दि/i;
const DENIES = /\b(?:not|nothing|cannot|unable)\b|n['’]t\b|नहीं/i;

/** The user wants to look or to know, not to order yet. */
const LOOKING =
  /\?|\b(?:show|list|options?|choices|compare|menu|what|which|how|dikha\w*|batao|kya|kaun\w*)\b|दिखा|बता|क्या|कौन/i;
/** A request to see the choices, as opposed to a question about a dish they want ("can you get me a dosa?"). */
const TO_SEE =
  /\b(?:show|list|options?|choices|compare|menu|dikha\w*|batao|kaun\w*)\b|(?:^|\b(?:tell me|know|see|say|and)) (?:which|what)\b|^(?:which|what)\b|^(?:any|got any|(?:do|have) you|are there|is there)\b.*\?|दिखा|बता|कौन/i;
const TO_ORDER =
  /\b(?:order|add|get|take|pick|choose|send|buy|bring|deliver|swap|replace|mangwa\w*|bhej\w*|chahiye)\b|मंगवा|भेज|चाहिए/i;
export const onlyAsksToSee = (message: string) => TO_SEE.test(message) && !TO_ORDER.test(message);
const IS_LIST = /^\s*(?:[-*•]|\d[.)])\s/m;

/** The reply says that a dish was added, or names one choice and stops there. */
export function meantToAdd(reply: string, message: string) {
  if (DENIES.test(reply) || (onlyAsksToSee(message) && !/\badded\b/i.test(reply))) return false;
  return SAYS_ADDED.test(reply) || !(LOOKING.test(message) || reply.includes('?') || IS_LIST.test(reply));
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
  signal: AbortSignal;
  messageMetadata: (options: { part: any }) => any;
};

/** One forced call of add_to_cart. It passes the same guard as any other call. Its words are not needed. */
export async function* addWhatItSaid({ messageMetadata, signal, messages, ...rest }: Options) {
  const request =
    'Add exactly the dish you just named, in the portions I asked for. If it takes the place of my cart, send replace_cart.';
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
