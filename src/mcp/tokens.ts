// Tokens for /mcp. Only a hash is stored, so a copy of the database signs nobody in.
import { createHash, randomBytes } from 'node:crypto';
import { type Queryable, db } from '../db.ts';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const MOST_PER_PERSON = 10;
/** Genie's own short-lived tokens carry this label and are not shown to the user. */
const GENIE = 'genie';
const LASTS = { test: '2 days', personal: '60 days', [GENIE]: '5 minutes' } as const;

async function save(on: Queryable, userId: string, label: string, lasts: string) {
  const token = `tg_${randomBytes(24).toString('base64url')}`;
  await on.query(
    'insert into mcp_tokens (token_hash, user_id, label, expires_at) values ($1, $2, $3, now() + $4::interval)',
    [hash(token), userId, label, lasts],
  );
  return token;
}

export const createTestToken = (userId: string, on: Queryable) => save(on, userId, 'test', LASTS.test);
export const createGenieToken = (userId: string) => save(db, userId, GENIE, LASTS[GENIE]);
export const deleteToken = (token: string) => db.query('delete from mcp_tokens where token_hash = $1', [hash(token)]);

/** Whose token this is, or undefined when it is unknown, expired or removed. */
export async function readToken(token: string) {
  const [found] = await db.query(
    `select t.user_id, extract(epoch from t.expires_at)::int as expires_at,
      exists (select 1 from profiles p where p.user_id = t.user_id) as has_profile
    from mcp_tokens t where t.token_hash = $1 and t.expires_at > now() and t.revoked_at is null`,
    [hash(token)],
  );
  return (
    found && {
      userId: found.user_id as string,
      expiresAt: found.expires_at as number,
      hasProfile: found.has_profile as boolean,
    }
  );
}

// ---------- Tokens a person makes for Claude, Cursor and the like. Shown once, at most ten alive.

const ALIVE = `user_id = $1 and label <> '${GENIE}' and revoked_at is null and expires_at > now()`;

/** The new token, or null when the user already has ten. */
export async function createPersonalToken(userId: string, name: string) {
  const [{ count }] = (await db.query(`select count(*)::int from mcp_tokens where ${ALIVE}`, [userId])) as [
    { count: number },
  ];
  if (count >= MOST_PER_PERSON) return null;
  const label = name.trim().slice(0, 40);
  return save(db, userId, !label || label === GENIE ? 'My assistant' : label, LASTS.personal);
}

export const listPersonalTokens = (userId: string) =>
  db.query(
    `select left(token_hash, 12) as id, label, created_at, expires_at from mcp_tokens where ${ALIVE} order by created_at`,
    [userId],
  );

export async function removePersonalToken(userId: string, id: string) {
  const removed = await db.query(
    `update mcp_tokens set revoked_at = now() where ${ALIVE} and left(token_hash, 12) = $2 returning 1`,
    [userId, id],
  );
  return removed.length > 0;
}
