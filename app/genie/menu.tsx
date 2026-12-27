'use client';
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { type Answer, messageOf, shop } from '../ui/api.ts';
import { Icon } from '../ui/icons.tsx';
import { Stepper } from '../ui/stepper.tsx';
import { type CardDish, DishFace } from './dish-card.tsx';
import type { LiveItem } from './use-live.ts';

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
const ORDER = { '': 'Best rated', cheapest: 'Cheapest', fastest: 'Fastest' };
const OPPOSITE: Partial<Record<Limit, Limit>> = { Mild: 'Spicy', Spicy: 'Mild' };

export type Asked = { query: string; cuisine: string; limits: Limit[]; sort: string };
export const EVERYTHING: Asked = { query: '', cuisine: '', limits: [], sort: '' };
type Props = {
  asked: Asked;
  onAsk: (asked: Asked) => void;
  onChange: (change: () => Promise<Answer>) => Promise<Answer>;
  /** The restaurant whose whole menu is open, or ''. */
  at: string;
  onOpen: (restaurantId: string) => void;
  /** One step back: to all dishes, or to the chat. */
  onClose: () => void;
  onLeave: () => void;
  /** The cart is changing: a second tap would count from the old number. */
  waiting: boolean;
  items: LiveItem[];
  avoid: string[];
  /** Those of their city. */
  cuisines: string[];
};

/** Browse and add without Genie: the shop works even when the model does not. */
export function Menu({ asked, onAsk, onChange, at, onOpen, onClose, onLeave, waiting, items, avoid, cuisines }: Props) {
  const [found, setFound] = useState<Found | null>(null);
  /** What the list on the page answers. Until it is what was asked, the list is an old one. */
  const [answered, setAnswered] = useState<Asked | null>(null);
  const isLooking = answered !== asked;
  const [full, setFull] = useState<FullMenu | null>(null);
  const [problem, setProblem] = useState('');
  /** A dish that could not be added: said beside it, because the list is long. */
  const [notAdded, setNotAdded] = useState<{ id: string; why: string } | null>(null);
  const [tries, setTries] = useState(0);
  /** A dish from another restaurant: adding it would empty the cart, so ask. */
  const [switching, setSwitching] = useState<{ dish: Dish; current: string } | null>(null);

  useEffect(() => {
    let isOld = false;
    const { query, cuisine, limits, sort } = asked;
    const filters = Object.assign(
      { query, limit: 20 },
      cuisine && { cuisine },
      sort && { sort },
      ...limits.map(name => LIMITS[name]),
    );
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

  useEffect(() => {
    let isOld = false;
    setFull(null);
    setProblem('');
    setNotAdded(null);
    if (!at) return;
    void shop('get_menu', { restaurant_id: at }).then(answer => {
      if (isOld) return;
      setProblem(answer.ok ? '' : messageOf(answer));
      if (answer.ok) setFull(answer.data);
    });
    return () => {
      isOld = true;
    };
  }, [at, tries]);

  // A whole menu starts at its top. Back from it, the list is where it was.
  const panel = useRef<HTMLElement>(null);
  const scrolled = useRef(0);
  const isFull = Boolean(at && full);
  useEffect(() => {
    panel.current!.scrollTop = isFull ? 0 : scrolled.current;
    panel.current!.querySelector('h2')!.focus({ preventScroll: true });
  }, [isFull]);
  const openFull = (id: string) => {
    scrolled.current = panel.current!.scrollTop;
    onOpen(id);
  };

  async function add(dish: Dish, replace = false) {
    setSwitching(null);
    const answer = await onChange(() => shop('add_to_cart', { dish_id: dish.id, replace_cart: replace }));
    if (answer.data?.code === 'DIFFERENT_RESTAURANT') return setSwitching({ dish, current: answer.data.current });
    setNotAdded(answer.ok && !answer.data.code ? null : { id: dish.id, why: messageOf(answer) });
  }
  /** From the menu too, one can take a dish out again. */
  async function setQuantity(dish: Dish, quantity: number) {
    const answer = await onChange(() => shop('update_cart', { dish_id: dish.id, quantity }));
    setNotAdded(answer.ok && !answer.data.code ? null : { id: dish.id, why: messageOf(answer) });
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onAsk({ ...asked, query: String(new FormData(event.currentTarget).get('query') ?? '') });
  };
  const toggle = (name: Limit) => {
    const { limits } = asked;
    const others = limits.filter(other => other !== name && other !== OPPOSITE[name]);
    onAsk({ ...asked, limits: limits.includes(name) ? others : [...others, name] });
  };

  const dishList = (dishes: Dish[], more?: ReactNode) => (
    <ul className="tiles">
      {dishes.map(dish => {
        const inCart = items.find(item => item.dish_id === dish.id && !item.by)?.quantity;
        return (
          <li key={dish.id}>
            <DishFace dish={dish} />
            {switching?.dish.id === dish.id ? (
              <button type="button" onClick={() => add(dish, true)}>
                Empty the cart from {switching.current} and add
              </button>
            ) : inCart ? (
              <Stepper
                name={dish.name}
                quantity={inCart}
                disabled={waiting}
                onSet={quantity => setQuantity(dish, quantity)}
              />
            ) : (
              <button type="button" className="add" onClick={() => add(dish)} aria-label={`Add ${dish.name}`}>
                Add
              </button>
            )}
            {notAdded?.id === dish.id && (
              <p className="problem" role="alert">
                {notAdded.why}
              </p>
            )}
          </li>
        );
      })}
      {more}
    </ul>
  );
  const alert = problem && (
    <p className="problem" role="alert">
      {problem}
    </p>
  );

  if (at && full)
    return (
      <section ref={panel} className="menu" aria-label="Menu">
        <div className="cart-head">
          <h2 tabIndex={-1}>{full.restaurant.name}</h2>
          <button type="button" className="plain" onClick={onClose}>
            Back to all dishes
          </button>
        </div>
        <p>{full.restaurant.about}</p>
        {alert}
        <p className="notice">{LABELS}</p>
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

  if (at && problem)
    return (
      <section ref={panel} className="menu" aria-label="Menu">
        <div className="cart-head">
          <h2 tabIndex={-1}>Menu</h2>
          <button type="button" className="plain" onClick={onClose}>
            Back to all dishes
          </button>
        </div>
        {alert}
        <button type="button" onClick={() => setTries(tries + 1)}>
          Try again
        </button>
      </section>
    );

  const places = found?.restaurants.length ? found.restaurants : (found?.similar ?? []);
  return (
    <section ref={panel} className="menu" aria-label="Menu" aria-busy={isLooking}>
      <div className="cart-head">
        <h2 tabIndex={-1}>Menu</h2>
        <button type="button" className="plain" onClick={onLeave}>
          Back to chat
        </button>
      </div>
      <form onSubmit={submit} className="search" role="search">
        <Icon name="search" />
        <label className="unseen" htmlFor="query">
          Dish, cuisine or restaurant
        </label>
        <input
          id="query"
          name="query"
          defaultValue={asked.query}
          placeholder="Dish, cuisine or restaurant"
          maxLength={200}
          enterKeyHint="search"
        />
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
        <label className="sort">
          <span className="unseen">Order</span>
          <select value={asked.sort} onChange={event => onAsk({ ...asked, sort: event.target.value })}>
            {Object.entries(ORDER).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {alert}
      {found && (
        <p className="notice" role="status">
          {isLooking
            ? 'Looking…'
            : found.restaurants.length
              ? `Showing ${found.restaurants.reduce((sum, place) => sum + place.dishes.length, 0)} dishes you can have.`
              : found.similar?.length
                ? `${found.hidden && found.hidden.allergen + found.hidden.diet > 0 ? 'Nothing like that fits you.' : 'We do not have that.'} These come closest.`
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
          <div className="place">
            <h3>{place.name}</h3>
            <span className="rating">
              <span className="unseen">Rated </span>★ {place.rating}
            </span>
            <small>{place.cuisine}</small>
          </div>
          {dishList(
            place.dishes,
            <li className="whole">
              <button type="button" onClick={() => openFull(place.id)}>
                <Icon name="utensils" />
                Full menu<span className="unseen"> of {place.name}</span>
              </button>
            </li>,
          )}
        </div>
      ))}
      {places.length > 0 && <small>{LABELS}</small>}
    </section>
  );
}

const LABELS =
  'Allergens are as the restaurant lists them. With a severe allergy, ask the restaurant about its kitchen too.';
const hiddenLine = ({ allergen, diet }: { allergen: number; diet: number }) =>
  allergen + diet > 0
    ? ` ${allergen + diet} left out for your ${allergen ? 'allergies' : 'diet'}${allergen && diet ? ' and diet' : ''}.`
    : '';
const wordsOf = (allergens: string[], avoid: string[]) =>
  (allergens.filter(name => avoid.includes(name)).join(' and ') || 'something you avoid').replaceAll('_', ' ');
