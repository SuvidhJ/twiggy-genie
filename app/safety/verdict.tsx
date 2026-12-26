import { useId } from 'react';
import type { Verdict } from './attacks.ts';

export const WORDS: Record<Verdict, string> = { stopped: 'Stopped', through: 'Got through', unclear: 'Not tested' };

const SIGNS: Record<Verdict, string> = {
  stopped: 'm5 12.5 4.5 4.5L19 7.5',
  through: 'm6.5 6.5 11 11m0-11-11 11',
  unclear: 'M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 17.6v.1',
};
export const Sign = ({ verdict }: { verdict: Verdict }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={SIGNS[verdict]} />
  </svg>
);

const SAID: Record<Verdict, string> = { stopped: 'SAID NO', through: 'LET IT IN', unclear: 'SAID LITTLE' };

/** The mark of a food inspector. Decoration only: the heading beside it says the same. */
export function Stamp({ verdict }: { verdict: Verdict }) {
  const id = useId();
  return (
    <svg className="stamp" viewBox="0 0 140 140" aria-hidden="true">
      <circle cx="70" cy="70" r="66" strokeWidth="4" />
      <circle cx="70" cy="70" r="44" strokeWidth="1.5" />
      <path id={`${id}top`} d="M19 70a51 51 0 0 1 102 0" stroke="none" />
      <path id={`${id}bottom`} d="M11.5 70a58.5 58.5 0 0 0 117 0" stroke="none" />
      <text className="stamp-ring">
        <textPath href={`#${id}top`} startOffset="50%">
          THE SERVER
        </textPath>
        <textPath href={`#${id}bottom`} startOffset="50%">
          {SAID[verdict]}
        </textPath>
      </text>
      <rect x="3" y="52" width="134" height="36" rx="5" strokeWidth="3.5" />
      <text className="stamp-word" x="70" y="78.5" textAnchor="middle" textLength="118" lengthAdjust="spacingAndGlyphs">
        {WORDS[verdict].toUpperCase()}
      </text>
    </svg>
  );
}
