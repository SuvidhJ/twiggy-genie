// "May I act for this person?": reads what an assistant asks for at /connect/authorize, and writes the answer to it.
import { limiter, visitorOf } from '../limits.ts';
import { Problem } from '../route.ts';
import { issuer, resource } from './addresses.ts';
import { type Client, mayAnswerAt, readClient } from './client.ts';

export type Ask = { client: Client; redirectUri: string; challenge: string; state: string | undefined };
type Refused = { error: string; error_description: string };

/** Each one can make us fetch a document from another server. */
const asksPerVisitor = limiter({ most: 60, perSeconds: 60 });

/**
 * When we cannot tell who asks or where the answer may go, only the person is told: a Problem. Any other mistake is the
 * assistant's, and `refused` is for it.
 */
export async function readAsk(
  sent: Record<string, unknown>,
  from: Pick<Request, 'headers'>,
): Promise<Ask & { refused?: Refused }> {
  if (asksPerVisitor(visitorOf(from))) throw new Problem(429, 'Too many tries. Wait a minute.');
  const read = (name: string) => (typeof sent[name] === 'string' ? sent[name] : '');
  const client = await readClient(read('client_id')).catch(error => {
    console.warn('connect: unreadable client_id:', error.message);
    throw new Problem(400, 'We could not check which assistant is asking. Start again from the assistant.');
  });
  const redirectUri = read('redirect_uri');
  if (!mayAnswerAt(client, redirectUri))
    throw new Problem(
      400,
      'This assistant wants its answer sent to an address that we do not know, so we stopped here.',
    );

  const ask = { client, redirectUri, challenge: read('code_challenge'), state: read('state') || undefined };
  return { ...ask, refused: whatIsWrong(read) };
}

function whatIsWrong(read: (name: string) => string): Refused | undefined {
  const wrong = (error: string, error_description: string) => ({ error, error_description });
  if (read('response_type') !== 'code') return wrong('unsupported_response_type', 'Use response_type=code.');
  if (read('code_challenge_method') !== 'S256' || !/^[\w-]{43}$/.test(read('code_challenge')))
    return wrong('invalid_request', 'Send a code_challenge made with S256.');
  if (!isOurs(read('resource'))) return wrong('invalid_target', `The resource here is ${resource()}.`);
}

/** Older assistants do not name the resource. One that does must mean us. */
export const isOurs = (named: string) => !named || URL.parse(named)?.href === resource();

/** The address that takes the person back to the assistant, with our answer. `iss` says that it comes from us. */
export function backTo({ redirectUri, state }: Ask, answer: { code: string } | Refused) {
  const url = new URL(redirectUri);
  for (const [name, value] of Object.entries({ ...answer, state, iss: issuer() }))
    if (value !== undefined) url.searchParams.set(name, value);
  return url.href;
}
export const CANCELLED = { error: 'access_denied', error_description: 'The user pressed Cancel.' };
