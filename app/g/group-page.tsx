'use client';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { stageName } from '../genie/orders.tsx';
import { VegMark } from '../genie/veg-mark.tsx';
import { api, messageOf, rupees } from '../ui/api.ts';
import { ALLERGENS, DIETS } from '../ui/profile-form.tsx';

type Line = {
  dish_id: string;
  name: string;
  price: number;
  quantity: number;
  shared: boolean;
  by: string;
  mine: boolean;
};
type MenuDish = {
  id: string;
  name: string;
  price: number;
  spice_level: number;
  veg_type: string;
  problem: 'allergen' | 'diet' | null;
};
type Group = {
  name: string;
  restaurant: string | null;
  open: boolean;
  lines: Line[];
  menu: MenuDish[];
  order: { status: string; eta_minutes: number; total: number } | null;
};
type View = 'loading' | 'join' | 'ended' | 'left' | Group;
const PATH = '/api/group/guest';
const codeInLink = () => location.hash.slice(1);

/** Where a friend lands from the link. They see this cart and change only their own dishes. */
export function GroupPage() {
  const [view, setView] = useState<View>('loading');
  const [trouble, setTrouble] = useState('');
  const look = useCallback(async () => {
    const answer = await api('POST', PATH, { action: 'look', code: codeInLink() });
    setTrouble(answer.ok || answer.status === 404 ? '' : messageOf(answer));
    if (answer.ok)
      setView(now => (now === 'left' ? now : answer.data)); // asked before they left
    else if (answer.status === 404)
      setView(now => (typeof now === 'object' ? 'ended' : now === 'loading' ? 'join' : now));
  }, []);
  useEffect(() => {
    void look();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void look();
    }, 3000);
    return () => clearInterval(timer);
  }, [look]);

  return (
    <>
      <header className="bar">
        <span className="brand">Twiggy Genie</span>
      </header>
      <main className="page">
        {view === 'loading' && !trouble && <p>Loading…</p>}
        {trouble && (
          <p className="problem" role="status">
            {trouble}
          </p>
        )}
        {view === 'ended' && <h1>This group order has ended.</h1>}
        {view === 'left' && <h1>You have left. Your dishes are out of the cart.</h1>}
        {view === 'join' && <Join onJoined={setView} />}
        {typeof view === 'object' && (
          <Table group={view} onChange={setView} onLeft={() => setView('left')} look={look} />
        )}
      </main>
    </>
  );
}

function Join({ onJoined }: { onJoined: (group: Group) => void }) {
  const [problem, setProblem] = useState('');
  const [code] = useState(codeInLink);
  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const answer = await api('POST', PATH, {
      action: 'join',
      code,
      name: form.get('name'),
      diet: form.get('diet'),
      allergens: form.getAll('allergens'),
    });
    if (answer.ok) onJoined(answer.data);
    else setProblem(messageOf(answer));
  }
  if (!code)
    return (
      <>
        <h1>This link is not complete.</h1>
        <p>Ask your friend to send the whole link again.</p>
      </>
    );
  return (
    <form className="card stack" onSubmit={join}>
      <h1>Join the group order</h1>
      <label>
        Your name
        <input name="name" maxLength={20} required autoComplete="given-name" />
      </label>
      <fieldset>
        <legend>I eat</legend>
        <div className="chips">
          {DIETS.map(([value, label]) => (
            <label key={value} className="chip">
              <input type="radio" name="diet" value={value} required />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>I must avoid</legend>
        <div className="chips">
          {ALLERGENS.map(([value, label]) => (
            <label key={value} className="chip">
              <input type="checkbox" name="allergens" value={value} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <button className="primary">Join</button>
    </form>
  );
}

type TableProps = { group: Group; onChange: (group: Group) => void; onLeft: () => void; look: () => Promise<void> };

function Table({ group, onChange, onLeft, look }: TableProps) {
  const [problem, setProblem] = useState('');
  const { wanted, set } = useQuantities({ onChange, look, onProblem: setProblem });
  const mine = (id: string, shared: boolean) =>
    wanted(id, shared) ??
    group.lines.find(line => line.mine && line.dish_id === id && line.shared === shared)?.quantity ??
    0;

  async function leave() {
    const answer = await api('POST', PATH, { action: 'leave' });
    if (answer.ok) onLeft();
    else setProblem(messageOf(answer));
  }
  return (
    <>
      <h1>{group.restaurant ?? 'The host has not chosen a restaurant yet'}</h1>
      {group.order && (
        <p className="notice" role="status">
          Ordered. Now: {stageName(group.order.status)}
          {group.order.status !== 'CANCELLED' && `, ${group.order.eta_minutes} minutes in all`}.
        </p>
      )}
      {!group.open && !group.order && <p className="notice">This group order is closed.</p>}
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}

      {group.lines.length > 0 && (
        <section className="card">
          <h2>On the table</h2>
          <ul className="list">
            {group.lines.map(line => (
              <li key={line.by + line.dish_id + line.shared + line.mine}>
                <span>
                  {line.quantity} x {line.name}
                  <small>
                    {line.mine ? 'You' : line.by}
                    {line.shared && ', to share'}
                  </small>
                </span>
                <span>{rupees(line.price * line.quantity)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {group.open && group.menu.length > 0 && (
        <section className="card">
          <h2>Add your dishes</h2>
          <ul className="list">
            {group.menu.map(({ id, name, price, spice_level, veg_type, problem: unfit }) => (
              <li key={id}>
                <span>
                  <VegMark type={veg_type} />
                  {name}
                  <small>
                    {unfit === 'allergen'
                      ? 'Contains something you avoid'
                      : unfit === 'diet'
                        ? 'Not in your diet'
                        : `${rupees(price)}, spice ${spice_level} of 5`}
                  </small>
                </span>
                {!unfit && (
                  <span className="stepper">
                    <button
                      type="button"
                      aria-label={`One less ${name}, ${rupees(price)}`}
                      disabled={!mine(id, false)}
                      onClick={() => set(id, mine(id, false) - 1, false)}
                    >
                      −
                    </button>
                    <span>{mine(id, false)}</span>
                    <button
                      type="button"
                      aria-label={`One more ${name}, ${rupees(price)}`}
                      onClick={() => set(id, mine(id, false) + 1, false)}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      className="share"
                      aria-pressed={mine(id, true) > 0}
                      aria-label={`Share ${name}, ${rupees(price)}, with everyone`}
                      onClick={() => set(id, mine(id, true) ? 0 : 1, true)}
                    >
                      Share
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {group.open && (
        <div>
          <button type="button" onClick={leave}>
            Leave the group
          </button>
        </div>
      )}
    </>
  );
}

/** Shows the wanted number at once and sends the newest one, one request at a time, so quick taps are never lost. */
function useQuantities({
  onChange,
  look,
  onProblem,
}: {
  onChange: (group: Group) => void;
  look: () => Promise<void>;
  onProblem: (text: string) => void;
}) {
  const waiting = useRef(new Map<string, { dish_id: string; shared: boolean; quantity: number }>());
  const isSending = useRef(false);
  const [, redraw] = useState(0);
  const keyOf = (id: string, shared: boolean) => `${id} ${shared}`;

  async function set(dish_id: string, quantity: number, shared: boolean) {
    waiting.current.set(keyOf(dish_id, shared), { dish_id, shared, quantity });
    redraw(n => n + 1);
    if (isSending.current) return;
    isSending.current = true;
    for (let next; (next = waiting.current.entries().next().value);) {
      const [key, wish] = next;
      const answer = await api('POST', PATH, wish);
      if (answer.ok) onChange(answer.data);
      if (!answer.ok || waiting.current.get(key) === wish) waiting.current.delete(key);
      onProblem(answer.ok ? '' : messageOf(answer));
      if (!answer.ok) await look();
    }
    isSending.current = false;
    redraw(n => n + 1);
  }
  return { set, wanted: (id: string, shared: boolean) => waiting.current.get(keyOf(id, shared))?.quantity };
}
