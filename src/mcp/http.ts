// The door to /mcp: checks where a request comes from and whose token it carries, then hands it to the MCP library.
import { OAuthError, OAuthErrorCode, requireBearerAuth } from '@modelcontextprotocol/server';
import { retryOnce } from '../db.ts';
import { limiter, tooMany } from '../limits.ts';
import { readText } from '../route.ts';
import { mcpHandler } from './server.ts';
import { readToken } from './tokens.ts';

const callsPerUser = limiter({ most: 600, perSeconds: 60 });

export async function handleMcp(request: Request): Promise<Response> {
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
    request.method === 'OPTIONS' ? new Response(null, { status: 204, headers: PREFLIGHT }) : await answer(request);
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

const signIn = requireBearerAuth({
  verifier: {
    async verifyAccessToken(token) {
      const owner = await retryOnce(() => readToken(token));
      if (!owner) throw new OAuthError(OAuthErrorCode.InvalidToken, 'This token is unknown, expired or removed.');
      return { token, clientId: 'twiggy', scopes: [], expiresAt: owner.expiresAt, extra: owner };
    },
  },
});

async function answer(request: Request) {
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
  const response = await mcpHandler.fetch(
    new Request(request.url, { method: 'POST', headers, body: await readText(request) }),
    { authInfo },
  );
  const isStream = (response.headers.get('content-type') ?? '').includes('event-stream');
  return wantsStream || !isStream
    ? response
    : Response.json(lastAnswer(await response.text()), { status: response.status });
}

/** An event stream is blocks of "data:" lines. The answer is the message with an id; the others are progress notes. */
function lastAnswer(stream: string) {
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
    .findLast(message => 'id' in message);
}

function withHeaders(response: Response, extra: Record<string, string>) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(extra)) headers.set(name, value);
  return new Response(response.body, { status: response.status, headers });
}
