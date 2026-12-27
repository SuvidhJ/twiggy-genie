import { readAccount } from '../../../src/auth/account.ts';
import { LONGEST_ADDRESS, readAddress, readProfile } from '../../../src/auth/profile-input.ts';
import { cuisinesFor, readOwnProfile, saveAddress, saveProfile } from '../../../src/auth/profile.ts';
import { userOf } from '../../../src/auth/session.ts';
import { Problem, readJson, route } from '../../../src/route.ts';

export const GET = route(async request => {
  const userId = await userOf(request);
  const [profile, cuisines, account] = await Promise.all([
    readOwnProfile(userId),
    cuisinesFor(userId),
    readAccount(userId),
  ]);
  return Response.json({ profile, cuisines, account });
});

export const PUT = route(async request => {
  const userId = await userOf(request);
  const body = await readJson(request);
  const profile = readProfile(body);
  if ('problem' in profile) throw new Problem(400, profile.problem);
  await saveProfile(userId, profile, { seen: Array.isArray(body.seen) ? body.seen.map(String) : undefined });
  return Response.json({ profile: await readOwnProfile(userId) });
});

/** {address}: where this order goes, without opening the whole profile. */
export const PATCH = route(async request => {
  const userId = await userOf(request);
  const address = readAddress((await readJson(request)).address);
  if (!address || address.length > LONGEST_ADDRESS)
    throw new Problem(400, `Write an address of up to ${LONGEST_ADDRESS} characters.`);
  await saveAddress(userId, address);
  const profile = await readOwnProfile(userId);
  if (!profile) throw new Problem(409, 'Finish your profile first.', 'PROFILE_MISSING');
  return Response.json({ profile });
});
