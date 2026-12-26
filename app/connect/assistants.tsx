'use client';
import { useEffect, useState } from 'react';
import { Copy } from '../ui/copy.tsx';

/**
 * The address with sign-in: the assistant opens our page, and the user presses Allow. The other one, /mcp, takes a
 * token. ARCHITECTURE.md says why there are two.
 */
const PATH = '/connect/mcp';

/** Links that open the assistant with everything filled in. It still asks before it adds anything. */
const links = (address: string) => ({
  claude: `https://claude.ai/customize/connectors?${new URLSearchParams({
    modal: 'add-custom-connector',
    connectorName: 'Twiggy',
    connectorUrl: address,
  })}`,
  cursor: `cursor://anysphere.cursor-deeplink/mcp/install?${new URLSearchParams({
    name: 'twiggy',
    config: btoa(JSON.stringify({ url: address })),
  })}`,
  code: `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: 'twiggy', type: 'http', url: address }))}`,
});

export function Assistants() {
  const [address, setAddress] = useState('');
  useEffect(() => setAddress(location.origin + PATH), []); // only the browser knows where this page is
  const { claude, cursor, code } = links(address);
  return (
    <>
      <section className="card">
        <h2>Twiggy’s address</h2>
        <p>Any assistant that speaks MCP can use it. It sends you here once, to say yes.</p>
        <Copy name="address" text={address} />
      </section>
      <ul className="assistants">
        <li>
          <h3>Claude</h3>
          <p>On the web, the desktop and the phone.</p>
          <a className="button" href={claude} target="_blank" rel="noreferrer">
            Add to Claude
          </a>
        </li>
        <li>
          <h3>ChatGPT</h3>
          <p>In Settings, switch on Developer mode. Then add a plugin with the address above.</p>
        </li>
        <li>
          <h3>Cursor</h3>
          <p>Opens Cursor, which asks before it adds anything.</p>
          <a className="button" href={cursor}>
            Add to Cursor
          </a>
        </li>
        <li>
          <h3>VS Code</h3>
          <p>For Copilot in agent mode.</p>
          <a className="button" href={code}>
            Add to VS Code
          </a>
        </li>
        <li className="wide">
          <h3>Claude Code</h3>
          <p>
            Run this, then type <code>/mcp</code> and sign in.
          </p>
          <Copy name="command" text={`claude mcp add --transport http twiggy ${address}`} />
        </li>
      </ul>
    </>
  );
}
