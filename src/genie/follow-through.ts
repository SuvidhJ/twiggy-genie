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

const SAYS_ADDED =
  /\b(?:added|adding|(?:let me|I(?:['’]ll| will)) (?:add|swap|switch|put)|I(?:['’]ve| have) put)\b|जोड़|डाल दि/i;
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
  if (DENIES.test(reply) || (onlyAsksToSee(message) && !/\badded\b/i.test(reply))) return false;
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
  oneCall(
    options,
    'Add exactly the dish you just named, in the portions I asked for. If it takes the place of my cart, send replace_cart.',
    {
      type: 'tool',
      toolName: 'add_to_cart',
    },
  );

const NOTHING = jsonSchema<Record<string, never>>({ type: 'object', properties: {} });
const READER =
  'A food app showed its user an order and asked: "Say yes to place it, or tell me what to change." You read their ' +
  'answer, in English, Hindi or Hinglish (ek 1, do 2, teen 3, char 4, paanch 5), and call the one tool that fits. ' +
  'No tool places the order.';

type Item = { dish_id: string; name: string; quantity: number };

/**
 * The user answered the order they were shown with something that is not a plain yes or no, and the model did nothing
 * about it. A small call of its own reads the answer: change the portions, show the order again, or leave it. It sees
 * nothing of what the model said, which may be wrong ("it is placed"). None of the three orders anything.
 */
export function answerTheOrder({ tools, ...rest }: Options, items: Item[], answer: string) {
  const order = items.map(({ dish_id, name, quantity }) => `${quantity} x ${name}, dish_id ${dish_id}`).join('\n');
  return oneCall(
    {
      ...rest,
      instructions: READER,
      messages: [],
      tools: {
        update_cart: {
          description: 'They want another number of portions, or none.',
          inputSchema: jsonSchema({
            type: 'object',
            properties: {
              dish_id: { type: 'string' },
              quantity: { type: 'integer', description: 'The new total. 0 takes the dish out' },
            },
            required: ['dish_id', 'quantity'],
          }),
          execute: tools.update_cart!.execute!,
        },
        preview_order: {
          description:
            'Any kind of agreement ("get it sent", "भेज दो", "bas itna hi", "yes, do that"), or a question about the order.',
          inputSchema: NOTHING,
          execute: tools.preview_order!.execute!,
        },
        leave_it: {
          description: 'They want to wait, to stop or to cancel, or talk about something else. Never for an agreement.',
          inputSchema: NOTHING,
          execute: async () => ({ done: true }),
        },
      },
    },
    `The order:\n${order}\n\nTheir answer: ${JSON.stringify(answer)}`,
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
