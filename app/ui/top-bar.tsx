import Link from 'next/link';
import { Mark } from './mark.tsx';

/** For pages that somebody reaches from a link, where the way around the app would only distract. */
export const TopBar = () => (
  <header className="bar">
    <Link href="/" className="brand">
      <Mark />
      Twiggy Genie
    </Link>
  </header>
);
