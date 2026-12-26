import Link from 'next/link';
import { rupees } from '../ui/api.ts';
import type { LiveOrder } from './use-live.ts';

export const STAGES = [
  ['PLACED', 'Placed'],
  ['ACCEPTED', 'Accepted'],
  ['PREPARING', 'Cooking'],
  ['OUT_FOR_DELIVERY', 'On the way'],
  ['DELIVERED', 'Delivered'],
] as const;
export const stageName = (status: string) => STAGES.find(([name]) => name === status)?.[1] ?? 'Cancelled';
export const isActive = (order: LiveOrder) => order.minutes_left !== null;
export const namesIn = ({ items }: LiveOrder) => items.map(({ name, quantity }) => `${quantity} x ${name}`).join(', ');

type Props = { orders: LiveOrder[]; busy: boolean; onAgain: (text: string) => void; isGuest: boolean };

/** The newest orders, under the cart: what is on its way, and what they may want again. */
export function Orders({ orders, busy, onAgain, isGuest }: Props) {
  if (!orders.length) return null;
  return (
    <section className="orders" aria-label="Your orders">
      <h3>Your orders</h3>
      <ul>
        {orders.map(order => (
          <li key={order.id}>
            <p>
              <strong>{order.restaurant}</strong>
              <span className={`stage ${isActive(order) ? 'active' : ''}`}>
                {stageName(order.status)}
                {isActive(order) && `, ${order.minutes_left} min`}
              </span>
            </p>
            <small>
              {namesIn(order)}, {rupees(order.total)}
            </small>
            {!isActive(order) && (
              <button type="button" disabled={busy} onClick={() => onAgain(`Order again (${order.id})`)}>
                Order again
              </button>
            )}
          </li>
        ))}
      </ul>
      <p>
        <Link href="/orders">All orders and receipts</Link>
      </p>
      {isGuest && (
        <p>
          <Link href="/profile#account">Keep them: add an email and a password</Link>
        </p>
      )}
    </section>
  );
}
