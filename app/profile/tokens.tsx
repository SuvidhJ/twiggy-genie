'use client';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { api, messageOf } from '../ui/api.ts';

type Token = { id: string; label: string; created_at: string; expires_at: string };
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

/** Personal tokens, for ordering from Claude, Cursor or any other MCP assistant. */
export function Tokens() {
  const [tokens, setTokens] = useState<Token[]>([]);
  const [fresh, setFresh] = useState('');
  const [problem, setProblem] = useState('');
  const [address, setAddress] = useState('');
  const load = useCallback(
    () =>
      api('GET', '/api/tokens').then(answer => {
        if (answer.ok) setTokens(answer.data.tokens);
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
    void load();
  }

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
        Claude, Cursor and other MCP assistants can use Twiggy with a token. It lets them see your cart and order for
        you, so keep it private.
      </p>
      <form onSubmit={create} className="row">
        <label>
          Name it
          <input name="label" maxLength={40} placeholder="Claude on my laptop" />
        </label>
        <button className="primary">Make a token</button>
      </form>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      {fresh && (
        <div className="notice" role="status">
          <p>Copy this now. It is not shown again.</p>
          <div className="copy">
            <code>{fresh}</code>
            <Copy key={fresh} name="token" text={fresh} />
          </div>
        </div>
      )}
      {tokens.length > 0 && (
        <ul className="list">
          {tokens.map(token => (
            <li key={token.id}>
              <span>
                {token.label}
                <small>Works until {day(token.expires_at)}</small>
              </span>
              <button type="button" onClick={() => remove(token.id)} aria-label={`Remove ${token.label}`}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <h3>Server address</h3>
      <div className="copy">
        <code>{address}</code>
        <Copy name="address" text={address} />
      </div>
      <details>
        <summary>Claude</summary>
        <p>
          In Settings, open Connectors and add a custom connector with the address above. Choose API key, sent as
          “Authorization: Bearer”, and paste the token.
        </p>
      </details>
      <details>
        <summary>Claude Code</summary>
        <div className="copy">
          <code>{command}</code>
          <Copy name="command" text={command} />
        </div>
      </details>
      <details>
        <summary>Cursor</summary>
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
