// The doors to /mcp and /connect/mcp: check where a request comes from and whose token it carries, then hand it to the MCP
// library. Behind both are the same tools. Only the tokens differ, and what someone without one is told.
import { OAuthError, OAuthErrorCode, requireBearerAuth } from '@modelcontextprotocol/server';
import { SCOPE, resourceMetadata } from '../connect/addresses.ts';
import { retryOnce } from '../db.ts';
import { callsPerUser, tooMany } from '../limits.ts';
import { readText } from '../route.ts';
import { mcpHandler } from './server.ts';
import { readToken } from './tokens.ts';

type SignIn = ReturnType<typeof requireBearerAuth>;

/** With a token that the person pasted, or Genie's own. */
export const handleMcp = (request: Request) => handle(request, pasted);
/** With a token from pressing Allow. The 401 says where to ask for one. */
export const handleConnectedMcp = (request: Request) =>
  handle(
    request,
    requireBearerAuth({ verifier: CONNECTED, requiredScopes: [SCOPE], resourceMetadataUrl: resourceMetadata() }),
  );

async function handle(request: Request, signIn: SignIn): Promise<Response> {
  const origin = request.headers.get('origin');
  if (origin !== null && !isAllowed(origin)) {
    console.warn('mcp: refused origin', origin.slice(0, 100));
    return Response.json(
      { jsonrpc: '2.0', error: { code: -32000, message: 'Origin not allowed' }, id: null },
      { status: 403 },
    );
  }
  // Browsers ask first, and without a token, so this comes before the token check.
  const response =
    request.method === 'OPTIONS'
      ? new Response(null, { status: 204, headers: PREFLIGHT })
      : await answer(request, signIn);
  return origin === null
    ? response
    : withHeaders(response, {
        'access-control-allow-origin': origin,
        'access-control-expose-headers': 'WWW-Authenticate',
        vary: 'Origin',
      });
}

// The MCP standard says a server must refuse web pages it does not know. Programs send no origin at all.
function isAllowed(origin: string) {
  return (
    origin === process.env.APP_URL ||
    origin === 'vscode-file://vscode-app' || // Cursor's desktop app
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
  );
}

const PREFLIGHT = {
  'access-control-allow-methods': 'POST',
  'access-control-allow-headers':
    'Authorization, Content-Type, Accept, MCP-Protocol-Version, Mcp-Method, Mcp-Name, Mcp-Session-Id, Last-Event-ID',
};

const verifier = (connected: boolean) => ({
  async verifyAccessToken(token: string) {
    const owner = await retryOnce(() => readToken(token, { connected }));
    if (!owner) throw new OAuthError(OAuthErrorCode.InvalidToken, 'This token is unknown, expired or removed.');
    return { token, clientId: 'twiggy', scopes: [SCOPE], expiresAt: owner.expiresAt, extra: owner };
  },
});
const CONNECTED = verifier(true);
const pasted = requireBearerAuth({ verifier: verifier(false) });

async function answer(request: Request, signIn: SignIn) {
  const authInfo = await signIn(request);
  if (authInfo instanceof Response) return authInfo; // 401
  const wait = callsPerUser((authInfo.extra as { userId: string }).userId);
  if (wait) return tooMany(wait);
  if (request.method !== 'POST') return mcpHandler.fetch(request, { authInfo });

  // The library answers 406 unless a caller accepts both JSON and event streams. A plain script rarely says so,
  // so we say it for them, and give them JSON when they did not ask for a stream.
  const wantsStream = (request.headers.get('accept') ?? '').includes('text/event-stream');
  const headers = new Headers(request.headers);
  headers.set('accept', 'application/json, text/event-stream');
  headers.set('content-type', 'application/json');
  const body = await readText(request);
  const response = await mcpHandler.fetch(new Request(request.url, { method: 'POST', headers, body }), { authInfo });
  const isStream = (response.headers.get('content-type') ?? '').includes('event-stream');
  if (wantsStream || !isStream) return response;
  const answers = answersIn(await response.text());
  // An older client may send several calls at once, as a list. Then it gets a list back.
  return Response.json(body.trimStart().startsWith('[') ? answers : answers.at(-1), { status: response.status });
}

/** An event stream is blocks of "data:" lines. The answers are the messages with an id; the others are progress notes. */
function answersIn(stream: string) {
  return stream
    .split(/\r?\n\r?\n/)
    .map(block =>
      block
        .split(/\r?\n/)
        .filter(line => line.startsWith('data:'))
        .map(line => line.slice(5))
        .join('\n'),
    )
    .filter(data => data.trim())
    .map(data => JSON.parse(data))
    .filter(message => 'id' in message);
}

function withHeaders(response: Response, extra: Record<string, string>) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(extra)) headers.set(name, value);
  return new Response(response.body, { status: response.status, headers });
}
