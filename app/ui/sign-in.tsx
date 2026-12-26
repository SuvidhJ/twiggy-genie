'use client';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { api, messageOf } from './api.ts';
import { ProfileForm } from './profile-form.tsx';

type Mode = 'try' | 'up' | 'in';
const TABS: [Mode, string][] = [
  ['try', 'Try it now'],
  ['up', 'Sign up'],
  ['in', 'Log in'],
];
const signUp = (name: string, email: string, password: string) =>
  api('POST', '/api/auth/sign-up/email', { name, email, password });

/** A visitor gets a real account of their own, with a random email and password nobody needs to remember. */
async function becomeGuest() {
  const answer = await signUp('Guest', `guest-${crypto.randomUUID()}@guest.invalid`, crypto.randomUUID());
  return answer.ok ? undefined : messageOf(answer);
}

export function SignIn() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('try');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [craving, setCraving] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { name, email, password } = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setBusy(true);
    setProblem('');
    const answer =
      mode === 'up'
        ? await signUp(name!, email!, password!)
        : await api('POST', '/api/auth/sign-in/email', { email, password });
    if (answer.ok) return router.push(mode === 'up' ? '/profile' : '/genie');
    setProblem(answer.status === 401 ? 'That email and password do not match.' : messageOf(answer));
    setBusy(false);
  }

  return (
    <section className="card" aria-label="Start ordering">
      <div className="tabs">
        {TABS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => {
              setMode(value);
              setProblem('');
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === 'try' ? (
        <ProfileForm
          short
          saved={null}
          button="Start chatting"
          before={becomeGuest}
          onSaved={() => {
            if (craving.trim()) sessionStorage.setItem('craving', craving.trim());
            router.push('/genie');
          }}
        >
          <label>
            What do you feel like eating?
            <input
              value={craving}
              onChange={event => setCraving(event.target.value)}
              maxLength={300}
              placeholder="Something spicy under ₹300 (or leave it empty)"
            />
          </label>
        </ProfileForm>
      ) : (
        <form onSubmit={submit} className="stack">
          {mode === 'up' && (
            <label>
              Name
              <input name="name" required maxLength={60} autoComplete="name" />
            </label>
          )}
          <label>
            Email
            <input name="email" type="email" required autoComplete="email" />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
            />
            {mode === 'up' && <small>At least 8 characters</small>}
          </label>
          {problem && (
            <p className="problem" role="alert">
              {problem}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? 'One moment…' : mode === 'up' ? 'Create account' : 'Log in'}
          </button>
        </form>
      )}
    </section>
  );
}
