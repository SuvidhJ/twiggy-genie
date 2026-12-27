'use client';
import { useEffect, useState } from 'react';
import { api } from '../ui/api.ts';

export type LiveItem = {
  line_id: string;
  dish_id: string;
  name: string;
  quantity: number;
  price: number;
  veg_type: string;
  by: string | null;
  shared: boolean;
};
export type LiveOrder = {
  id: string;
  total: number;
  status: string;
  restaurant: string;
  items: { name: string; quantity: number }[];
  /** Null once it is delivered or cancelled. */
  minutes_left: number | null;
  eta_minutes: number;
  prep_minutes: number;
  placed_at: string;
};
export type Live = {
  restaurant: { id: string; name: string } | null;
  items: LiveItem[];
  friends: string[];
  group_open: boolean;
  budget: number | null;
  diet: string;
  avoid: string[];
  /** Named by the user, and on no label. */
  cannot_check: string[];
  orders: LiveOrder[];
};

const LOST_AFTER = 5000;
const TRY_AGAIN = 3000;

/**
 * The cart and orders as the server pushes them, also when Claude or another tab changes them. Null until the
 * first arrives. `isLost` when they may be out of date: no connection for some seconds.
 */
export function useLive() {
  const [live, setLive] = useState<Live | null>(null);
  const [isLost, setLost] = useState(false);
  useEffect(() => {
    let stream: EventSource | null = null;
    let losing: ReturnType<typeof setTimeout> | undefined;
    let trying: ReturnType<typeof setTimeout> | undefined;
    const isWanted = () => document.visibilityState === 'visible' && navigator.onLine;

    const stop = () => {
      stream?.close();
      stream = null;
      clearTimeout(trying);
    };
    const found = () => {
      clearTimeout(losing);
      losing = undefined;
      setLost(false);
    };
    const start = () => {
      stop();
      stream = new EventSource('/api/live');
      stream.onopen = found;
      stream.onmessage = event => setLive(JSON.parse(event.data));
      stream.onerror = () => {
        losing ??= setTimeout(() => setLost(true), LOST_AFTER);
        // After a broken connection the browser tries again by itself. After an error answer, as while a new version
        // starts, it never does.
        if (stream?.readyState !== EventSource.CLOSED) return;
        trying = setTimeout(start, TRY_AGAIN);
        void api('GET', '/api/auth/get-session').then(({ ok, data }) => {
          if (ok && !data?.user) location.replace('/'); // the session has ended: sign in again
        });
      };
    };
    const follow = () => {
      if (!isWanted()) stop();
      else if (!stream) start();
      if (!navigator.onLine) setLost(true);
      else if (!isWanted()) found(); // a hidden page has lost nothing
    };

    follow();
    const events = [
      [document, 'visibilitychange'],
      [window, 'online'],
      [window, 'offline'],
    ] as const;
    for (const [target, name] of events) target.addEventListener(name, follow);
    return () => {
      for (const [target, name] of events) target.removeEventListener(name, follow);
      clearTimeout(losing);
      stop();
    };
  }, []);
  return { live, isLost };
}
