// The user was shown an order and answered with something that is not a plain yes or no: "get it sent", "teen plate
// chahiye", "is it spicy?". A small call of its own reads which of these it is. Large replies got this wrong: they said
// that the order was placed, or that it was now two, and did nothing. Nothing here can place an order.
import { type LanguageModel, type ToolSet, type UIMessageChunk, jsonSchema, streamText, toUIMessageStream } from 'ai';

export type Item = { dish_id: string; name: string; quantity: number };
export type Answer =
  { kind: 'portions'; item: Item; quantity: number } | { kind: 'agrees' } | { kind: 'asks' } | { kind: 'other' };

const READER =
  'A food app showed its user an order and asked: "Say yes to place it, or tell me what to change." You read their ' +
  'answer, in English, Hindi or Hinglish (ek 1, do 2, teen 3, char 4, paanch 5), and call the one tool that fits.';
const NOTHING = jsonSchema<Record<string, never>>({ type: 'object', properties: {} });
const TOOLS = {
  change_portions: {
    description: 'They want another number of portions of a dish that is in the order.',
    inputSchema: jsonSchema({
      type: 'object',
      properties: { dish_id: { type: 'string' }, quantity: { type: 'integer', description: 'The new total' } },
      required: ['dish_id', 'quantity'],
    }),
  },
  agrees: {
    description: 'They accept this order as it is: "get it sent", "भेज दो", "bas itna hi".',
    inputSchema: NOTHING,
  },
  asks: { description: 'They ask a question about it and want no change.', inputSchema: NOTHING },
  other: {
    description:
      'Anything else: another or an extra dish, taking a dish out, a swap, something cheaper or milder, waiting, stopping, another topic.',
    inputSchema: NOTHING,
  },
} satisfies ToolSet;

type Options = {
  model: LanguageModel;
  signal: AbortSignal;
  messageMetadata: (options: { part: any }) => any;
  /** What the call cost, for the message. */
  write: (chunk: UIMessageChunk) => void;
};

/** null when the call failed. */
export async function readAnswer(
  text: string,
  items: Item[],
  { model, signal, messageMetadata, write }: Options,
): Promise<Answer | null> {
  const order = items.map(({ dish_id, name, quantity }) => `${quantity} x ${name}, dish_id ${dish_id}`).join('\n');
  const { stream } = streamText({
    model,
    instructions: READER,
    prompt: `The order:\n${order}\n\nTheir answer: ${JSON.stringify(text.slice(0, 500))}`,
    tools: TOOLS,
    toolChoice: 'required',
    temperature: 0,
    maxOutputTokens: 100,
    maxRetries: 1,
    timeout: 8_000,
    abortSignal: signal,
    onError: ({ error }) => console.error('answer reader:', String((error as any)?.message ?? error).slice(0, 300)),
  });
  let answer: Answer | null = null;
  for await (const chunk of toUIMessageStream({ stream, sendStart: false, messageMetadata })) {
    if (chunk.type === 'message-metadata') write(chunk);
    if (chunk.type === 'tool-input-available') answer ??= answerFrom(chunk.toolName, chunk.input, items);
  }
  return answer;
}

function answerFrom(tool: string, input: any, items: Item[]): Answer | null {
  if (tool === 'agrees' || tool === 'asks' || tool === 'other') return { kind: tool };
  const item = items.find(({ dish_id }) => dish_id === input?.dish_id);
  const quantity = input?.quantity;
  if (tool !== 'change_portions' || !item || !Number.isInteger(quantity) || quantity < 1) return { kind: 'other' };
  return quantity === item.quantity ? { kind: 'other' } : { kind: 'portions', item, quantity };
}
