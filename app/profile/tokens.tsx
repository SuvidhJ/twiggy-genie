'use client';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { api, messageOf } from '../ui/api.ts';

type Token = { id: string; label: string; created_at: string; expires_at: string; is_connected?: boolean };
const day = (date: string) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

function Copy({ name, text }: { name: string; text: string }) {
  const [label, setLabel] = useState('Copy');
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setLabel('Copied'),
      () => setLabel('Select it and copy'),
    );
  return (
    <button type="button" onClick={copy} aria-label={`${label} ${name}`}>
      {label}
    </button>
  );
}

/** The assistants that may order for this person: connected by pressing Allow, or with a token. */
export function Tokens() {
  const [tokens, setTokens] = useState<Token[]>([]);
  const [fresh, setFresh] = useState('');
  const [problem, setProblem] = useState('');
  const [site, setSite] = useState('');
  const load = useCallback(
    () =>
      api('GET', '/api/tokens').then(answer => {
        if (answer.ok) setTokens(answer.data.tokens);
      }),
    [],
  );
  useEffect(() => {
    setSite(location.origin);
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
    void load();
  }

  const [connect, address] = [`${site}/connect/mcp`, `${site}/mcp`];
  const command = `claude mcp add --transport http twiggy ${address} --header "Authorization: Bearer ${fresh || 'YOUR_TOKEN'}"`;
  const config = JSON.stringify(
    { mcpServers: { twiggy: { url: address, headers: { Authorization: `Bearer ${fresh || 'YOUR_TOKEN'}` } } } },
    null,
    2,
  );

  return (
    <section className="card" id="connect">
      <h2>Order from your own assistant</h2>
      <p>
        Add this address in Claude (Settings, Connectors), ChatGPT, Claude Code, Cursor or VS Code. It sends you here to
        press Allow. Then it can see your cart and order for you.
      </p>
      <div className="copy">
        <code>{connect}</code>
        <Copy name="address" text={connect} />
      </div>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      {tokens.length > 0 && (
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
      )}
      <details>
        <summary>Use a token instead</summary>
        <p>
          For scripts, and for assistants that cannot send you here. Anyone who has the token can order for you, so keep
          it private. It belongs to another address:
        </p>
        <div className="copy">
          <code>{address}</code>
          <Copy name="address for tokens" text={address} />
        </div>
        <form onSubmit={create} className="row">
          <label>
            Name it
            <input name="label" maxLength={40} placeholder="My script" />
          </label>
          <button className="primary">Make a token</button>
        </form>
        {fresh && (
          <div className="notice" role="status">
            <p>Copy this now. It is not shown again.</p>
            <div className="copy">
              <code>{fresh}</code>
              <Copy key={fresh} name="token" text={fresh} />
            </div>
          </div>
        )}
        <h3>Claude Code</h3>
        <div className="copy">
          <code>{command}</code>
          <Copy name="command" text={command} />
        </div>
        <h3>Cursor</h3>
        <p>
          Add this to <code>.cursor/mcp.json</code>:
        </p>
        <div className="copy">
          <pre>{config}</pre>
          <Copy name="config" text={config} />
        </div>
      </details>
    </section>
  );
}
