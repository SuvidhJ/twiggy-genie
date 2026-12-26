// What a person allowed. Each connection has one secret that works next: first the code, then each refresh token in
// turn. A copy that comes back later is a sign of theft, so whatever does not fit ends the whole connection.
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { db, transaction } from '../db.ts';
import { createAccessToken, hash } from '../mcp/tokens.ts';
import type { Ask } from './ask.ts';

/** `id.secret`: the id finds the connection even when the secret is an old one. */
const SHAPE = /^([\w-]{16})\.([\w-]{43})$/;
const random = (bytes: number) => randomBytes(bytes).toString('base64url');

/** The person pressed Allow. Returns the code, which works once, for five minutes. */
export async function startConnection(userId: string, { client, redirectUri, challenge }: Ask) {
  const [id, secret] = [random(12), random(32)];
  await db.query(
    `insert into connections (id, user_id, client_id, label, redirect_uri, challenge, secret_hash, expires_at)
    values ($1, $2, $3, $4, $5, $6, $7, now() + interval '5 minutes')`,
    [id, userId, client.id, client.name, redirectUri, challenge, hash(secret)],
  );
  return `${id}.${secret}`;
}

/** Exchanges a code. The verifier proves that whoever sends it is who asked for it (PKCE). */
export const useCode = (code: string, clientId: string, redirectUri: string, verifier: string) =>
  use(code, clientId, (connection, secret) => {
    const isRight =
      hash(secret) === connection.secret_hash &&
      createHash('sha256').update(verifier).digest('base64url') === connection.challenge &&
      redirectUri === connection.redirect_uri;
    return isRight ? random(32) : undefined;
  });

/**
 * Each refresh token works once. But an answer can get lost, and two windows of one assistant can ask at the same moment:
 * for one minute the token before gets the same answer again. That is why the next one is worked out, not random.
 */
export const useRefreshToken = (token: string, clientId: string) =>
  use(token, clientId, (connection, secret) => {
    const next = createHmac('sha256', process.env.BETTER_AUTH_SECRET!).update(`refresh ${secret}`).digest('base64url');
    const isCurrent = hash(secret) === connection.secret_hash;
    const isRepeat = hash(next) === connection.secret_hash && connection.is_recent;
    return !connection.challenge && (isCurrent || isRepeat) ? next : undefined;
  });

/** New tokens, or null, and then the connection is gone too. */
async function use(
  token: string,
  clientId: string,
  nextSecret: (connection: Record<string, any>, secret: string) => string | undefined,
) {
  const [, id, secret] = token.match(SHAPE) ?? [];
  if (!id || !secret) return null;
  return transaction(async tx => {
    const [connection] = await tx.query(
      `select *, refreshed_at > now() - interval '1 minute' as is_recent from connections
      where id = $1 and client_id = $2 and expires_at > now() for update`,
      [id, clientId],
    );
    const next = connection && nextSecret(connection, secret);
    if (!next) {
      await tx.query('delete from connections where id = $1', [id]);
      return null;
    }
    // Unused for 60 days, it ends.
    await tx.query(
      `update connections set challenge = null, secret_hash = $2, expires_at = now() + interval '60 days',
        refreshed_at = case when secret_hash = $2 then refreshed_at else now() end
      where id = $1`,
      [id, hash(next)],
    );
    return { access_token: await createAccessToken(connection.user_id, id, tx), refresh_token: `${id}.${next}` };
  });
}

/** The assistant signs out, with either of its tokens. */
export const endConnection = (token: string, clientId: string) =>
  db.query(
    `delete from connections where client_id = $1 and (
      id = $2 and secret_hash = $3 or id = (select connection_id from mcp_tokens where token_hash = $4))`,
    [clientId, token.match(SHAPE)?.[1], hash(token.match(SHAPE)?.[2] ?? ''), hash(token)],
  );

// ---------- The list on the profile page. A connection that never exchanged its code is not one yet.

export const listConnections = (userId: string) =>
  db.query(
    `select id, label, created_at, expires_at, true as is_connected from connections
    where user_id = $1 and challenge is null and expires_at > now() order by created_at`,
    [userId],
  );

export async function removeConnection(userId: string, id: string) {
  const removed = await db.query('delete from connections where user_id = $1 and id = $2 returning 1', [userId, id]);
  return removed.length > 0;
}
