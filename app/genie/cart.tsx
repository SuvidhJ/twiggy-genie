'use client';
import Link from 'next/link';
import { useState } from 'react';
import { type Answer, api, messageOf, rupees, shop } from '../ui/api.ts';
import { overBudget } from '../ui/money.ts';
import { Friends } from './friends.tsx';
import { Orders } from './orders.tsx';
import { VegMark } from './veg-mark.tsx';
import type { Live, LiveItem } from './use-live.ts';

type Props = {
  live: Live | null;
  busy: boolean;
  /** Runs a change to the cart. An order card that is open follows it. */
  onChange: (change: () => Promise<Answer>) => Promise<Answer>;
  onReview: () => void;
  onBrowse: () => void;
  onAgain: (text: string) => void;
  onClose: () => void;
  isGuest: boolean;
};

export function Cart({ live, busy, onChange, onReview, onBrowse, onAgain, onClose, isGuest }: Props) {
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState('');
  const items = live?.items ?? [];
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const over = overBudget(items, live?.budget);

  async function change(item: LiveItem, send: () => Promise<Answer>) {
    setSaving(item.line_id);
    const answer = await onChange(send);
    setProblem(answer.ok && !answer.data.code ? '' : messageOf(answer));
    setSaving('');
  }
  const setQuantity = (item: LiveItem, quantity: number) =>
    change(item, () => shop('update_cart', { dish_id: item.dish_id, quantity }));
  const share = (item: LiveItem) =>
    change(item, () => api('POST', '/api/group', { action: 'share', dish_id: item.dish_id, shared: !item.shared }));
  const remove = (item: LiveItem) =>
    change(item, () => api('POST', '/api/group', { action: 'remove', line_id: item.line_id }));

  return (
    <aside className="cart" aria-label="Your cart">
      <div className="cart-head">
        <h2 tabIndex={-1}>Your cart</h2>
        <button type="button" className="plain close" onClick={onClose}>
          Close
        </button>
      </div>
      {live ? (
        <p className="avoiding">
          <Link href="/profile">{describe(live)}</Link>
        </p>
      ) : (
        <p>Loading…</p>
      )}
      {live && !items.length && (
        <div className="empty">
          <p>Nothing here yet. Ask Genie, or look around.</p>
          <button type="button" onClick={onBrowse}>
            Browse dishes
          </button>
        </div>
      )}
      {live?.restaurant && <h3>{live.restaurant.name}</h3>}
      <ul className="list">
        {items.map(item => (
          <li key={item.line_id}>
            <span>
              <VegMark type={item.veg_type} />
              {item.name}
              <small>
                {rupees(item.price)}
                {item.by && ` x ${item.quantity}, added by ${item.by}`}
                {item.shared && ', to share'}
                {live?.group_open && !item.by && (
                  <button type="button" className="plain" onClick={() => share(item)}>
                    {item.shared ? 'Stop sharing' : 'Share with everyone'}
                  </button>
                )}
              </small>
            </span>
            {item.by ? (
              <button
                type="button"
                aria-label={`Remove ${item.name}, added by ${item.by}`}
                onClick={() => remove(item)}
              >
                Remove
              </button>
            ) : (
              <span className="stepper">
                <button
                  type="button"
                  disabled={saving === item.line_id}
                  aria-label={`One less ${item.name}`}
                  onClick={() => setQuantity(item, item.quantity - 1)}
                >
                  −
                </button>
                <span aria-live="polite">{item.quantity}</span>
                <button
                  type="button"
                  disabled={saving === item.line_id}
                  aria-label={`One more ${item.name}`}
                  onClick={() => setQuantity(item, item.quantity + 1)}
                >
                  +
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      {items.length > 0 && (
        <div className="sum">
          <p className="total">
            <span>Total</span>
            <span>{rupees(total)}</span>
          </p>
          {over > 0 && (
            <p className="over">
              {rupees(over)} over your usual {rupees(live!.budget!)}
            </p>
          )}
          <button type="button" className="primary" onClick={onReview}>
            Review order
          </button>
        </div>
      )}
      {live && <Friends live={live} />}
      {live && <Orders orders={live.orders} busy={busy} onAgain={onAgain} isGuest={isGuest} />}
    </aside>
  );
}

const DIET: Record<string, string> = {
  veg: 'Vegetarian',
  jain: 'Jain',
  eggetarian: 'Eggetarian',
  nonveg: 'Eats everything',
};
const describe = ({ diet, avoid }: Live) =>
  `${DIET[diet]}${avoid.length ? `, no ${avoid.join(', ').replaceAll('_', ' ')}` : ''}`;
