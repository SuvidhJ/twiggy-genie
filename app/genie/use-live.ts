'use client';
import { useEffect, useState } from 'react';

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
  orders: LiveOrder[];
};

/**
 * The cart and orders as the server pushes them, also when Claude or another tab changes them. Null until the
 * first arrives.
 */
export function useLive() {
  const [live, setLive] = useState<Live | null>(null);
  useEffect(() => {
    let stream: EventSource | null = null;
    const follow = () => {
      if (document.visibilityState === 'hidden') {
        stream?.close();
        stream = null;
      } else if (!stream) {
        stream = new EventSource('/api/live'); // it reconnects by itself
        stream.onmessage = event => setLive(JSON.parse(event.data));
      }
    };
    follow();
    document.addEventListener('visibilitychange', follow);
    return () => {
      document.removeEventListener('visibilitychange', follow);
      stream?.close();
    };
  }, []);
  return live;
}
