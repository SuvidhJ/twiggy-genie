// What the page and the evals call: read a chat, send a message, stop a reply, tap Confirm, follow the cart.
import { consumeStream, createUIMessageStreamResponse, generateId } from 'ai';
import { userOf } from '../auth/session.ts';
import { db } from '../db.ts';
import { visitorOf } from '../limits.ts';
import { Problem, readJson } from '../route.ts';
import { addOutcome, loadChat, startReply, waitingCard } from './chat-store.ts';
import { cleanText } from './clean-text.ts';
import { confirmOrder, outcomeMessage } from './confirm.ts';
import { userText } from './facts.ts';
import { isHindi, orderOutcome } from './lines.ts';
import { liveResponse, nudge } from './live.ts';
import { connectAs } from './mcp-client.ts';
import type { Models } from './model.ts';
import { stopReply, streamReply } from './reply.ts';

const LONGEST_MESSAGE = 1000;
const asChatId = (value: unknown) => {
  if (!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(String(value))) throw new Problem(400, 'id must be a UUID.');
  return String(value);
};

/** GET /api/chat, or ?id=... for one chat. */
export async function handleReadChat(request: Request) {
  const userId = await userOf(request, { orToken: true });
  const id = new URL(request.url).searchParams.get('id');
  return Response.json({ chat: await loadChat(userId, id ? asChatId(id) : undefined) });
}

/** POST /api/chat {id, text}. Only the new message is sent: the rest comes from our database, so nobody can rewrite it. */
export async function handleSendMessage(request: Request, models?: Models) {
  const userId = await userOf(request, { orToken: true });
  const body = await readJson(request), chatId = asChatId(body.id);
  const text = cleanText(String(body.text ?? ''));
  if (!text || text.length > LONGEST_MESSAGE) throw new Problem(400, 'Write a message of up to 1,000 characters.');
  const [profile] = await db.query('select from profiles where user_id = $1', [userId]);
  if (!profile) throw new Problem(409, 'Finish your profile first.', 'PROFILE_MISSING');

  const history = await startReply(chatId, userId, { id: generateId(), role: 'user', parts: [{ type: 'text', text }] });
  if (!history) throw new Problem(409, 'One moment, still replying.', 'BUSY');
  return createUIMessageStreamResponse({
    stream: streamReply({ userId, chatId, history, address: visitorOf(request), models }),
    consumeSseStream: consumeStream,  // the reply runs to its end and is saved even if the page is closed
  });
}

/** POST /api/chat/stop {id} */
export async function handleStop(request: Request) {
  const userId = await userOf(request, { orToken: true });
  const chatId = asChatId((await readJson(request)).id);
  if (!await loadChat(userId, chatId)) throw new Problem(404, 'Not found.');
  stopReply(chatId);
  return Response.json({ stopped: true });
}

/** POST /api/order/confirm {id, confirmation_id}. The page may send it again when no answer came: one id orders at most once. */
export async function handleConfirm(request: Request) {
  const userId = await userOf(request, { orToken: true });
  const body = await readJson(request), chatId = asChatId(body.id);
  const chat = await loadChat(userId, chatId);
  if (!chat) throw new Problem(404, 'Not found.');

  const hindi = isHindi(userText(chat.messages)), connection = await connectAs(userId);
  try {
    const outcome = await confirmOrder(connection.call, chatId, String(body.confirmation_id ?? ''), chat.confirm?.step ?? 1);
    if (outcome.code !== 'INTERNAL_ERROR') await addOutcome(chatId, userId, outcomeMessage(outcome, hindi), outcome.order_id);
    nudge(userId);
    return Response.json(
      { status: outcome.status, code: outcome.code, order_id: outcome.order_id, message: orderOutcome(outcome, hindi), confirm: await waitingCard(chatId) },
      { status: outcome.code === 'INTERNAL_ERROR' ? 503 : 200 });
  } finally {
    await connection.close();
  }
}

/** GET /api/live */
export const handleLive = async (request: Request) => liveResponse(await userOf(request, { orToken: true }));
