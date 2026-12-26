// The addresses under /connect that a program calls, and the one behind the Allow button.
import { OAuthError, OAuthErrorCode } from '@modelcontextprotocol/server';
import { readOwnProfile } from '../auth/profile.ts';
import { userOf } from '../auth/session.ts';
import { limiter, tooMany, visitorOf } from '../limits.ts';
import { type Handler, Problem, readJson, readText, route } from '../route.ts';
import { SCOPE } from './addresses.ts';
import { backTo, isOurs, readAsk } from './ask.ts';
import { register } from './client.ts';
import { endConnection, startConnection, useCode, useRefreshToken } from './connections.ts';

/** Claude and ChatGPT call from few addresses for everybody, so this is generous. */
const callsPerVisitor = limiter({ most: 300, perSeconds: 60 });

// No cookie counts here, so a page such as MCP Inspector may call from any site.
const HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'Content-Type, MCP-Protocol-Version',
  'cache-control': 'no-store',
};

/** OAuth has its own form for mistakes. */
const forPrograms = (handler: Handler) =>
  route(async request => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS });
    const wait = callsPerVisitor(visitorOf(request));
    if (wait) return tooMany(wait);
    try {
      return await handler(request);
    } catch (error) {
      if (!(error instanceof OAuthError)) throw error;
      return Response.json(error.toResponseObject(), { status: 400, headers: HEADERS });
    }
  });

/** Forms, not JSON: OAuth says so. */
async function readForm(request: Request) {
  const form = new URLSearchParams(await readText(request));
  return (name: string) => (form.get(name) ?? '').replaceAll('\0', ''); // Postgres cannot take a zero byte
}

export const handleRegister = forPrograms(async request => {
  const client = register(await readJson(request));
  return Response.json(
    {
      client_id: client.id,
      client_name: client.name,
      redirect_uris: client.redirectUris,
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
    },
    { status: 201, headers: HEADERS },
  );
});

export const handleToken = forPrograms(async request => {
  const read = await readForm(request);
  if (!isOurs(read('resource'))) throw new OAuthError(OAuthErrorCode.InvalidTarget, 'This resource is not ours.');
  const tokens = await exchange(read);
  if (!tokens)
    throw new OAuthError(OAuthErrorCode.InvalidGrant, 'Unknown, expired, used before or removed. Connect again.');
  return Response.json({ ...tokens, token_type: 'Bearer', expires_in: 3600, scope: SCOPE }, { headers: HEADERS });
});

function exchange(read: (name: string) => string) {
  if (read('grant_type') === 'authorization_code')
    return useCode(read('code'), read('client_id'), read('redirect_uri'), read('code_verifier'));
  if (read('grant_type') === 'refresh_token') return useRefreshToken(read('refresh_token'), read('client_id'));
  throw new OAuthError(OAuthErrorCode.UnsupportedGrantType, 'Use authorization_code or refresh_token.');
}

/** Always 200, so that nobody learns which tokens exist. */
export const handleRevoke = forPrograms(async request => {
  const read = await readForm(request);
  await endConnection(read('token'), read('client_id'));
  return new Response(null, { headers: HEADERS });
});

/** The Allow button. userOf() takes a change only from our own page, so another site cannot press it. */
export const handleAllow = route(async request => {
  const userId = await userOf(request);
  const ask = await readAsk(await readJson(request), request);
  if (ask.refused) throw new Problem(400, ask.refused.error_description);
  if (!(await readOwnProfile(userId))) throw new Problem(409, 'Finish your profile first.', 'PROFILE_MISSING');
  return Response.json({ url: backTo(ask, { code: await startConnection(userId, ask) }) });
});
