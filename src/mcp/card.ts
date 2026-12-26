// The card that Claude, ChatGPT and others show in place of JSON: https://github.com/modelcontextprotocol/ext-apps
// One page for all tools, and it holds no user's data: the host hands it the answer of the tool that was called.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { McpServer } from '@modelcontextprotocol/server';
import type { ToolName } from './outputs.ts';

const URI = 'ui://twiggy/card.html';
const WITH_CARD: ToolName[] = [
  'search_restaurants',
  'get_menu',
  'add_to_cart',
  'update_cart',
  'view_cart',
  'preview_order',
  'place_order',
  'track_order',
];
/** Goes with the tool in tools/list. An app that does not know it passes over it. */
export const cardFor = (tool: ToolName) => (WITH_CARD.includes(tool) ? { ui: { resourceUri: URI } } : undefined);

/** The host blocks everything that is not listed here, so the card can reach no other site at all. */
const META = { ui: { csp: { connectDomains: [], resourceDomains: [] }, prefersBorder: true } };

export function registerCard(server: McpServer) {
  const type = { mimeType: 'text/html;profile=mcp-app', _meta: META };
  const about = { title: 'Twiggy', description: 'Dishes, the cart, the order and where it is' };
  server.registerResource('card', URI, { ...about, ...type }, () => ({
    contents: [{ uri: URI, text: page(), ...type }],
  }));
}

let made: string | undefined;
/** The page must come in one piece, so its files are put together here, once. */
export const page = () =>
  (made ??= read('card.html')
    .replace('/* card.css */', () => read('card.css'))
    .replace('/* card.js */', () =>
      SCRIPTS.map(read)
        .join('\n')
        .replace(IMPORTS, '')
        .replace(/^export /gm, ''),
    ));

/** Each file imports from the ones before it. In one script the names are simply there. */
const SCRIPTS = ['host.js', 'elements.js', 'words.js', 'screens.js', 'card.js'];
const IMPORTS = /^import .*;\n/gm;
const read = (file: string) => readFileSync(join(process.cwd(), 'src/mcp/card', file), 'utf8');
