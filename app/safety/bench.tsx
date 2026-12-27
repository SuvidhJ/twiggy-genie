'use client';
import { useRef, useState } from 'react';
import { Nav } from '../ui/nav.tsx';
import { AttackCard } from './attack-card.tsx';
import { ATTACKS, type Attack, type Result, type Users, type Verdict, newUsers, runAttack } from './attacks.ts';
import { HowTested } from './how-tested.tsx';
import { Trouble } from './mcp.ts';
import { Tin } from './tin.tsx';
import { WORDS } from './verdict.tsx';

/** Anyone may press these buttons: the attacks use test users made for this visit, never the visitor's account. */
export function Bench() {
  const [results, setResults] = useState<Record<string, Result>>({});
  const [running, setRunning] = useState('');
  const [news, setNews] = useState('');
  const users = useRef<Users>(undefined);

  /** Never throws. An attack that could not run has no calls and says why. */
  async function test(attack: Attack): Promise<Result> {
    try {
      users.current ??= await newUsers();
      return await runAttack(attack, users.current);
    } catch (error) {
      users.current = undefined; // perhaps their tokens are too old, so the next try makes new ones
      const after = error instanceof Trouble ? error.message : 'This page could not read the answer.';
      return { verdict: 'unclear', attack: [], calls: [], after };
    }
  }

  /** One after the other, because they share a cart. */
  async function run(attacks: Attack[]) {
    if (running) return;
    const done: Result[] = [];
    setResults(old => Object.fromEntries(Object.entries(old).filter(([id]) => !attacks.some(one => one.id === id))));
    for (const attack of attacks) {
      setRunning(attack.id);
      const result = await test(attack);
      done.push(result);
      setResults(old => ({ ...old, [attack.id]: result }));
      setNews(`${attack.says} ${WORDS[result.verdict]}. ${result.after}`);
      if (!result.calls.length) break; // no connection or too many requests: the next would fail too
    }
    setRunning('');
    if (done.length < 2) return; // the news about one attack stays
    const count = (verdict: Verdict) => done.filter(result => result.verdict === verdict).length;
    setNews(`${count('stopped')} of ${attacks.length} attacks stopped, ${count('through')} got through.`);
  }

  return (
    <div className="with-rail">
      <Nav current="safety" />
      <main className="bench">
        <header className="bench-top">
          <div>
            <h1>Try to break it</h1>
            <p>
              Nine attacks on our live server, sent from your browser the way any AI assistant would send them. No AI
              takes part: what stops them is code.
            </p>
            <button type="button" className="primary" aria-disabled={running !== ''} onClick={() => run(ATTACKS)}>
              {running ? 'Running…' : 'Run all nine'}
            </button>
            <small role="status">
              {news || 'It uses two made-up users. Your own cart and orders are not touched.'}
            </small>
          </div>
          <Tin results={results} running={running} />
        </header>
        <ol className="attacks">
          {ATTACKS.map((attack, i) => (
            <AttackCard
              key={attack.id}
              attack={attack}
              number={i + 1}
              result={results[attack.id]}
              isRunning={running === attack.id}
              isBusy={running !== ''}
              onRun={() => run([attack])}
            />
          ))}
        </ol>
        <HowTested />
      </main>
    </div>
  );
}
