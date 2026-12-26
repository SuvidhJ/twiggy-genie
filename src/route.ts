// What every API route shares: plain JSON errors, and nothing about our insides in them.
import { randomBytes } from 'node:crypto';
import { Refusal } from './commerce/errors.ts';
import { log, since } from './log.ts';

export type Handler = (request: Request) => Promise<Response>;

/** Throw it anywhere below a route to answer with this status and message. */
export class Problem extends Error {
  status: number;
  code: string | undefined;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const unavailable = () =>
  Response.json(
    { error: 'The service is briefly unavailable. Try again in a few seconds.' },
    { status: 503, headers: { 'retry-after': '3' } },
  );

/** Every answer carries an id that is also in our log, so that a report can be followed to its cause. */
export const route =
  (handler: Handler): Handler =>
  async request => {
    const start = performance.now();
    const id = randomBytes(6).toString('hex');
    const { pathname } = new URL(request.url);
    const answer = await answerOrExplain(handler, request, `${request.method} ${pathname} (${id})`);
    log({ request: id, method: request.method, path: pathname, status: answer.status, ms: since(start) });
    const headers = new Headers(answer.headers);
    headers.set('x-request-id', id);
    return new Response(answer.body, { status: answer.status, headers });
  };

async function answerOrExplain(handler: Handler, request: Request, name: string): Promise<Response> {
  try {
    return await handler(request);
  } catch (error) {
    if (error instanceof Refusal) return Response.json(error.toResult(), { status: 409 });
    if (error instanceof Problem)
      return Response.json({ error: error.message, code: error.code }, { status: error.status });
    console.error(`${name} failed:`, error);
    return unavailable();
  }
}

const LONGEST_BODY = 100_000;

/** The request's text. Reading stops at 100 KB, so that nobody can fill our memory or keep the server busy. */
export async function readText(request: Request): Promise<string> {
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > LONGEST_BODY) throw new Problem(413, 'This request is too large.');
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

/** The request's JSON object. Broken JSON is the caller's mistake, so 400 and not 500. */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const body = parse(await readText(request));
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Problem(400, 'Send a JSON object.');
  return body;
}

function parse(text: string): any {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
