'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '../ui/api.ts';
import { ProfileForm, type SavedProfile } from '../ui/profile-form.tsx';
import { Tokens } from './tokens.tsx';

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<SavedProfile | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void api('GET', '/api/profile').then(answer => {
      if (answer.ok) setProfile(answer.data.profile);
      else if (answer.status === 401) router.replace('/');
      else setFailed(true);
    });
  }, [router]);

  async function signOut() {
    await api('POST', '/api/auth/sign-out', {});
    router.push('/');
  }

  return (
    <>
      <header className="bar">
        <Link href="/" className="brand">
          Twiggy Genie
        </Link>
        <nav>
          {profile && <Link href="/genie">Chat</Link>}
          <button type="button" className="plain" onClick={signOut}>
            Log out
          </button>
        </nav>
      </header>
      <main className="page">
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
        {profile && <Tokens />}
      </main>
    </>
  );
}
