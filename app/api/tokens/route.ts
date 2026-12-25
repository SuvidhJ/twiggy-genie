import { readOwnProfile } from '../../../src/auth/profile.ts';
import { userOf } from '../../../src/auth/session.ts';
import { createPersonalToken, listPersonalTokens, removePersonalToken } from '../../../src/mcp/tokens.ts';
import { Problem, readJson, route } from '../../../src/route.ts';

export const GET = route(async request => Response.json({ tokens: await listPersonalTokens(await userOf(request)) }));

export const POST = route(async request => {
  const userId = await userOf(request);
  if (!(await readOwnProfile(userId))) throw new Problem(409, 'Finish your profile first.', 'PROFILE_MISSING');
  const token = await createPersonalToken(userId, String((await readJson(request)).label ?? ''));
  if (!token) throw new Problem(409, 'You have ten tokens. Remove one first.');
  return Response.json({ token }, { headers: { 'cache-control': 'no-store' } });
});

export const DELETE = route(async request => {
  const removed = await removePersonalToken(await userOf(request), String((await readJson(request)).id ?? ''));
  if (!removed) throw new Problem(404, 'Not found.');
  return Response.json({ ok: true });
});
