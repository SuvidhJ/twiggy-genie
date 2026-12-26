'use client';
import { type FormEvent, useEffect, useState } from 'react';
import { type Answer, messageOf, shop } from '../ui/api.ts';
import { DishArt } from './dish-art.tsx';
import { type CardDish, factsOf } from './dish-card.tsx';
import type { LiveItem } from './use-live.ts';
import { VegMark } from './veg-mark.tsx';

type Dish = CardDish & { veg_type: string };
type Place = { id: string; name: string; cuisine: string; rating: number; dishes: Dish[] };
type Found = { restaurants: Place[]; similar?: Place[]; hidden?: { allergen: number; diet: number } };
type FullMenu = {
  restaurant: { id: string; name: string; about: string };
  dishes: Dish[];
  blocked_dishes: { id: string; name: string; reason: 'allergen' | 'diet'; allergens: string[] }[];
};

/** Each is one filter of the search tool. */
const LIMITS = {
  'Under ₹200': { max_price: 200 },
  'In 30 minutes': { max_eta_minutes: 30 },
  'Rated 4 and up': { min_rating: 4 },
  Mild: { max_spice: 1 },
  Spicy: { min_spice: 3 },
};
type Limit = keyof typeof LIMITS;
const OPPOSITE: Partial<Record<Limit, Limit>> = { Mild: 'Spicy', Spicy: 'Mild' };

export type Asked = { query: string; cuisine: string; limits: Limit[] };
export const EVERYTHING: Asked = { query: '', cuisine: '', limits: [] };
type Props = {
  asked: Asked;
  onAsk: (asked: Asked) => void;
  onChange: (change: () => Promise<Answer>) => Promise<Answer>;
  onClose: () => void;
  items: LiveItem[];
  avoid: string[];
  /** Those of their city. */
  cuisines: string[];
};

/** Browse and add without Genie: the shop works even when the model does not. */
export function Menu({ asked, onAsk, onChange, onClose, items, avoid, cuisines }: Props) {
  const [found, setFound] = useState<Found | null>(null);
  /** What the list on the page answers. Until it is what was asked, the list is an old one. */
  const [answered, setAnswered] = useState<Asked | null>(null);
  const isLooking = answered !== asked;
  const [full, setFull] = useState<FullMenu | null>(null);
  const [problem, setProblem] = useState('');
  /** A dish from another restaurant: adding it would empty the cart, so ask. */
  const [switching, setSwitching] = useState<{ dish: Dish; current: string } | null>(null);

  useEffect(() => {
    let isOld = false;
    const { query, cuisine, limits } = asked;
    const filters = Object.assign({ query, limit: 20 }, cuisine && { cuisine }, ...limits.map(name => LIMITS[name]));
    void shop('search_restaurants', filters).then(answer => {
      if (isOld) return; // a newer search is on its way
      const isGood = answer.ok && !answer.data.code;
      setProblem(isGood ? '' : messageOf(answer));
      if (isGood) setFound(answer.data);
      setAnswered(asked);
    });
    return () => {
      isOld = true;
    };
  }, [asked]);

  async function add(dish: Dish, replace = false) {
    setSwitching(null);
    const answer = await onChange(() => shop('add_to_cart', { dish_id: dish.id, replace_cart: replace }));
    if (answer.data?.code === 'DIFFERENT_RESTAURANT') return setSwitching({ dish, current: answer.data.current });
    setProblem(answer.ok && !answer.data.code ? '' : messageOf(answer));
  }
  async function openFull(id: string) {
    const answer = await shop('get_menu', { restaurant_id: id });
    const isGood = answer.ok && !answer.data.code;
    setProblem(isGood ? '' : messageOf(answer));
    if (isGood) setFull(answer.data);
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFull(null);
    onAsk({ ...asked, query: String(new FormData(event.currentTarget).get('query') ?? '') });
  };
  const toggle = (name: Limit) => {
    const { limits } = asked;
    const others = limits.filter(other => other !== name && other !== OPPOSITE[name]);
    onAsk({ ...asked, limits: limits.includes(name) ? others : [...others, name] });
  };

  const dishList = (dishes: Dish[]) => (
    <ul className="list">
      {dishes.map(dish => {
        const inCart = items.find(item => item.dish_id === dish.id && !item.by)?.quantity;
        return (
          <li key={dish.id}>
            <span className="menu-dish">
              <DishArt name={dish.name} />
              <span>
                <VegMark type={dish.veg_type} />
                {dish.name}
                <small>{factsOf(dish)}</small>
              </span>
            </span>
            {switching?.dish.id === dish.id ? (
              <button type="button" onClick={() => add(dish, true)}>
                Empty the cart from {switching.current} and add
              </button>
            ) : (
              <button type="button" onClick={() => add(dish)} aria-label={`Add ${dish.name}`}>
                {inCart ? `Added, ${inCart}` : 'Add'}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
  const alert = problem && (
    <p className="problem" role="alert">
      {problem}
    </p>
  );

  if (full)
    return (
      <section className="menu" aria-label="Menu">
        <div className="cart-head">
          <h2>{full.restaurant.name}</h2>
          <button type="button" className="plain" onClick={() => setFull(null)}>
            Back to all dishes
          </button>
        </div>
        {alert}
        <div>{dishList(full.dishes)}</div>
        {full.blocked_dishes.length > 0 && (
          <details className="blocked">
            <summary>{full.blocked_dishes.length} more that you cannot have, and why</summary>
            <ul>
              {full.blocked_dishes.map(({ id, name, reason, allergens }) => (
                <li key={id}>
                  {name}
                  <small>{reason === 'diet' ? 'Not in your diet' : `Contains ${wordsOf(allergens, avoid)}`}</small>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    );

  const places = found?.restaurants.length ? found.restaurants : (found?.similar ?? []);
  return (
    <section className="menu" aria-label="Menu" aria-busy={isLooking}>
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
      <div className="filters" role="group" aria-label="Cuisine">
        {cuisines.map(name => (
          <button
            key={name}
            type="button"
            aria-pressed={asked.cuisine === name}
            onClick={() => onAsk({ ...asked, cuisine: asked.cuisine === name ? '' : name })}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="filters" role="group" aria-label="Limits">
        {(Object.keys(LIMITS) as Limit[]).map(name => (
          <button key={name} type="button" aria-pressed={asked.limits.includes(name)} onClick={() => toggle(name)}>
            {name}
          </button>
        ))}
      </div>
      {alert}
      {found && (
        <p className="notice" role="status">
          {isLooking
            ? 'Looking…'
            : found.restaurants.length
              ? `Showing ${found.restaurants.reduce((sum, place) => sum + place.dishes.length, 0)} dishes you can have.`
              : found.similar?.length
                ? 'We do not have that. These come closest.'
                : 'Nothing fits. Try another dish.'}
          {!isLooking && found.hidden && hiddenLine(found.hidden)}
        </p>
      )}
      {found && !found.restaurants.length && (asked.cuisine || asked.limits.length > 0) && (
        <button type="button" onClick={() => onAsk({ ...EVERYTHING, query: asked.query })}>
          Search without the filters
        </button>
      )}
      {places.map(place => (
        <div key={place.id}>
          <h3>
            {place.name}{' '}
            <small>
              {place.cuisine}, rated {place.rating}
            </small>
          </h3>
          {dishList(place.dishes)}
          <button type="button" className="plain" onClick={() => openFull(place.id)}>
            All dishes of {place.name}
          </button>
        </div>
      ))}
    </section>
  );
}

const hiddenLine = ({ allergen, diet }: { allergen: number; diet: number }) =>
  allergen + diet > 0
    ? ` ${allergen + diet} left out for your ${allergen ? 'allergies' : 'diet'}${allergen && diet ? ' and diet' : ''}.`
    : '';
const wordsOf = (allergens: string[], avoid: string[]) =>
  (allergens.filter(name => avoid.includes(name)).join(' and ') || 'something you avoid').replaceAll('_', ' ');
