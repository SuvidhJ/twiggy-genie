import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { readOwnProfile } from '../../../src/auth/profile.ts';
import { visitorWith } from '../../../src/auth/session.ts';
import { CANCELLED, backTo, readAsk } from '../../../src/connect/ask.ts';
import { placeOf } from '../../../src/connect/client.ts';
import { Problem } from '../../../src/route.ts';
import { Allow, FillInProfile, SignInFirst } from './steps.tsx';

export const metadata: Metadata = {
  title: 'Connect an assistant, Twiggy Genie',
  robots: 'noindex',
  referrer: 'no-referrer',
};

type Props = { searchParams: Promise<Record<string, unknown>> };

/** An assistant sends a person here. They sign in if they must, and say yes or no (OAuth's authorization endpoint). */
export default async function AuthorizePage({ searchParams }: Props) {
  const visitor = await headers();
  const ask = await readAsk(await searchParams, { headers: visitor }).catch(error => {
    if (error instanceof Problem) return error.message;
    throw error;
  });
  if (typeof ask === 'string')
    return (
      <Page>
        <section className="card">
          <h1>This assistant cannot be connected</h1>
          <p>{ask}</p>
        </section>
      </Page>
    );
  if (ask.refused) redirect(backTo(ask, ask.refused));

  const user = await visitorWith(visitor);
  const profile = user && (await readOwnProfile(user.id));
  const { name } = ask.client;
  const isOnThisComputer = !ask.redirectUri.startsWith('https:');
  return (
    <Page>
      <section className="card">
        <h1>{name} wants to use Twiggy for you</h1>
        <p>
          The request comes from <strong>{placeOf(ask.redirectUri)}</strong>.
          {isOnThisComputer
            ? ' Go on only if you have just started this yourself, in a program you trust.'
            : ' Go on only if you have just started this yourself.'}
        </p>
        <p>It could:</p>
        <ul className="list">
          <li>See your diet, allergies, city, budget, cart and orders, and the address on an order</li>
          <li>Change your cart, and add an allergy that you mention</li>
          <li>Place and cancel orders. It is told to show you each order first and to wait for your yes</li>
        </ul>
        <p>
          It cannot remove an allergy, order a dish that breaks one, or see your password. You can disconnect it at any
          time on your profile page.
        </p>
        {user && profile && (
          <Allow name={name} email={user.email} cancelled={backTo(ask, CANCELLED)} leaves={!isOnThisComputer} />
        )}
      </section>
      {!user && <SignInFirst />}
      {user && !profile && <FillInProfile />}
    </Page>
  );
}

const Page = ({ children }: { children: ReactNode }) => (
  <>
    <header className="bar">
      <strong className="brand">Twiggy Genie</strong>
    </header>
    <main className="page">{children}</main>
  </>
);
