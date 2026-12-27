'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, messageOf } from '../../ui/api.ts';
import { ProfileForm } from '../../ui/profile-form.tsx';
import { SignIn } from '../../ui/sign-in.tsx';

// The server decides which of these three steps to show. After each, the page is read again: same address, next step.

export function SignInFirst() {
  const router = useRouter();
  return (
    <section>
      <h2>First, who are you?</h2>
      <SignIn onSignedIn={router.refresh} />
    </section>
  );
}

export function FillInProfile() {
  const router = useRouter();
  return (
    <section className="card">
      <h2>What do you eat?</h2>
      <p>Every assistant you connect follows this.</p>
      <ProfileForm saved={null} button="Save and continue" onSaved={router.refresh} />
    </section>
  );
}

type Props = {
  name: string;
  email: string;
  /** Where Cancel leads: back to the assistant, with a no. */
  cancelled: string;
  /** The assistant is a website, so this page goes away. A program on this computer leaves it open. */
  leaves: boolean;
};

export function Allow({ name, email, cancelled, leaves }: Props) {
  const router = useRouter();
  const [problem, setProblem] = useState('');
  const [step, setStep] = useState<'asking' | 'sending' | 'allowed' | 'cancelled'>('asking');
  const isGuest = email.endsWith('@guest.invalid');

  async function allow() {
    setProblem('');
    setStep('sending');
    // The server reads the request again from what the assistant sent. Nothing that this page shows is trusted.
    const answer = await api('POST', '/connect/allow', Object.fromEntries(new URLSearchParams(location.search)));
    if (answer.ok) {
      setStep('allowed');
      return location.assign(answer.data.url);
    }
    setStep('asking');
    setProblem(messageOf(answer));
    if (answer.status === 401) router.refresh(); // logged out in another tab
  }
  function cancel() {
    setStep('cancelled');
    location.assign(cancelled);
  }
  async function change() {
    const loses = 'You are a guest, so your cart, orders and chats are gone for good after this. Go on?';
    if (isGuest && !window.confirm(loses)) return;
    const answer = await api('POST', '/api/auth/sign-out', {});
    if (answer.ok) router.refresh();
    else setProblem(messageOf(answer));
  }

  if (!leaves && (step === 'allowed' || step === 'cancelled'))
    return (
      <p className="notice" role="status">
        {step === 'allowed'
          ? `Go back to ${name}. You can close this page.`
          : 'Nothing was connected. You can close this page.'}
      </p>
    );
  return (
    <>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <div className="row">
        <button type="button" className="primary" onClick={allow} disabled={step !== 'asking'}>
          {step === 'asking' ? 'Allow' : 'One moment…'}
        </button>
        <button type="button" onClick={cancel} disabled={step !== 'asking'}>
          Cancel
        </button>
      </div>
      <p>
        <small>
          You are here {isGuest ? 'as a guest' : `as ${email}`}.{' '}
          <button type="button" className="plain" onClick={change}>
            Use another account
          </button>
        </small>
      </p>
    </>
  );
}
