// A guest has a real account with a made-up email. Here it gets an email and a password, so that it can be kept.
import { z } from 'zod';
import { transaction } from '../db.ts';
import { limiter, tooMany, visitorOf } from '../limits.ts';
import { Problem, readJson } from '../route.ts';
import { auth, userOf } from './session.ts';

const GUEST_EMAIL = '@guest.invalid';
/** The same check as Better Auth's login: an email it refuses there must not be saved here. */
const isEmail = (text: string) => z.email().safeParse(text).success && text.length <= 254;
const isTaken = (error: any): boolean => error?.code === '23505';
const triesPerVisitor = limiter({ most: 10, perSeconds: 60 });

export async function readAccount(userId: string) {
  const user = await (await auth().$context).internalAdapter.findUserById(userId);
  const isGuest = !user || user.email.endsWith(GUEST_EMAIL);
  return { is_guest: isGuest, email: isGuest ? null : user.email };
}

/** POST /api/account {name, email, password}: only for a guest. The cart, orders and chats stay where they are. */
export async function handleKeepAccount(request: Request) {
  const wait = triesPerVisitor(visitorOf(request));
  if (wait) return tooMany(wait);
  const userId = await userOf(request);
  const body = await readJson(request);
  const [name, password] = [String(body.name ?? '').trim(), String(body.password ?? '')];
  const email = String(body.email ?? '')
    .trim()
    .toLowerCase();
  if (!name || name.length > 60 || name.includes('\0')) throw new Problem(400, 'Write your name, up to 60 characters.');
  if (!isEmail(email) || email.endsWith('.invalid'))
    throw new Problem(400, 'That does not look like an email address.');
  if (password.length < 8 || password.length > 128) throw new Problem(400, 'Use a password of 8 to 128 characters.');

  const hash = await (await auth().$context).password.hash(password);
  try {
    await transaction(async tx => {
      const changed = await tx.query(
        `update users set name = $2, email = $3, "updatedAt" = now() where id = $1 and email like $4 returning 1`,
        [userId, name, email, `%${GUEST_EMAIL}`],
      );
      if (!changed.length) throw new Problem(409, 'This account already has an email and a password.');
      await tx.query(
        `update accounts set password = $2, "updatedAt" = now() where "userId" = $1 and "providerId" = 'credential'`,
        [userId, hash],
      );
    });
  } catch (error) {
    if (isTaken(error)) throw new Problem(409, 'There is already an account with this email. Log in with it instead.');
    throw error;
  }
  return Response.json({ is_guest: false, email });
}
