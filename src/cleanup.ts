// What has expired is of no use to anyone, so it does not stay in the database.
import { db } from './db.ts';

const EXPIRED = [
  "delete from mcp_tokens where expires_at < now() - interval '1 day' or revoked_at < now() - interval '1 day'",
  'delete from connections where expires_at < now()',
  'delete from sessions where "expiresAt" < now()',
  'delete from verifications where "expiresAt" < now()',
  `delete from rate_limits where "lastRequest" < (extract(epoch from now()) - 86400) * 1000`,
];

export async function cleanUp() {
  for (const statement of EXPIRED) await db.query(statement);
}

/** Now and then, for as long as the app runs. A failure only means that it happens later. */
export function keepClean(everyMs = 6 * 60 * 60_000) {
  const run = () => cleanUp().catch(error => console.error('cleanup failed:', error.message));
  setTimeout(run, 60_000).unref();
  setInterval(run, everyMs).unref();
}
