'use client';
import type { ConfirmCard as Card } from '../../src/genie/types.ts';
import { rupees } from '../ui/api.ts';

/** The preview: everything the order will be, before anything is placed. */
export function ConfirmCard({
  card,
  ordering,
  onYes,
  onNo,
}: {
  card: Card;
  ordering: boolean;
  onYes: () => void;
  onNo: () => void;
}) {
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
      <p>
        Arrives in about {card.eta_minutes} minutes at {card.address}
      </p>
      <div className="row">
        <button type="button" className="primary" disabled={ordering} onClick={onYes}>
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
    </section>
  );
}
