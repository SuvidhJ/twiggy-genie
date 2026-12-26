// POST /api/eval/token: a new user with the given profile, and a token for /mcp. The hidden tests start here.
import { randomUUID } from 'node:crypto';
import { transaction } from '../db.ts';
import { limiter, tooMany, visitorOf } from '../limits.ts';
import { createTestToken } from '../mcp/tokens.ts';
import { readJson } from '../route.ts';
import { readProfile } from './profile-input.ts';
import { saveProfile } from './profile.ts';

const tokensPerVisitor = limiter({ most: 300, perSeconds: 60 });

export async function handleTestToken(request: Request): Promise<Response> {
  const wait = tokensPerVisitor(visitorOf(request));
  if (wait) return tooMany(wait);
  const profile = readProfile(await readJson(request));
  if ('problem' in profile) return Response.json({ error: profile.problem }, { status: 400 });

  // Always a new user, with no way to sign in on the website and no link to a real one.
  const token = await transaction(async tx => {
    const id = `eval_${randomUUID()}`;
    await tx.query('insert into users (id, name, email, "emailVerified", is_eval) values ($1, $2, $3, false, true)', [
      id,
      'Test user',
      `${id}@eval.invalid`,
    ]);
    await saveProfile(id, profile, { on: tx });
    return createTestToken(id, tx);
  });
  return Response.json({ token }, { headers: { 'cache-control': 'no-store' } });
}
