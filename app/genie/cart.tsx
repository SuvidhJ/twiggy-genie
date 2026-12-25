'use client';
import Link from 'next/link';
import { useState } from 'react';
import { messageOf, rupees, shop } from '../ui/api.ts';
import type { SavedProfile } from '../ui/profile-form.tsx';
import { VegMark } from './veg-mark.tsx';
import type { Live, LiveItem } from './use-live.ts';

type Props = { live: Live | null; profile: SavedProfile; onReview: () => void; onClose: () => void };

export function Cart({ live, profile, onReview, onClose }: Props) {
  const [problem, setProblem] = useState(''), [saving, setSaving] = useState('');
  const items = live?.items ?? [], own = items.filter(item => !item.by);
  const total = (list: LiveItem[]) => list.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const over = live?.budget ? total(own) - live.budget : 0;

  async function setQuantity(item: LiveItem, quantity: number) {
    setSaving(item.dish_id);
    const answer = await shop('update_cart', { dish_id: item.dish_id, quantity });
    setProblem(answer.ok && !answer.data.code ? '' : messageOf(answer));
    setSaving('');
  }

  return (
    <aside className="cart" aria-label="Your cart">
      <div className="cart-head"><h2>Your cart</h2><button type="button" className="plain close" onClick={onClose}>Close</button></div>
      <p className="avoiding"><Link href="/profile">{describe(profile)}</Link></p>
      {!live && <p>Loading…</p>}
      {live && !items.length && <p className="empty">Nothing here yet. Ask Genie, or open the menu.</p>}
      {live?.restaurant && <h3>{live.restaurant.name}</h3>}
      <ul className="list">
        {items.map(item => (
          <li key={item.dish_id + (item.by ?? '') + item.shared}>
            <span><VegMark type={item.veg_type} />{item.name}
              <small>{rupees(item.price)}{item.by && `, added by ${item.by}`}{item.shared && ', to share'}</small></span>
            {item.by ? <span>x {item.quantity}</span> : (
              <span className="stepper">
                <button type="button" disabled={saving === item.dish_id} aria-label={`One less ${item.name}`} onClick={() => setQuantity(item, item.quantity - 1)}>−</button>
                <span aria-live="polite">{item.quantity}</span>
                <button type="button" disabled={saving === item.dish_id} aria-label={`One more ${item.name}`} onClick={() => setQuantity(item, item.quantity + 1)}>+</button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {problem && <p className="problem" role="alert">{problem}</p>}
      {items.length > 0 && (
        <div className="sum">
          <p className="total"><span>Total</span><span>{rupees(total(items))}</span></p>
          {over > 0 && <p className="over">{rupees(over)} over your usual {rupees(live!.budget!)}</p>}
          <button type="button" className="primary" onClick={onReview}>Review order</button>
        </div>
      )}
    </aside>
  );
}

const DIET: Record<string, string> = { veg: 'Vegetarian', jain: 'Jain', eggetarian: 'Eggetarian', nonveg: 'Eats everything' };
function describe({ diet, allergens, chat_allergens, unverified_allergens }: SavedProfile) {
  const avoid = [...new Set([...allergens, ...chat_allergens, ...unverified_allergens])].map(name => name.replace('_', ' '));
  return `${DIET[diet]}${avoid.length ? `, no ${avoid.join(', ')}` : ''}`;
}
