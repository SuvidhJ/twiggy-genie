'use client';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { api, messageOf } from '../ui/api.ts';

export type Account = { is_guest: boolean; email: string | null };

/** A guest can keep the account by giving it an email and a password. Everybody else can change the password. */
export function AccountCard({ account, onKept }: { account: Account; onKept: (account: Account) => void }) {
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState('');
  const [saving, setSaving] = useState(false);
  // The link to it is older than this card, which comes with the profile.
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (location.hash === '#account') card.current!.scrollIntoView();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setSaving(true);
    const answer = account.is_guest
      ? await api('POST', '/api/account', fields)
      : await api('POST', '/api/auth/change-password', { ...fields, revokeOtherSessions: true });
    setSaving(false);
    setProblem(
      answer.ok
        ? ''
        : answer.data?.code === 'INVALID_PASSWORD'
          ? 'Your current password is not right.'
          : messageOf(answer),
    );
    setDone('');
    if (!answer.ok) return;
    if (account.is_guest) {
      onKept(answer.data);
      return setDone('Saved. From now on you can log in with this email on any device.');
    }
    form.reset();
    setDone('Password changed. Other devices are logged out.');
  }
  const password = (name: string, label: string, autoComplete: string) => (
    <label>
      {label}
      <input name={name} type="password" required minLength={8} maxLength={128} autoComplete={autoComplete} />
      {autoComplete === 'new-password' && <small>At least 8 characters</small>}
    </label>
  );

  return (
    <section ref={card} className="card" id="account">
      <h2>{account.is_guest ? 'Keep your orders and chats' : 'Your account'}</h2>
      {account.is_guest ? (
        <p>You are here as a guest, only in this browser. Add an email and a password to come back from anywhere.</p>
      ) : (
        <p>You log in with {account.email}.</p>
      )}
      {done && (
        <p className="notice" role="status">
          {done}
        </p>
      )}
      {account.is_guest ? (
        <form className="stack" onSubmit={submit}>
          <label>
            Name
            <input name="name" required maxLength={60} autoComplete="name" />
          </label>
          <label>
            Email
            <input name="email" type="email" required maxLength={254} autoComplete="email" />
          </label>
          {password('password', 'Password', 'new-password')}
          <Send problem={problem} saving={saving} label="Keep my account" />
        </form>
      ) : (
        <details>
          <summary>Change your password</summary>
          <form className="stack" onSubmit={submit}>
            {password('currentPassword', 'Current password', 'current-password')}
            {password('newPassword', 'New password', 'new-password')}
            <Send problem={problem} saving={saving} label="Change password" />
          </form>
        </details>
      )}
    </section>
  );
}

const Send = ({ problem, saving, label }: { problem: string; saving: boolean; label: string }) => (
  <>
    {problem && (
      <p className="problem" role="alert">
        {problem}
      </p>
    )}
    <button className="primary" disabled={saving}>
      {saving ? 'Saving…' : label}
    </button>
  </>
);
