// Chats live in the database, not in memory: a restart, a second tab or a lost phone signal loses nothing.
import { db } from '../db.ts';
import type { ConfirmCard, GenieMessage } from './types.ts';

// ---------- One reply at a time

const BUSY_FOR = "interval '20 seconds'";
export const RENEW_BUSY_EVERY = 5000;

export const openChat = (chatId: string, userId: string) =>
  db.query('insert into chats (id, user_id) values ($1, $2) on conflict (id) do nothing', [chatId, userId]);

/** Adds the user's message and marks the chat busy. Null when a reply is still running, or the chat is not theirs. */
export async function startReply(
  chatId: string,
  userId: string,
  message: GenieMessage,
): Promise<GenieMessage[] | null> {
  await openChat(chatId, userId);
  const [chat] = await db.query(
    `update chats set busy_until = now() + ${BUSY_FOR}, messages = messages || $3::jsonb, updated_at = now()
    where id = $1 and user_id = $2 and (busy_until is null or busy_until < now()) returning messages`,
    [chatId, userId, JSON.stringify([message])],
  );
  return chat ? chat.messages : null;
}

/**
 * Called while a reply runs. If the app dies, the calls stop and the chat frees itself. One that arrives after the
 * end changes nothing.
 */
export const stayBusy = (chatId: string) =>
  db
    .query(`update chats set busy_until = now() + ${BUSY_FOR} where id = $1 and busy_until is not null`, [chatId])
    .catch(() => {});

/**
 * Matches a chat that already shows this order. A tap and a typed "yes" can arrive together, and the order is told
 * once.
 */
const showing = (orderId?: string) =>
  orderId ? JSON.stringify([{ parts: [{ type: 'data-order', data: { order_id: orderId } }] }]) : null;

/** Saves the reply and frees the chat. */
export function finishReply(chatId: string, reply: GenieMessage | null) {
  const order = reply?.parts.find(part => part.type === 'data-order');
  const withoutOrder = { ...reply, parts: reply?.parts.filter(part => part !== order) };
  return db.query(
    `update chats set messages = messages || case when messages @> $4::jsonb then $3::jsonb else $2::jsonb end,
      busy_until = null, updated_at = now() where id = $1`,
    [
      chatId,
      JSON.stringify(reply ? [reply] : []),
      JSON.stringify(reply ? [withoutOrder] : []),
      showing(order?.data.order_id),
    ],
  );
}

/** Adds the outcome of a tapped Confirm. */
export const addOutcome = (chatId: string, userId: string, message: GenieMessage, orderId?: string) =>
  db.query(
    `update chats set messages = messages || $3::jsonb, updated_at = now()
  where id = $1 and user_id = $2 and not coalesce(messages @> $4::jsonb, false)`,
    [chatId, userId, JSON.stringify([message]), showing(orderId)],
  );

// ---------- Loading

export type SavedChat = {
  id: string;
  messages: GenieMessage[];
  busy: boolean;
  ask: string[] | null;
  confirm: ConfirmCard | null;
};

/** One chat, or the user's newest when no id is given. Null when there is none, or it is not theirs. */
export async function loadChat(userId: string, chatId?: string): Promise<SavedChat | null> {
  const [chat] = await db.query(
    `select id, messages, asking_allergens, coalesce(busy_until > now(), false) as busy from chats
    where user_id = $1 and ($2::uuid is null or id = $2) order by updated_at desc limit 1`,
    [userId, chatId ?? null],
  );
  if (!chat) return null;
  return {
    id: chat.id,
    messages: chat.messages,
    busy: chat.busy,
    ask: chat.asking_allergens.length ? chat.asking_allergens : null,
    confirm: await waitingCard(chat.id),
  };
}

// ---------- The preview that waits for a yes. Its id stays here: the model never sees it.

export const setWaiting = (chatId: string, confirmationId: string | null, step: 1 | 2 = 1) =>
  db.query(
    `update chats set waiting = $2, waiting_step = $3, waiting_expires = now() + interval '10 minutes' where id = $1`,
    [chatId, confirmationId, confirmationId && step],
  );

export const clearWaiting = (chatId: string, confirmationId: string) =>
  db.query('update chats set waiting = null where id = $1 and waiting = $2', [chatId, confirmationId]);

/** Takes the waiting id away. Of several messages at once, only one gets it. */
export async function takeWaiting(chatId: string) {
  const [taken] = await db.query(
    `with old as (select id, waiting, waiting_step from chats
      where id = $1 and waiting is not null and waiting_expires > now() for update)
    update chats set waiting = null from old where chats.id = old.id returning old.waiting as id, old.waiting_step as step`,
    [chatId],
  );
  return taken as { id: string; step: 1 | 2 } | undefined;
}

/** What the user is asked to confirm, as it was previewed. */
export async function waitingCard(chatId: string): Promise<ConfirmCard | null> {
  const [card] = await db.query(
    `select c.waiting as confirmation_id, c.waiting_step as step, r.name as restaurant,
      (select r.city from shoppers s where s.user_id = c.user_id and s.city <> r.city) as other_city, p.total,
      (select jsonb_agg(item || jsonb_build_object('by', g.label) order by at)
        from jsonb_array_elements(p.snapshot->'items') with ordinality as items(item, at)
        left join carts on carts.user_id = c.user_id
        left join guests g on g.cart_id = carts.id and g.seat = (item->>'seat')::int) as items,
      p.snapshot->>'address' as address, (p.snapshot->>'eta_minutes')::int as eta_minutes
    from chats c
    join previews p on p.id_hash = encode(sha256(convert_to(c.waiting, 'UTF8')), 'hex') and p.user_id = c.user_id
    join restaurants r on r.id = p.snapshot->>'restaurant_id'
    where c.id = $1 and c.waiting_expires > now() and p.expires_at > now()`,
    [chatId],
  );
  return (card as ConfirmCard | undefined) ?? null;
}

// ---------- Allergens the user named without saying why

/** `named`: we ask before a dish with one goes in the cart. `asking`: the app is asking about these now. */
export async function allergyState(chatId: string) {
  const [state] = await db.query(
    'select named_allergens as named, asking_allergens as asking from chats where id = $1',
    [chatId],
  );
  return state as { named: string[]; asking: string[] };
}
export const setAllergyState = (chatId: string, named: string[], asking: string[] = []) =>
  db.query('update chats set named_allergens = $2, asking_allergens = $3 where id = $1', [
    chatId,
    [...new Set(named)],
    asking,
  ]);
