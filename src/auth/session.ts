// Who is asking? Better Auth keeps the accounts, passwords (scrypt) and session cookies.
import { betterAuth } from 'better-auth';
import { db, pool } from '../db.ts';
import { visitorOf } from '../limits.ts';
import { readToken } from '../mcp/tokens.ts';
import { Problem, readText, unavailable } from '../route.ts';

const VISITOR = 'x-visitor';
export const GUEST_EMAIL = '@guest.invalid';

const createAuth = () =>
  betterAuth({
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.APP_URL,
    database: pool,
    emailAndPassword: { enabled: true },
    user: { modelName: 'users' },
    session: { modelName: 'sessions' },
    account: { modelName: 'accounts' },
    verification: { modelName: 'verifications' },
    rateLimit: {
      enabled: process.env.RATE_LIMITS !== 'off',
      storage: 'database',
      modelName: 'rate_limits',
      // "Try it now" makes an account too. The default, 3 in 10 seconds, would turn away people who share one Wi-Fi.
      // Guessing passwords, at sign-in, keeps that default.
      customRules: { '/sign-up/email': { window: 60, max: 30 } },
    },
    advanced: { ipAddress: { ipAddressHeaders: [VISITOR] } },
  });
let created: ReturnType<typeof createAuth> | undefined;
/** Made on first use, so that the app can be built without its secrets. */
export const auth = () => (created ??= createAuth());

/** /api/auth/*. We write the visitor's address ourselves: a forged one would dodge the limit on password guessing. */
export async function handleAuth(request: Request) {
  const headers = new Headers(request.headers);
  headers.set(VISITOR, visitorOf(request));
  const body = request.method === 'POST' ? await readText(request) : undefined;
  const leaving = new URL(request.url).pathname.endsWith('/sign-out') ? await visitorWith(headers) : undefined;
  const response = await auth().handler(new Request(request.url, { method: request.method, headers, body }));
  if (response.ok && leaving?.email.endsWith(GUEST_EMAIL)) await disconnectAssistants(leaving.id);
  return response.status === 500 ? unavailable() : response; // it answers an empty 500 when the database is away
}

/** A guest who logs out cannot come back to remove an assistant, so none may go on ordering for them. */
async function disconnectAssistants(userId: string) {
  await db.query('delete from connections where user_id = $1', [userId]);
  await db.query('delete from mcp_tokens where user_id = $1', [userId]);
}

/** Who is signed in with this cookie, or undefined. Only for reading: a change needs userOf(). */
export const visitorWith = async (headers: Headers) => (await auth().api.getSession({ headers }))?.user;

/**
 * The signed-in user's id, or a 401. A change must come from our own page: Better Auth checks that only for its own routes.
 * With `orToken`, a token for /mcp works too, so that scripts and the evals can talk to Genie.
 */
export async function userOf(request: Request, { orToken = false } = {}): Promise<string> {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (orToken && token) {
    const owner = await readToken(token);
    if (owner) return owner.userId;
  } else if (['GET', 'HEAD'].includes(request.method) || request.headers.get('origin') === process.env.APP_URL) {
    const user = await visitorWith(request.headers);
    if (user) return user.id;
  }
  throw new Problem(401, 'Please sign in.', 'SIGN_IN');
}
