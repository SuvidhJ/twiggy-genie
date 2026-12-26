'use client';
import { type FormEvent, useState } from 'react';
import type { ConfirmCard as Card } from '../../src/genie/types.ts';
import { api, messageOf, rupees } from '../ui/api.ts';

type Props = {
  card: Card;
  ordering: boolean;
  /** The cart is changing under it. */
  waiting: boolean;
  onYes: () => void;
  onNo: () => void;
  /** The order must be shown again: it holds the address. */
  onMoved: () => Promise<void>;
};

/** The preview: everything the order will be, before anything is placed. */
export function ConfirmCard({ card, ordering, waiting, onYes, onNo, onMoved }: Props) {
  const [isMoving, setMoving] = useState(false);
  return (
    <section className="ticket" aria-label="Confirm your order">
      <h2>{card.step === 2 ? 'This is a large order. Are you sure?' : 'Ready to order?'}</h2>
      <p>{card.restaurant}</p>
      <ul>
        {card.items.map((item, i) => (
          <li key={i}>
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
      <dl className="delivery">
        <div>
          <dt>Arrives</dt>
          <dd>in about {card.eta_minutes} minutes</dd>
        </div>
        <div>
          <dt>To</dt>
          <dd>
            {card.address}{' '}
            {!isMoving && card.step === 1 && (
              <button type="button" className="plain" disabled={ordering} onClick={() => setMoving(true)}>
                {card.address.startsWith('Default address') ? 'Add your address' : 'Change address'}
              </button>
            )}
          </dd>
        </div>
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
    if (answer.ok) return onSaved();
    setProblem(messageOf(answer));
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
