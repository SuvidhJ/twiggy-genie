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

const SAYS_ADDED = /\b(?:added|adding|let me add|I(?:['’]ll| will) add|I(?:['’]ve| have) put)\b|जोड़|डाल दि/i;
const DENIES = /\b(?:not|nothing|cannot|unable)\b|n['’]t\b|नहीं/i;

/** The user wants to look or to know, not to order yet. */
const LOOKING =
  /\?|\b(?:show|list|options?|choices|compare|menu|what|which|how|dikha\w*|batao|kya|kaun\w*)\b|दिखा|बता|क्या|कौन/i;
const IS_LIST = /^\s*(?:[-*•]|\d[.)])\s/m;

/** The reply says that a dish was added, or names one choice and stops there. */
export function meantToAdd(reply: string, message: string) {
  if (DENIES.test(reply)) return false;
  return SAYS_ADDED.test(reply) || !(LOOKING.test(message) || reply.includes('?') || IS_LIST.test(reply));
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
  const { stream } = streamText({
    ...rest,
    messages: [
      ...messages,
      { role: 'user', content: 'Add exactly the dish you just named, in the portions I asked for.' },
    ],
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
