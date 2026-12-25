// Small models sometimes write "I added the salad", or name their choice, and call nothing. The same happens with an
// answer to the order: "Now it is two", and it is still one. Then one forced call makes the words true.
import {
  type LanguageModel,
  type ModelMessage,
  type ToolChoice,
  type ToolSet,
  type UIMessageChunk,
  jsonSchema,
  streamText,
  toUIMessageStream,
} from 'ai';

const SAYS_ADDED = /\b(?:added|adding|let me add|I(?:['’]ll| will) add|I(?:['’]ve| have) put)\b|जोड़|डाल दि/i;
const DENIES = /\b(?:not|nothing|cannot|unable)\b|n['’]t\b|नहीं/i;

/** The user wants to look or to know, not to order yet. */
const LOOKING =
  /\?|\b(?:show|list|options?|choices|compare|menu|what|which|how|dikha\w*|batao|kya|kaun\w*)\b|दिखा|बता|क्या|कौन/i;
/** A request to see the choices, as opposed to a question about a dish they want ("can you get me a dosa?"). */
const TO_SEE =
  /\b(?:show|list|options?|choices|compare|menu|dikha\w*|batao|kaun\w*)\b|(?:^|\b(?:tell me|know|see|say|and)) (?:which|what)\b|^(?:which|what)\b|^(?:any|got any|(?:do|have) you|are there|is there)\b.*\?|दिखा|बता|कौन/i;
const TO_ORDER = /\b(?:order|add|get|send|buy|bring|deliver|swap|replace|mangwa\w*|bhej\w*|chahiye)\b|मंगवा|भेज|चाहिए/i;
export const onlyAsksToSee = (message: string) => TO_SEE.test(message) && !TO_ORDER.test(message);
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
export const addWhatItSaid = (options: Options) =>
  oneCall(options, 'Add exactly the dish you just named, in the portions I asked for.', {
    type: 'tool',
    toolName: 'add_to_cart',
  });

const LEAVE_IT = {
  description: 'They want to wait, to stop, or talk about something else.',
  inputSchema: jsonSchema<Record<string, never>>({ type: 'object', properties: {} }),
  execute: async () => ({ done: true }),
};

/**
 * The user answered the order they were shown with something that is not a plain yes or no, and the model did nothing
 * about it. One forced choice: change the portions, show the order again as it is, or leave it. None of them orders.
 */
export function answerTheOrder({ tools, ...rest }: Options) {
  const { update_cart, preview_order } = tools;
  return oneCall(
    { ...rest, tools: { update_cart: update_cart!, preview_order: preview_order!, leave_it: LEAVE_IT } },
    'My last message answered the order you showed me. Did I ask for other portions, or to take a dish out? Call ' +
      'update_cart with the new number. Did I agree to the order, or ask something about it? Call preview_order. ' +
      'Otherwise call leave_it.',
    'required',
  );
}

async function* oneCall(
  { messageMetadata, signal, messages, ...rest }: Options,
  request: string,
  toolChoice: ToolChoice<ToolSet>,
) {
  const { stream } = streamText({
    ...rest,
    messages: [...messages, { role: 'user', content: request }],
    toolChoice,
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
