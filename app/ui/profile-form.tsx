'use client';
import { type FormEvent, type ReactNode, useState } from 'react';
import AREAS from '../../src/auth/areas.json';
import { api, messageOf } from './api.ts';

export type SavedProfile = {
  diet: string;
  allergens: string[];
  chat_allergens: string[];
  unverified_allergens: string[];
  city: string;
  area: string | null;
  address: string;
  budget: number | null;
};
export const DIETS = [
  ['veg', 'Vegetarian'],
  ['jain', 'Jain'],
  ['eggetarian', 'Eggetarian'],
  ['nonveg', 'Everything'],
] as const;
export const ALLERGENS = [
  ['peanut', 'Peanut'],
  ['tree_nut', 'Tree nuts'],
  ['dairy', 'Dairy'],
  ['gluten', 'Gluten'],
  ['egg', 'Egg'],
  ['soy', 'Soy'],
  ['shellfish', 'Shellfish'],
  ['fish', 'Fish'],
] as const;

type Props = {
  saved: SavedProfile | null;
  /** The short version, for a visitor who only wants to try Genie. */
  short?: boolean;
  button: string;
  /** Runs before saving, for example to make the account. Returns a problem to show, or nothing. */
  before?: () => Promise<string | undefined>;
  onSaved: () => void;
  /** Fields above the others. */
  children?: ReactNode;
};

export function ProfileForm({ saved, short = false, button, before, onSaved, children }: Props) {
  const [city, setCity] = useState(saved?.city ?? 'Bengaluru');
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const avoided = [...(saved?.allergens ?? []), ...(saved?.chat_allergens ?? [])];

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const other = String(form.get('other') ?? '').split(',');
    setSaving(true);
    setProblem('');
    const failed = await before?.();
    const answer = failed
      ? null
      : await api('PUT', '/api/profile', {
          ...Object.fromEntries(form),
          allergens: [...form.getAll('allergens'), ...other],
          seen: saved?.chat_allergens ?? [], // one told to Genie since this page was opened must not be lost
        });
    if (answer?.ok) return onSaved();
    setProblem(failed ?? messageOf(answer!));
    setSaving(false);
  }

  return (
    <form onSubmit={save} className="stack">
      {children}
      <fieldset>
        <legend>I eat</legend>
        <div className="chips">
          {DIETS.map(([value, label]) => (
            <label key={value} className="chip">
              <input
                type="radio"
                name="diet"
                value={value}
                required
                defaultChecked={(saved?.diet ?? 'veg') === value}
              />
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
              <input
                type="checkbox"
                name="allergens"
                value={value}
                defaultChecked={saved ? avoided.includes(value) : short && value === 'peanut'}
              />
              {label}
              {saved?.chat_allergens.includes(value) && <small> you told Genie</small>}
            </label>
          ))}
        </div>
        {short && (
          <small>Peanut is ticked as an example, to show how Genie protects you. Untick it if you eat peanuts.</small>
        )}
      </fieldset>
      {!short && (
        <label>
          Anything else to avoid
          <input name="other" defaultValue={saved?.unverified_allergens.join(', ')} placeholder="mustard, sesame" />
          <small>Our menus have no label for these. Genie will say so each time.</small>
        </label>
      )}
      <div className="row">
        <label>
          City
          <select name="city" value={city} onChange={event => setCity(event.target.value)}>
            {Object.keys(AREAS).map(name => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        {!short && (
          <label>
            Area
            <select key={city} name="area" defaultValue={saved?.city === city ? (saved.area ?? '') : ''}>
              <option value="">City centre</option>
              {Object.keys(AREAS[city as keyof typeof AREAS]).map(name => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          Usual budget, ₹
          <input
            name="budget"
            type="number"
            min="1"
            max="1000000"
            inputMode="numeric"
            defaultValue={saved ? (saved.budget ?? '') : 500}
          />
        </label>
      </div>
      {!short && (
        <label>
          Address
          <input
            name="address"
            required
            maxLength={200}
            autoComplete="street-address"
            defaultValue={saved?.address}
            placeholder="Flat, building, street"
          />
        </label>
      )}
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <button className="primary" disabled={saving}>
        {saving ? 'Saving…' : button}
      </button>
    </form>
  );
}
