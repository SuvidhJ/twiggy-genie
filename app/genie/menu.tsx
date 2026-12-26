'use client';
import { type FormEvent, useEffect, useState } from 'react';
import { messageOf, rupees, shop } from '../ui/api.ts';
import { VegMark } from './veg-mark.tsx';

type Dish = {
  id: string;
  name: string;
  price: number;
  eta_minutes: number;
  spice_level: number;
  veg_type: string;
  rating: number;
};
type Place = { id: string; name: string; cuisine: string; rating: number; dishes: Dish[] };
type Found = { summary: string; restaurants: Place[]; similar?: Place[] };

type Props = { asked: { query: string }; onAsk: (asked: { query: string }) => void; onClose: () => void };

/** Browse and add without Genie: the shop works even when the model does not. */
export function Menu({ asked, onAsk, onClose }: Props) {
  const [found, setFound] = useState<Found | null>(null);
  const [problem, setProblem] = useState('');
  const [added, setAdded] = useState('');
  /** A dish from another restaurant: adding it would empty the cart, so ask. */
  const [switching, setSwitching] = useState<{ dish: Dish; current: string } | null>(null);

  useEffect(() => {
    let isOld = false;
    void shop('search_restaurants', { query: asked.query, limit: 20 }).then(answer => {
      if (isOld) return; // a newer search is on its way
      const isGood = answer.ok && !answer.data.code;
      setProblem(isGood ? '' : messageOf(answer));
      if (isGood) setFound(answer.data);
    });
    return () => {
      isOld = true;
    };
  }, [asked]);

  async function add(dish: Dish, replace = false) {
    setSwitching(null);
    const answer = await shop('add_to_cart', { dish_id: dish.id, replace_cart: replace });
    if (answer.data?.code === 'DIFFERENT_RESTAURANT') return setSwitching({ dish, current: answer.data.current });
    const isGood = answer.ok && !answer.data.code;
    setProblem(isGood ? '' : messageOf(answer));
    setAdded(isGood ? dish.id : '');
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onAsk({ query: String(new FormData(event.currentTarget).get('query') ?? '') });
  };

  const places = found?.restaurants.length ? found.restaurants : (found?.similar ?? []);
  return (
    <section className="menu" aria-label="Menu">
      <div className="cart-head">
        <h2>Menu</h2>
        <button type="button" className="plain" onClick={onClose}>
          Back to chat
        </button>
      </div>
      <form onSubmit={submit} className="row">
        <label>
          Dish, cuisine or restaurant
          <input name="query" defaultValue={asked.query} placeholder="masala dosa under 200" maxLength={200} />
        </label>
        <button className="primary">Search</button>
      </form>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      {found && (
        <p className="notice" role="status">
          {found.restaurants.length
            ? `Showing ${found.restaurants.reduce((sum, place) => sum + place.dishes.length, 0)} dishes you can have`
            : found.similar?.length
              ? 'We do not have that. These come closest.'
              : 'Nothing fits. Try another dish.'}
        </p>
      )}
      {places.map(place => (
        <div key={place.id}>
          <h3>
            {place.name}{' '}
            <small>
              {place.cuisine}, rated {place.rating}
            </small>
          </h3>
          <ul className="list">
            {place.dishes.map(dish => (
              <li key={dish.id}>
                <span>
                  <VegMark type={dish.veg_type} />
                  {dish.name}
                  <small>
                    {rupees(dish.price)}, {dish.eta_minutes} min, spice {dish.spice_level} of 5
                  </small>
                </span>
                {switching?.dish.id === dish.id ? (
                  <button type="button" onClick={() => add(dish, true)}>
                    Empty the cart from {switching.current} and add
                  </button>
                ) : (
                  <button type="button" onClick={() => add(dish)} aria-label={`Add ${dish.name}`}>
                    {added === dish.id ? 'Added' : 'Add'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
