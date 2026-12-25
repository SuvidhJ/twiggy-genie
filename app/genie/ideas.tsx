'use client';
import { useEffect, useState } from 'react';
import { api, rupees } from '../ui/api.ts';

type Ideas = { why: string; dishes: { id: string; name: string; price: number; restaurant: string }[] };

/** Three dishes for the weather and the time of day. Shows nothing until they are here, and nothing when they fail. */
export function Ideas({ onPick }: { onPick: (text: string) => void }) {
  const [ideas, setIdeas] = useState<Ideas | null>(null);
  useEffect(() => {
    void api('GET', '/api/ideas').then(({ ok, data }) => {
      if (ok) setIdeas(data);
    });
  }, []);
  if (!ideas?.dishes.length) return null;
  return (
    <div className="ideas">
      <h3>{ideas.why}</h3>
      <div className="starters">
        {ideas.dishes.map(dish => (
          <button key={dish.id} type="button" onClick={() => onPick(`Add ${dish.name} (${dish.id})`)}>
            {dish.name}, {rupees(dish.price)}
            <small>{dish.restaurant}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
