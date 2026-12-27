// Tokens for /mcp and /connect/mcp. Only a hash is stored, so a copy of the database signs nobody in.
import { createHash, randomBytes } from 'node:crypto';
import { type Queryable, db } from '../db.ts';

export const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const MOST_PER_PERSON = 10;
/** Genie's own short-lived tokens carry this label and are not shown to the user. */
const GENIE = 'genie';
const LASTS = { test: '2 days', personal: '60 days', connection: '1 hour', [GENIE]: '5 minutes' } as const;

async function save(on: Queryable, userId: string, label: string, lasts: string, connectionId?: string) {
  const token = `tg_${randomBytes(24).toString('base64url')}`;
  await on.query(
    `insert into mcp_tokens (token_hash, user_id, label, expires_at, connection_id)
    values ($1, $2, $3, now() + $4::interval, $5)`,
    [hash(token), userId, label, lasts, connectionId],
  );
  return token;
}

export const createTestToken = (userId: string, on: Queryable) => save(on, userId, 'test', LASTS.test);
export const createGenieToken = (userId: string) => save(db, userId, GENIE, LASTS[GENIE]);
/** For an assistant that the person connected by pressing Allow (src/connect). It asks for a new one every hour. */
export const createAccessToken = (userId: string, connectionId: string, on: Queryable) =>
  save(on, userId, 'connection', LASTS.connection, connectionId);
export const deleteToken = (token: string) => db.query('delete from mcp_tokens where token_hash = $1', [hash(token)]);

/**
 * Whose token this is, or undefined when it is unknown, expired or removed. A token works only at the address it was made
 * for: an assistant's at /connect/mcp, every other one at /mcp and the REST API.
 */
export async function readToken(token: string, { connected = false } = {}) {
  const [found] = await db.query(
    `select t.user_id, extract(epoch from t.expires_at)::int as expires_at,
      exists (select 1 from profiles p where p.user_id = t.user_id) as has_profile
    from mcp_tokens t where t.token_hash = $1 and t.expires_at > now() and t.revoked_at is null
      and (t.connection_id is not null) = $2`,
    [hash(token), connected],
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

const ALIVE = `user_id = $1 and label <> '${GENIE}' and connection_id is null and revoked_at is null and expires_at > now()`;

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
