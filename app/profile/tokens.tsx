'use client';
import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { api, messageOf } from '../ui/api.ts';
import { Copy } from '../ui/copy.tsx';

type Token = { id: string; label: string; created_at: string; expires_at: string; is_connected?: boolean };
const day = (date: string) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** The assistants that may order for this person: connected by pressing Allow, or with a token. */
export function Tokens() {
  const [tokens, setTokens] = useState<Token[]>([]);
  /** Visitors may read this page too. */
  const [isVisitor, setVisitor] = useState(false);
  const [fresh, setFresh] = useState('');
  const [problem, setProblem] = useState('');
  const [address, setAddress] = useState('');
  const load = useCallback(
    () =>
      api('GET', '/api/tokens').then(answer => {
        if (answer.ok) setTokens(answer.data.tokens);
        setVisitor(answer.status === 401);
      }),
    [],
  );
  useEffect(() => {
    setAddress(`${location.origin}/mcp`);
    void load();
  }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const answer = await api('POST', '/api/tokens', Object.fromEntries(new FormData(event.currentTarget)));
    setProblem(answer.ok ? '' : messageOf(answer));
    if (answer.ok) {
      setFresh(answer.data.token);
      void load();
    }
  }
  async function remove(id: string) {
    const answer = await api('DELETE', '/api/tokens', { id });
    setProblem(answer.ok ? '' : messageOf(answer));
    if (answer.ok) setFresh(''); // it may be the one just removed
    void load();
  }

  const command = `claude mcp add --transport http twiggy ${address} --header "Authorization: Bearer ${fresh || 'YOUR_TOKEN'}"`;
  const config = JSON.stringify(
    { mcpServers: { twiggy: { url: address, headers: { Authorization: `Bearer ${fresh || 'YOUR_TOKEN'}` } } } },
    null,
    2,
  );

  return (
    <>
      {tokens.length > 0 && (
        <section className="card">
          <h2>Connected to you</h2>
          <ul className="list">
            {tokens.map(token => (
              <li key={token.id}>
                <span>
                  {token.label}
                  <small>
                    {token.is_connected
                      ? `Connected ${day(token.created_at)}`
                      : `With a token, works until ${day(token.expires_at)}`}
                  </small>
                </span>
                <button type="button" onClick={() => remove(token.id)} aria-label={`Remove ${token.label}`}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="card" id="token">
        <h2>Or use a token</h2>
        <p>
          For scripts, tests and assistants that cannot sign in. A token lets whoever holds it see your cart and order
          for you, so keep it private. It belongs to its own address:
        </p>
        <Copy name="address for tokens" text={address} />
        {isVisitor ? (
          <Link href="/" className="button">
            Start first, then make a token
          </Link>
        ) : (
          <form onSubmit={create} className="row">
            <label>
              Name it
              <input name="label" maxLength={40} placeholder="My script" />
            </label>
            <button className="primary">Make a token</button>
          </form>
        )}
        {problem && (
          <p className="problem" role="alert">
            {problem}
          </p>
        )}
        {fresh && (
          <div className="notice" role="status">
            <p>Copy this now. It is not shown again.</p>
            <Copy key={fresh} name="token" text={fresh} />
          </div>
        )}
        <details>
          <summary>How to use it</summary>
          <p>In Claude Code:</p>
          <Copy name="command" text={command} />
          <p>
            In Cursor, in <code>.cursor/mcp.json</code>:
          </p>
          <Copy name="config" text={config} block />
        </details>
      </section>
    </>
  );
}
