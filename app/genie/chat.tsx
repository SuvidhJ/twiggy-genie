'use client';
import { useEffect, useRef } from 'react';
import { dishesNamedBy } from '../../src/genie/shown-dishes.ts';
import type { ConfirmCard as Card, GenieMessage } from '../../src/genie/types.ts';
import { rupees } from '../ui/api.ts';
import { Icon } from '../ui/icons.tsx';
import type { SavedProfile } from '../ui/profile-form.tsx';
import { Composer } from './composer.tsx';
import { ConfirmCard } from './confirm-card.tsx';
import { DishArt } from './dish-art.tsx';
import { DishCard, withDetails } from './dish-card.tsx';
import { Ideas } from './ideas.tsx';
import { Message } from './message.tsx';
import { namesIn } from './orders.tsx';
import { describe, labelNote } from './person.ts';
import { startersFor } from './starters.ts';
import type { Genie } from './use-genie.ts';
import type { Live } from './use-live.ts';

type Props = {
  genie: Genie;
  live: Live | null;
  /** No connection: the cart and the tracker may be out of date. */
  isLost: boolean;
  profile: SavedProfile;
  /** The user is changing the cart, and the order card is about to follow. */
  isChanging: boolean;
};

export function Chat({ genie, live, isLost, profile, isChanging }: Props) {
  const { messages, isReplying, finishing, confirm, ask, notice, error, unanswered, send } = genie;
  const busy = isReplying || finishing;
  const last = messages.at(-1);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [messages, confirm, ask, notice, busy]);
  const isOpen = last?.role === 'assistant' && !busy && !confirm && !ask;
  const dishes = isOpen ? withDetails(last, dishesNamedBy(last)) : [];
  const past = live?.orders.find(order => order.status === 'DELIVERED');
  const blockedTap = isOpen ? tapForAnotherRestaurant(messages) : undefined;

  return (
    <div className="chat">
      <div className="log" role="log" aria-live="off" tabIndex={0} aria-label="Conversation">
        {messages.length === 0 && (
          <section className="welcome">
            <h2>What shall we eat?</h2>
            <p>Tell me in English, Hindi or Hinglish. I check every dish against your diet and allergies.</p>
            <div className="starters">
              {startersFor(profile, live?.orders.some(order => order.status !== 'CANCELLED') ?? false).map(text => (
                <button key={text} type="button" onClick={() => send(text)}>
                  <Icon name="chat" />
                  {text}
                </button>
              ))}
            </div>
            {past && (
              <button type="button" className="past" onClick={() => send(`Order again (${past.id})`)}>
                <DishArt name={past.items[0]!.name} />
                <span>
                  <strong>{past.restaurant}</strong>
                  <small>
                    {namesIn(past)}, {rupees(past.total)}
                  </small>
                </span>
                <span className="dish-add">Order again</span>
              </button>
            )}
            <Ideas onPick={send} />
          </section>
        )}
        {messages.map((message, i) => (
          <Message
            key={message.id}
            message={message}
            live={live}
            isRunning={isReplying && i === messages.length - 1}
            isSettled={message !== last || (!busy && Boolean(confirm))}
            onPick={isOpen && message === last ? send : undefined}
          />
        ))}
        {busy && last?.role === 'user' && <p className="thinking">Genie is thinking</p>}
        {finishing && last?.role !== 'user' && <p className="thinking">Still finishing your last reply</p>}

        {dishes.length > 0 && (
          <div className="dishes">
            {dishes.map(dish => (
              <DishCard key={dish.id} dish={dish} onPick={send} />
            ))}
          </div>
        )}
        {blockedTap && (
          <div className="starters">
            <button type="button" className="primary" onClick={() => send(`${blockedTap} instead of my cart`)}>
              Empty the cart and add it
            </button>
            <button type="button" onClick={genie.review}>
              Keep my cart
            </button>
          </div>
        )}
        {!busy && ask && (
          <div className="starters">
            <button type="button" onClick={() => genie.answerAllergy(true)}>
              I'm allergic
            </button>
            <button type="button" onClick={() => genie.answerAllergy(false)}>
              It's fine
            </button>
          </div>
        )}
        {!busy &&
          confirm &&
          (isOutdated(confirm, live) && !genie.ordering && !isChanging ? (
            <div className="notice">
              <p>The cart has changed since you saw the total.</p>
              <button type="button" onClick={genie.review}>
                Review order
              </button>
            </div>
          ) : (
            <ConfirmCard
              key={confirm.confirmation_id}
              card={confirm}
              budget={live?.budget}
              checked={live ? describe(live) : undefined}
              note={live ? labelNote(live) : undefined}
              ordering={genie.ordering}
              waiting={isChanging}
              onYes={genie.placeOrder}
              onNo={genie.keepCart}
              onMoved={genie.review}
            />
          ))}
        {genie.isStale && !busy && !confirm && (
          <div className="starters">
            <button type="button" className="primary" onClick={genie.review}>
              Show the new total
            </button>
          </div>
        )}
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        {unanswered && (
          <div className="starters">
            {!error && <p>That reply was cut off.</p>}
            <button type="button" onClick={genie.sendAgain}>
              Send again
            </button>
          </div>
        )}
        <div ref={end} />
      </div>
      {isLost && (
        <p className="lost" role="status">
          No connection. Reconnecting…
        </p>
      )}
      <LastReply genie={genie} />
      <Composer
        busy={busy}
        isReplying={isReplying}
        placeholder={confirm ? 'Say yes, or change it' : 'What would you like?'}
        onSend={send}
        onStop={genie.stop}
        spoken={busy ? '' : spokenLine(last)}
      />
    </div>
  );
}

/**
 * The server would refuse such an order anyway; this saves the user the tap. An empty cart may mean that another tab
 * placed this order: then the tap shows it.
 */
function isOutdated(card: Card, live: Live | null) {
  const tally = (items: { quantity: number; price: number }[]) =>
    items
      .map(item => `${item.quantity} x ${item.price}`)
      .toSorted()
      .join();
  return live !== null && live.items.length > 0 && tally(card.items) !== tally(live.items);
}

/** The dish or order they tapped, when the last reply could not add it to a cart from somewhere else. */
function tapForAnotherRestaurant(messages: GenieMessage[]) {
  const refused = messages
    .at(-1)!
    .parts.find(
      part =>
        part.type === 'dynamic-tool' &&
        part.state === 'output-available' &&
        (part.output as { code?: string })?.code === 'DIFFERENT_RESTAURANT',
    );
  const id = refused && 'input' in refused && (refused.input as { dish_id?: string })?.dish_id;
  if (!id) return;
  const said = messages
    .filter(({ role }) => role === 'user')
    .map(({ parts }) => (parts[0] as { text?: string }).text ?? '');
  const last = said.at(-1)!;
  if (/^Order again \(ord_[\da-f]+\)$/.test(last)) return last;
  // An answer about an allergy may have come after the tap.
  return said.slice(-2).findLast(text => text.startsWith('Add ') && text.endsWith(` (${id})`));
}

type Last = Genie['messages'][number] | undefined;
const spokenLine = (message: Last) =>
  message?.role === 'assistant'
    ? message.parts
        .filter(part => part.type === 'text')
        .map(part => part.text)
        .join(' ')
    : '';

/** Read out by screen readers once per finished reply, not word by word. */
const LastReply = ({ genie: { messages, isReplying } }: { genie: Genie }) => (
  <p className="unseen" aria-live="polite">
    {isReplying ? '' : spokenLine(messages.at(-1))}
  </p>
);
