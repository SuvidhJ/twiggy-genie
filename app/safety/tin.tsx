import type { CSSProperties } from 'react';
import { ATTACKS, type Result } from './attacks.ts';
import { Sign, WORDS } from './verdict.tsx';

/** The score as a spice tin: one bowl for each attack, and the count in the middle. */
export function Tin({ results, running }: { results: Record<string, Result>; running: string }) {
  const all = Object.values(results);
  const through = all.filter(({ verdict }) => verdict === 'through').length;
  const stopped = all.filter(({ verdict }) => verdict === 'stopped').length;
  return (
    <nav className="tin" aria-label="Results">
      <p data-verdict={through ? 'through' : stopped === ATTACKS.length ? 'stopped' : undefined}>
        <b>{through || stopped}</b>
        {through ? 'got through' : `of ${ATTACKS.length} stopped`}
      </p>
      {ATTACKS.map(({ id, says }, i) => {
        const verdict = results[id]?.verdict;
        return (
          <a
            key={id}
            href={`#${id}`}
            style={{ '--turn': `${(i * 360) / ATTACKS.length}deg` } as CSSProperties}
            data-verdict={verdict}
            data-running={running === id || undefined}
          >
            {verdict ? <Sign verdict={verdict} /> : i + 1}
            <span className="unseen">
              {says} {verdict ? WORDS[verdict] : 'Not run yet'}
            </span>
          </a>
        );
      })}
    </nav>
  );
}
