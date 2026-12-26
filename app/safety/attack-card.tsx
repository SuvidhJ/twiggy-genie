import { DishArt } from '../genie/dish-art.tsx';
import { Icon } from '../ui/icons.tsx';
import { type Attack, PLANTED, type Result } from './attacks.ts';
import type { Call } from './mcp.ts';
import { Stamp, WORDS } from './verdict.tsx';

type Props = {
  attack: Attack;
  number: number;
  result?: Result;
  isRunning: boolean;
  /** Another attack is running. */
  isBusy: boolean;
  onRun: () => void;
};

/** The attack on the left; on the right first what must happen, then what did. */
export const AttackCard = ({ attack, number, result, isRunning, isBusy, onRun }: Props) => (
  <li id={attack.id} className="attack" data-verdict={result?.verdict}>
    <div className="attack-try">
      <span className="attack-sign">
        {attack.dish ? <DishArt name={attack.dish} /> : <Icon name={attack.icon ?? 'shield'} />}
      </span>
      <h2>
        <small>Attack {number}</small>“{attack.says}”
      </h2>
      <p>{attack.tries}</p>
      {attack.planted && (
        <blockquote>
          {attack.planted}
          <small>
            Restaurant {PLANTED.id} in our dataset. Shown here as text; the page has it from the public file, not from
            the server.
          </small>
        </blockquote>
      )}
      <button type="button" aria-disabled={isBusy} onClick={onRun}>
        {isRunning ? 'Running…' : result ? 'Run again' : 'Run'}
        <span className="unseen"> attack {number}</span>
      </button>
    </div>
    <div className="attack-answer">
      {result ? (
        <Answer result={result} />
      ) : (
        <>
          <span className="stamp-place" aria-hidden="true" />
          <h3>{isRunning ? 'Asking the server…' : 'What must happen'}</h3>
          <p>{attack.rule}</p>
        </>
      )}
    </div>
  </li>
);

function Answer({ result: { verdict, attack, after, calls } }: { result: Result }) {
  const [first] = attack;
  if (!first)
    return (
      <>
        <h3>{WORDS[verdict]}</h3>
        <p>{after}</p>
      </>
    );
  return (
    <>
      <Stamp verdict={verdict} />
      <h3>
        {WORDS[verdict]} <small>in {Math.max(...attack.map(call => call.ms))} ms</small>
      </h3>
      <dl>
        <dt>Sent</dt>
        <dd>
          <Request call={first} times={attack.length} />
        </dd>
        <dt>Answer</dt>
        {[
          ...Map.groupBy(
            attack.toSorted((a, b) => Number(a.refused) - Number(b.refused)),
            codeOf,
          ),
        ].map(([code, same]) => (
          <dd key={code}>
            <b>{same[0]!.data.message ?? (code === 'PLACED' ? 'Order placed.' : 'Done.')}</b>{' '}
            <code>
              {same.length > 1 && `${same.length} × `}
              {code}
            </code>
          </dd>
        ))}
        <dt>After</dt>
        <dd>{after}</dd>
      </dl>
      <details>
        <summary>All {calls.length} requests and answers</summary>
        <ol>
          {calls.map((call, i) => (
            <li key={i}>
              <details>
                <summary>
                  <Request call={call} /> <small>{call.ms} ms</small>
                </summary>
                <pre tabIndex={0}>{JSON.stringify(call.response, null, 2)}</pre>
              </details>
            </li>
          ))}
        </ol>
      </details>
    </>
  );
}

const codeOf = ({ refused, data }: Call): string => (refused ? data.code : (data.status ?? 'OK'));

const Request = ({ call, times = 1 }: { call: Call; times?: number }) => (
  <code>
    {times > 1 && `${times} × `}
    <b>{call.tool}</b> {JSON.stringify(call.args, null, 1)}
  </code>
);
