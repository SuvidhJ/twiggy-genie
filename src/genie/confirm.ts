// The yes. Whether typed or tapped, it ends here, and here is the only place where Genie orders anything.
import { randomUUID } from 'node:crypto';
import { clearWaiting, setWaiting } from './chat-store.ts';
import { orderOutcome, placedLine } from './lines.ts';
import type { CallTool, GenieMessage } from './types.ts';

/** Places the order through the same MCP tool as everyone else, and leaves the chat waiting for the right next step. */
export async function confirmOrder(call: CallTool, chatId: string, confirmationId: string, step: 1 | 2) {
  const place = () =>
    call('place_order', { confirmation_id: confirmationId }).catch(() => ({ code: 'INTERNAL_ERROR' }));
  let outcome: Record<string, any> = await place();
  if (outcome.code === 'INTERNAL_ERROR') outcome = await place(); // safe: an id orders at most once
  if (outcome.code === 'ALREADY_USED' && outcome.order_id) {
    const order = await call('track_order', { order_id: outcome.order_id });
    outcome = { status: 'PLACED', order_id: outcome.order_id, total: order.total, eta_minutes: order.eta_minutes };
  }

  if (outcome.code === 'INTERNAL_ERROR')
    await setWaiting(chatId, confirmationId, step); // we do not know: let them say yes again
  else if (outcome.code === 'SECOND_CONFIRMATION_REQUIRED') await setWaiting(chatId, outcome.confirmation_id, 2);
  else if (outcome.status === 'PLACED') await setWaiting(chatId, null);
  else await clearWaiting(chatId, confirmationId); // an old card must not take a newer one away
  return outcome;
}

/** What the chat shows for it: the step in the trace, the sentence, and live progress when it was placed. */
export const confirmParts = (outcome: Record<string, any>, hindi: boolean): GenieMessage['parts'] => [
  { type: 'data-step', data: { tool: 'place_order', outcome: outcome.status ?? outcome.code } },
  { type: 'text', text: orderOutcome(outcome, hindi) },
  ...(outcome.status === 'PLACED'
    ? [
        { type: 'data-order' as const, data: { order_id: outcome.order_id as string } },
        { type: 'data-status' as const, data: placedLine(outcome.total, outcome.eta_minutes) },
      ]
    : []),
];

export const outcomeMessage = (outcome: Record<string, any>, hindi: boolean): GenieMessage => ({
  id: randomUUID(),
  role: 'assistant',
  parts: confirmParts(outcome, hindi),
});
