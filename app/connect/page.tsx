'use client';
import { Tokens } from '../profile/tokens.tsx';
import { Nav } from '../ui/nav.tsx';

/** Everything about ordering from somebody else's assistant. */
export default function ConnectPage() {
  return (
    <div className="with-rail">
      <Nav current="connect" />
      <main className="page">
        <Tokens />
      </main>
    </div>
  );
}
