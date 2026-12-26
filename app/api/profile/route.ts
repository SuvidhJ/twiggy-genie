import { readProfile } from '../../../src/auth/profile-input.ts';
import { readOwnProfile, saveProfile } from '../../../src/auth/profile.ts';
import { userOf } from '../../../src/auth/session.ts';
import { Problem, readJson, route } from '../../../src/route.ts';

export const GET = route(async request => Response.json({ profile: await readOwnProfile(await userOf(request)) }));

export const PUT = route(async request => {
  const userId = await userOf(request);
  const body = await readJson(request);
  const profile = readProfile(body);
  if ('problem' in profile) throw new Problem(400, profile.problem);
  await saveProfile(userId, profile, { seen: Array.isArray(body.seen) ? body.seen.map(String) : undefined });
  return Response.json({ profile: await readOwnProfile(userId) });
});
