'use client';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SavedChat } from '../../src/genie/chat-store.ts';
import type { ConfirmCard, GenieMessage } from '../../src/genie/types.ts';
import { api, messageOf } from '../ui/api.ts';

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** The conversation: messages, the two questions with buttons, and what the user can do. */
export function useGenie(saved: SavedChat | null) {
  const [id] = useState(() => saved?.id ?? crypto.randomUUID());
  const [confirm, setConfirm] = useState<ConfirmCard | null>(saved?.confirm ?? null);
  const [ask, setAsk] = useState<string[] | null>(saved?.ask ?? null);
  const [notice, setNotice] = useState('');
  /** A reply that was still being written when the page was opened. */
  const [finishing, setFinishing] = useState(saved?.busy ?? false);
  const [ordering, setOrdering] = useState(false);
  /** The order was not placed, but only because its total is no longer the one they saw. */
  const [isStale, setStale] = useState(false);

  const transport = useMemo(
    () =>
      new DefaultChatTransport<GenieMessage>({
        api: '/api/chat',
        // Only the new message is sent. The server has the rest.
        prepareSendMessagesRequest: ({ id: chatId, messages }) => ({
          body: {
            id: chatId,
            text: messages
              .at(-1)!
              .parts.map(part => (part.type === 'text' ? part.text : ''))
              .join(''),
          },
        }),
      }),
    [],
  );
  const chat = useChat<GenieMessage>({
    id,
    transport,
    messages: saved?.messages ?? [],
    onData: part => {
      if (part.type === 'data-confirm') setConfirm(part.data);
      if (part.type === 'data-ask') setAsk(part.data);
    },
  });
  const { setMessages, sendMessage, clearError } = chat;
  const isReplying = chat.status === 'submitted' || chat.status === 'streaming';

  const sentHere = useRef(0);
  useEffect(() => {
    sentHere.current = countSent(chat.messages);
  }, [chat.messages]);

  /**
   * Shows what the server has. 'missing': it never got the last message, so that stays on the page and can be sent
   * again. 'away': we could not ask.
   */
  const reload = useCallback(async () => {
    const { ok, data } = await api('GET', `/api/chat?id=${id}`);
    if (!ok) return 'away';
    const messages: GenieMessage[] = data.chat?.messages ?? [];
    if (countSent(messages) < sentHere.current) return 'missing';
    if (!data.chat) return 'shown';
    setMessages(messages);
    setConfirm(data.chat.confirm);
    setAsk(data.chat.ask);
    setFinishing(data.chat.busy);
    return data.chat.busy || messages.at(-1)?.role !== 'user' ? 'shown' : 'unanswered';
  }, [id, setMessages]);

  // The connection broke in the middle of a reply. The server finishes and saves it all the same.
  const { error } = chat;
  useEffect(() => {
    if (error) void reload().then(found => found === 'shown' && clearError());
  }, [error, reload, clearError]);

  useEffect(() => {
    if (!finishing) return;
    const timer = setInterval(reload, 1000);
    return () => clearInterval(timer);
  }, [finishing, reload]);

  const last = chat.messages.at(-1);
  /** The user's message, when no reply to it came. */
  const unanswered =
    last?.role === 'user' && !isReplying && !finishing
      ? last.parts.map(part => (part.type === 'text' ? part.text : '')).join('')
      : '';

  const send = (text: string) => {
    if (isReplying || finishing || !text.trim()) return;
    setNotice('');
    setStale(false);
    clearError();
    if (unanswered) setMessages(messages => messages.slice(0, -1));
    void sendMessage({ text: text.trim() });
  };

  /** The server may have the message although no answer came. Sending it twice could add a dish twice. */
  const sendAgain = async () => {
    const found = await reload();
    if (found === 'away') setNotice('No connection. Try again in a moment.');
    else if (found === 'shown') clearError();
    else send(unanswered);
  };

  /** Asks the server for the total and shows the same card Genie would. */
  const review = async () => {
    setNotice('');
    setStale(false);
    const answer = await api('POST', '/api/order/preview', { id });
    if (answer.ok) setConfirm(answer.data.confirm ?? null);
    if (!answer.data?.confirm) setNotice(answer.data?.message ?? messageOf(answer));
  };

  /** Sends the same id again when no answer comes: the server orders at most once for each id. */
  const placeOrder = async () => {
    if (!confirm) return;
    setOrdering(true);
    setNotice('');
    for (let attempt = 0; attempt < 5; attempt++) {
      const answer = await api('POST', '/api/order/confirm', { id, confirmation_id: confirm.confirmation_id });
      if (answer.ok) {
        setConfirm(answer.data.confirm);
        setStale(['CONFIRMATION_EXPIRED', 'CART_CHANGED'].includes(answer.data.code));
        setOrdering(false);
        return reload();
      }
      if (answer.status && answer.status < 500) {
        setNotice(messageOf(answer));
        return setOrdering(false);
      }
      setNotice('Checking your order. Please keep this page open.');
      await pause(1000 * 2 ** attempt);
    }
    setNotice('We could not reach the server. Press the button again: it cannot order twice.');
    setOrdering(false);
  };

  return {
    messages: chat.messages,
    unanswered,
    isReplying,
    finishing,
    confirm,
    ask,
    notice,
    ordering,
    isStale,
    error: chat.error && problemIn(chat.error),
    send,
    sendAgain,
    review,
    placeOrder,
    keepCart: () => send('no'),
    answerAllergy: (isAllergic: boolean) => {
      setAsk(null);
      send(isAllergic ? "I'm allergic" : "It's fine");
    },
    stop: () => api('POST', '/api/chat/stop', { id }),
  };
}
export type Genie = ReturnType<typeof useGenie>;

const countSent = (messages: GenieMessage[]) => messages.filter(({ role }) => role === 'user').length;

/** The server's plain sentence, when it sent one. */
function problemIn(error: Error) {
  try {
    return JSON.parse(error.message).error as string;
  } catch {
    return 'The connection was lost.';
  }
}
