// One message being answered: who asked, what they wrote, and how to write back.
import { type UIMessageStreamWriter, generateId } from 'ai';
import { isHindi, statusLine } from './lines.ts';
import { type Models, costOf } from './model.ts';
import { userText } from './shown-dishes.ts';
import type { CallTool, GenieMessage, Spent } from './types.ts';

export type Request = {
  userId: string;
  chatId: string;
  /** The whole chat, ending with the new message. */
  history: GenieMessage[];
  /** The caller's network address, for the daily limit. */
  address: string;
  models?: Models;
};
export type Writer = UIMessageStreamWriter<GenieMessage>;
export type Turn = Request & {
  text: string;
  past: GenieMessage[];
  /** The message that says what they want: before their answer about an allergy, that was the one before. */
  wanted: string;
  hindi: boolean;
  writer: Writer;
  call: CallTool;
  isStopped: () => boolean;
  /** Adds up what every model call of this reply costs. */
  messageMetadata: ReturnType<typeof countSpending>;
};

/** A button or a short "ok" says nothing about language, so then the message before it decides. */
export const wantsHindi = (text: string, past: GenieMessage[]) =>
  isHindi(text) || (/^[\x00-\x7f’₹]{1,14}$/.test(text) && isHindi(userText(past)));

export function say({ writer }: Turn, text: string) {
  const id = generateId();
  writer.write({ type: 'text-start', id });
  writer.write({ type: 'text-delta', id, delta: text });
  writer.write({ type: 'text-end', id });
}
/** A call that our code made: shown as a step like the model's own, and the model sees it in its next reply. */
export function showCall({ writer }: Turn, toolName: string, input: object, output: object) {
  const toolCallId = generateId();
  writer.write({ type: 'tool-input-available', toolCallId, toolName, dynamic: true, input });
  writer.write({ type: 'tool-output-available', toolCallId, dynamic: true, output });
}
/** "The first one" can then mean its dishes. */
export const showSearch = (turn: Turn, query: string, output: object) =>
  showCall(turn, 'search_restaurants', { query }, output);
/** Buttons go to the page only. After a reload they come from the database. */
export const show = ({ writer }: Turn, type: 'data-confirm' | 'data-ask', data: any) =>
  writer.write({ type, data, transient: true });
export const readCart = ({ call }: Turn) =>
  call('view_cart').then(
    cart => (cart.code ? null : (cart as any)),
    () => null,
  );
export async function showStatus(turn: Turn) {
  const [cart, order] = await Promise.all([readCart(turn), turn.call('track_order').catch(() => ({}))]);
  turn.writer.write({ type: 'data-status', data: statusLine(cart, order) });
}

/** Adds up what the model calls of one reply cost. It is saved with the message. */
export function countSpending() {
  const spent: Spent = { models: [], steps: 0, input_tokens: 0, cached_tokens: 0, output_tokens: 0, cost: 0 };
  return ({ part }: { part: any }) => {
    if (part.type !== 'finish-step') return undefined;
    const { usage, response } = part;
    if (!spent.models.includes(response.modelId)) spent.models = [...spent.models, response.modelId];
    spent.steps++;
    spent.input_tokens += usage.inputTokens ?? 0;
    spent.cached_tokens += usage.inputTokenDetails?.cacheReadTokens ?? 0;
    spent.output_tokens += usage.outputTokens ?? 0;
    spent.cost += costOf(response.modelId, usage);
    return { ...spent };
  };
}
