// The assistant that asks for access: what it is called, and where the answer may be sent.
import { OAuthError, OAuthErrorCode } from '@modelcontextprotocol/server';
import { fetchPublicJson } from './fetch-public.ts';

export type Client = { id: string; name: string; redirectUris: string[] };

// Anybody can register, so a stranger could name an address of their own, send a user our real page, and receive the
// code when they press Allow. So answers go only to a program on the user's own computer or to an assistant we know.
// For any other assistant there is /mcp with a token.
const KNOWN = [
  /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/[^#\\\s\p{C}]*)?$/u, // Claude Code, Cursor, VS Code, MCP Inspector
  /^https:\/\/claude\.(ai|com)\/api\/mcp\/auth_callback$/,
  /^https:\/\/chatgpt\.com\/(connector_platform_oauth_redirect|connector\/oauth\/[\w-]+)$/,
  /^https:\/\/(insiders\.)?vscode\.dev\/redirect$/,
  /^https:\/\/www\.cursor\.com\/agents\/mcp\/oauth\/callback$/,
  /^cursor:\/\/anysphere\.cursor-mcp\/oauth\/callback$/,
];
const known = (sent: unknown): string[] =>
  Array.isArray(sent)
    ? sent
        .filter(
          uri => typeof uri === 'string' && uri.length < 300 && URL.canParse(uri) && KNOWN.some(each => each.test(uri)),
        )
        .slice(0, 10)
    : [];

/** A program on a computer takes whichever port is free, so there the port may differ (RFC 8252). */
const withoutPort = (uri: string) => uri.replace(/^(http:\/\/[^/]+?):\d+(?=\/|$)/, '$1');
export const mayAnswerAt = (client: Client, uri: string) =>
  known([uri]).length === 1 && client.redirectUris.some(each => withoutPort(each) === withoutPort(uri));

/** For the person who decides. Names can lie, this cannot. */
export function placeOf(redirectUri: string) {
  const { protocol, hostname } = new URL(redirectUri);
  if (protocol === 'http:') return `a program on this computer (${hostname})`;
  return protocol === 'cursor:' ? 'the Cursor app on this computer' : hostname;
}

/** One short line, without invisible letters that could turn the text around. */
const nameOf = (sent: unknown) =>
  (typeof sent === 'string' ? sent : '')
    .replace(/[\p{C}\s]+/gu, ' ')
    .trim()
    .slice(0, 40) || 'An assistant';

// ---------- Two ways to say who you are

/**
 * POST /connect/register. We store nothing: the id holds the registration itself (RFC 7591, A.5.2). It needs no
 * signature, because whoever changes one could as well register again, and it is checked again each time it is used.
 */
export function register(sent: Record<string, unknown>): Client {
  const [name, redirectUris] = [nameOf(sent.client_name), known(sent.redirect_uris)];
  if (!redirectUris.length)
    throw new OAuthError(
      OAuthErrorCode.InvalidRedirectUri,
      'We do not know any of these redirect_uris. Use /mcp with a token instead.',
    );
  return { id: Buffer.from(JSON.stringify([name, redirectUris])).toString('base64url'), name, redirectUris };
}

function readRegistration(id: string): Client {
  if (!/^[\w-]+$/.test(id)) throw new Error('not one of our ids');
  const [name, redirectUris] = JSON.parse(Buffer.from(id, 'base64url').toString());
  return { id, name: nameOf(name), redirectUris: known(redirectUris) };
}

/** The id is the address of a document about the assistant, which must name that same address. */
async function readDocument(id: string): Promise<Client> {
  const document = await fetchPublicJson(id);
  if (document?.client_id !== id) throw new Error('the document has another client_id');
  return { id, name: nameOf(document.client_name), redirectUris: known(document.redirect_uris) };
}

/** Throws when the id is not one we can read. */
export const readClient = async (id: string) => (id.startsWith('https://') ? readDocument(id) : readRegistration(id));
