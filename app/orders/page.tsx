'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { DishArt } from '../genie/dish-art.tsx';
import { stageName } from '../genie/orders.tsx';
import { messageOf, rupees, shop } from '../ui/api.ts';
import { Icon } from '../ui/icons.tsx';
import { Nav } from '../ui/nav.tsx';
import { dayAndTime } from '../ui/when.ts';

type Order = {
  order_id: string;
  status: string;
  total: number;
  placed_at: string;
  restaurant: { id: string; name: string };
  items: { dish_id: string; name: string; quantity: number; price: number; added_by?: string }[];
};
const isOver = (status: string) => status === 'DELIVERED' || status === 'CANCELLED';
const MOST = 20; // what the history gives at most

/** Every order with what it cost, to look up or to have again. */
export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [problem, setProblem] = useState('');

  const load = useCallback(async () => {
    const answer = await shop('get_order_history', { limit: MOST });
    if (answer.status === 401) return router.replace('/');
    if (answer.data?.code === 'PROFILE_MISSING') return router.replace('/profile');
    setProblem(answer.ok ? '' : messageOf(answer));
    if (answer.ok) setOrders(answer.data.orders);
  }, [router]);
  useEffect(() => {
    void load();
  }, [load]);

  /** Genie adds it, so that it is checked against today's prices, diet and allergies. */
  const again = (id: string) => {
    sessionStorage.setItem('craving', `Order again (${id})`);
    router.push('/genie');
  };

  return (
    <div className="with-rail">
      <Nav current="orders" />
      <main className="page">
        <h1>Your orders</h1>
        {problem && (
          <p className="problem" role="alert">
            {problem}{' '}
            <button type="button" onClick={load}>
              Try again
            </button>
          </p>
        )}
        {!orders && !problem && <p>Loading…</p>}
        {orders?.length === 0 && (
          <div className="empty">
            <Icon name="receipt" />
            <p>You have not ordered yet.</p>
            <Link href="/genie" className="button">
              Ask Genie for something
            </Link>
          </div>
        )}
        {orders?.map(order => (
          <section key={order.order_id} className="card receipt" aria-label={`Order from ${order.restaurant.name}`}>
            <div className="receipt-head">
              <h2>{order.restaurant.name}</h2>
              <span className={`stage ${isOver(order.status) ? '' : 'active'}`}>{stageName(order.status)}</span>
            </div>
            <small>
              {dayAndTime(order.placed_at)} · {order.order_id}
            </small>
            <ul>
              {order.items.map((item, i) => (
                <li key={i}>
                  <DishArt name={item.name} />
                  <span>
                    {item.quantity} x {item.name}
                    {item.added_by && <small> for {item.added_by}</small>}
                  </span>
                  <span>{rupees(item.price * item.quantity)}</span>
                </li>
              ))}
              <li className="total">
                <span>{order.status === 'CANCELLED' ? 'Cancelled, nothing to pay' : 'Total, paid on delivery'}</span>
                <span>{rupees(order.total)}</span>
              </li>
            </ul>
            {isOver(order.status) ? (
              <button type="button" onClick={() => again(order.order_id)}>
                Order again
              </button>
            ) : (
              <Link href="/genie">Follow it in the chat</Link>
            )}
          </section>
        ))}
        {orders?.length === MOST && <p>These are your newest {MOST} orders.</p>}
      </main>
    </div>
  );
}
