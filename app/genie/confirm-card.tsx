'use client';
import { type FormEvent, useState } from 'react';
import type { ConfirmCard as Card } from '../../src/genie/types.ts';
import { api, messageOf, rupees } from '../ui/api.ts';
import { Icon } from '../ui/icons.tsx';
import { overBudget } from '../ui/money.ts';
import { clockIn } from '../ui/when.ts';
import { DishArt } from './dish-art.tsx';

type Props = {
  card: Card;
  budget: number | null | undefined;
  /** "Vegetarian, no peanut" */
  checked: string | undefined;
  /** What the labels leave open. */
  note: string | undefined;
  ordering: boolean;
  /** The cart is changing under it. */
  waiting: boolean;
  onYes: () => void;
  onNo: () => void;
  /** The order must be shown again: it holds the address. */
  onMoved: () => Promise<void>;
};

/** The preview: everything the order will be, before anything is placed. */
export function ConfirmCard({ card, budget, checked, note, ordering, waiting, onYes, onNo, onMoved }: Props) {
  const [isMoving, setMoving] = useState(false);
  const [clock] = useState(() => clockIn(card.eta_minutes)); // as it was when the card came
  const over = overBudget(card.items, budget);
  return (
    <section className="ticket" aria-label="Confirm your order">
      <div className="ticket-head">
        <h2 tabIndex={-1}>{card.step === 2 ? 'This is a large order. Are you sure?' : 'Ready to order?'}</h2>
        <p>{card.restaurant}</p>
      </div>
      <ul>
        {card.items.map((item, i) => (
          <li key={i}>
            <DishArt name={item.name} />
            <span>
              {item.quantity} x {item.name}
              {item.by && <small> for {item.by}</small>}
            </span>
            <span>{rupees(item.price * item.quantity)}</span>
          </li>
        ))}
        <li className="total">
          <span>Total, paid on delivery</span>
          <span>{rupees(card.total)}</span>
        </li>
      </ul>
      {over > 0 && (
        <p className="over">
          {rupees(over)} over your usual {rupees(budget!)}
        </p>
      )}
      {card.other_city && <p className="over">This restaurant is in {card.other_city}, not in your city.</p>}
      <dl className="delivery">
        <div>
          <dt>
            <Icon name="clock" />
            Arrives
          </dt>
          <dd>
            in about {card.eta_minutes} minutes, around {clock}
          </dd>
        </div>
        <div>
          <dt>
            <Icon name="pin" />
            To
          </dt>
          <dd>
            {card.address}{' '}
            {!isMoving && card.step === 1 && (
              <button type="button" className="plain" disabled={ordering} onClick={() => setMoving(true)}>
                {card.address.startsWith('Default address') ? 'Add your address' : 'Change address'}
              </button>
            )}
          </dd>
        </div>
        {checked && (
          <div>
            <dt>
              <Icon name="shield" />
              Checked
            </dt>
            <dd>
              {checked}
              {note && <small> {note}</small>}
            </dd>
          </div>
        )}
      </dl>
      {isMoving ? (
        <Address onCancel={() => setMoving(false)} onSaved={onMoved} />
      ) : (
        <div className="row">
          <button type="button" className="primary" disabled={ordering || waiting} onClick={onYes}>
            {ordering
              ? 'Placing your order…'
              : card.step === 2
                ? `Yes, place it for ${rupees(card.total)}`
                : `Place order, ${rupees(card.total)}`}
          </button>
          <button type="button" disabled={ordering} onClick={onNo}>
            Not now
          </button>
        </div>
      )}
    </section>
  );
}

/** Visitors who only try Genie have no address yet. The order waits until it is saved or left as it was. */
function Address({ onSaved, onCancel }: { onSaved: () => Promise<void>; onCancel: () => void }) {
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const answer = await api('PATCH', '/api/profile', Object.fromEntries(new FormData(event.currentTarget)));
    // A new card replaces this one, unless the new total could not be fetched.
    if (answer.ok) await onSaved();
    else setProblem(messageOf(answer));
    setSaving(false);
  }
  return (
    <form className="stack" onSubmit={save}>
      <label>
        Deliver to
        <input
          name="address"
          required
          maxLength={200}
          autoComplete="street-address"
          placeholder="Flat, building, street"
        />
      </label>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <div className="row">
        <button className="primary" disabled={saving}>
          {saving ? 'Saving…' : 'Use this address'}
        </button>
        <button type="button" disabled={saving} onClick={onCancel}>
          Keep the old one
        </button>
      </div>
    </form>
  );
}
