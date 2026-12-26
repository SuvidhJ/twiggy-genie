'use client';
import { useEffect, useState } from 'react';
import { api } from '../ui/api.ts';
import { type CardDish, DishCard } from './dish-card.tsx';

type Ideas = { why: string; dishes: CardDish[] };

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
      <div className="dishes">
        {ideas.dishes.map(dish => (
          <DishCard key={dish.id} dish={dish} onPick={onPick} />
        ))}
      </div>
    </div>
  );
}
