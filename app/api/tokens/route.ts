import { readOwnProfile } from '../../../src/auth/profile.ts';
import { userOf } from '../../../src/auth/session.ts';
import { listConnections, removeConnection } from '../../../src/connect/connections.ts';
import { createPersonalToken, listPersonalTokens, removePersonalToken } from '../../../src/mcp/tokens.ts';
import { Problem, readJson, route } from '../../../src/route.ts';

export const GET = route(async request => {
  const userId = await userOf(request);
  const [tokens, connections] = await Promise.all([listPersonalTokens(userId), listConnections(userId)]);
  return Response.json({ tokens: [...tokens, ...connections] });
});

export const POST = route(async request => {
  const userId = await userOf(request);
  if (!(await readOwnProfile(userId))) throw new Problem(409, 'Finish your profile first.', 'PROFILE_MISSING');
  const token = await createPersonalToken(userId, String((await readJson(request)).label ?? ''));
  if (!token) throw new Problem(409, 'You have ten tokens. Remove one first.');
  return Response.json({ token }, { headers: { 'cache-control': 'no-store' } });
});

export const DELETE = route(async request => {
  const userId = await userOf(request);
  const id = String((await readJson(request)).id ?? '');
  if (!(await removePersonalToken(userId, id)) && !(await removeConnection(userId, id)))
    throw new Problem(404, 'Not found.');
  return Response.json({ ok: true });
});
