'use client';
import { useState } from 'react';
import { api, messageOf, rupees, shop } from '../ui/api.ts';
import { clockIn } from '../ui/when.ts';
import { Journey } from './journey.tsx';
import { STAGES, namesIn, stageName } from './orders.tsx';
import type { Live } from './use-live.ts';

/** Follows one order inside the chat. The server pushes each change. */
export function OrderTracker({ orderId, live }: { orderId: string; live: Live | null }) {
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState('');
  const [fast, setFast] = useState(false);
  const order = live?.orders.find(other => other.id === orderId);
  if (!order) return null; // only the newest five are followed
  const stage = STAGES.findIndex(([status]) => status === order.status);
  const cancelled = order.status === 'CANCELLED';

  async function cancel() {
    setAsking(false);
    const answer = await shop('cancel_order', { order_id: orderId });
    setProblem(answer.ok && !answer.data.code ? '' : messageOf(answer));
  }
  async function speedUp() {
    setFast(true);
    const answer = await api('POST', '/api/order/speed', { order_id: orderId });
    setFast(answer.ok);
    setProblem(answer.ok ? '' : messageOf(answer));
  }

  return (
    <section className="tracker" aria-label={`Order ${orderId}`}>
      <div className="tracker-head">
        <p>
          <strong>{stageName(order.status)}</strong>
          {order.restaurant}
          <small>
            {namesIn(order)}, {rupees(order.total)}
          </small>
        </p>
        {order.minutes_left !== null && (
          <p className="countdown">
            <strong>{order.minutes_left}</strong> min
            <small>around {clockIn(order.minutes_left)}</small>
          </p>
        )}
      </div>
      {!cancelled && <Journey order={order} />}
      {!cancelled && (
        <ol>
          {STAGES.map(([status, label], i) => (
            <li key={status} className={i <= stage ? 'reached' : ''} aria-current={i === stage ? 'step' : undefined}>
              {label}
            </li>
          ))}
        </ol>
      )}
      <div className="row">
        {stage >= 0 && stage < 4 && !fast && (
          <button type="button" onClick={speedUp}>
            Speed up (demo)
          </button>
        )}
        {(stage === 0 || stage === 1) && !asking && (
          <button type="button" onClick={() => setAsking(true)}>
            Cancel order
          </button>
        )}
        {asking && (
          <>
            <span>Cancel this order?</span>
            <button type="button" onClick={cancel}>
              Yes, cancel
            </button>
            <button type="button" onClick={() => setAsking(false)}>
              Keep it
            </button>
          </>
        )}
      </div>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
    </section>
  );
}
