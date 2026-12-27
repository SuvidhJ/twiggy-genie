// POST /api/eval/token: a new user with the given profile, and a token for /mcp. The hidden tests start here.
import { randomUUID } from 'node:crypto';
import { transaction } from '../db.ts';
import { limiter, tooMany, visitorOf } from '../limits.ts';
import { createTestToken } from '../mcp/tokens.ts';
import { readJson } from '../route.ts';
import { readProfile } from './profile-input.ts';
import { saveProfile } from './profile.ts';

const tokensPerVisitor = limiter({ most: 300, perSeconds: 60 });

/**
 * A list of allergies under another name, such as "allergies" or "food_allergies", must not be lost in silence: the
 * user would be shown what they cannot eat. With two such lists, both count.
 */
function withOurNames(sent: unknown): unknown {
  if (!sent || typeof sent !== 'object' || Array.isArray(sent)) return sent;
  const body = sent as Record<string, unknown>;
  const lists = Object.keys(body).filter(key => /all?erg/i.test(key) && body[key] !== null);
  return {
    ...body,
    diet: body.diet ?? body.diet_type ?? body.dietType,
    allergens: lists.length > 1 ? lists.flatMap(key => body[key]) : body[lists[0] ?? 'allergens'],
  };
}

export async function handleTestToken(request: Request): Promise<Response> {
  const wait = tokensPerVisitor(visitorOf(request));
  if (wait) return tooMany(wait);
  const profile = readProfile(withOurNames(await readJson(request)));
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
