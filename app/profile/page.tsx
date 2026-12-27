'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, messageOf } from '../ui/api.ts';
import { Icon } from '../ui/icons.tsx';
import { Nav } from '../ui/nav.tsx';
import { ProfileForm, type SavedProfile } from '../ui/profile-form.tsx';
import { type Account, AccountCard } from './account.tsx';

const GUEST_LEAVES =
  'You are a guest, so your orders, chats and connected assistants are gone for good after this. To keep them, cancel and add an email and a password.';

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<SavedProfile | null | undefined>(undefined);
  const [account, setAccount] = useState<Account | null>(null);
  const [failed, setFailed] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    void api('GET', '/api/profile').then(answer => {
      if (answer.ok) {
        setProfile(answer.data.profile);
        setAccount(answer.data.account);
      } else if (answer.status === 401) router.replace('/');
      else setFailed(true);
    });
  }, [router]);

  async function signOut() {
    // Nobody knows the password of a guest account, so there is no way back into it.
    if (account?.is_guest && profile && !window.confirm(GUEST_LEAVES)) return;
    const answer = await api('POST', '/api/auth/sign-out', {});
    if (answer.ok) router.push('/');
    else setProblem(`You are still logged in. ${messageOf(answer)}`);
  }

  return (
    <div className={profile ? 'with-rail' : undefined}>
      {profile && <Nav current="profile" />}
      <main className="page">
        {problem && (
          <p className="problem" role="alert">
            {problem}
          </p>
        )}
        {failed && (
          <p className="problem" role="alert">
            We could not reach the server. Reload the page to try again.
          </p>
        )}
        {profile !== undefined && (
          <section className="card">
            <h1>{profile ? 'Your profile' : 'What should Genie know?'}</h1>
            <p>Genie and any assistant you connect follow this every time.</p>
            <ProfileForm
              saved={profile}
              button={profile ? 'Save changes' : 'Save and start chatting'}
              onSaved={() => router.push('/genie')}
            />
          </section>
        )}
        {profile && account && <AccountCard account={account} onKept={setAccount} />}
        {profile && (
          <nav className="more" aria-label="More">
            <Link href="/connect">
              <Icon name="plug" />
              Order from Claude, ChatGPT or Cursor
            </Link>
            <Link href="/safety">
              <Icon name="shield" />
              See how the safety rules hold
            </Link>
          </nav>
        )}
        <div>
          <button type="button" onClick={signOut} disabled={!account}>
            Log out
          </button>
        </div>
      </main>
    </div>
  );
}
