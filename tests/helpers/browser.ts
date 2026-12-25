// A person in a browser: keeps the session cookie and sends requests from our own page.
import { randomUUID } from 'node:crypto';
import './database.ts';
import type { Handler } from '../../src/route.ts';

export const SITE = 'http://twiggy.test';
const { handleAuth } = await import('../../src/auth/session.ts');
const { PUT: putProfile } = await import('../../app/api/profile/route.ts');

type Send = { method?: string; body?: unknown; headers?: Record<string, string> };

let visitors = 0;
export class Visitor {
  cookie = '';
  /** One each: visitors who share an address also share the limit on sign-ups. */
  address = `10.0.0.${++visitors}:50123`;
  email = `${randomUUID()}@example.com`;

  async send(handler: Handler, path: string, { method = 'GET', body, headers = {} }: Send = {}) {
    const response = await handler(
      new Request(SITE + path, {
        method,
        headers: {
          'content-type': 'application/json',
          origin: SITE,
          cookie: this.cookie,
          'client-ip': this.address,
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    const cookies = response.headers.getSetCookie().map(cookie => cookie.split(';')[0]!);
    if (cookies.length) this.cookie = cookies.join('; ');
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  }

  signUp = (password = 'long enough') =>
    this.send(handleAuth, '/api/auth/sign-up/email', {
      method: 'POST',
      body: { name: 'Asha', email: this.email, password },
    });
  signIn = (password = 'long enough') =>
    this.send(handleAuth, '/api/auth/sign-in/email', { method: 'POST', body: { email: this.email, password } });
  saveProfile = (profile: object) =>
    this.send(putProfile, '/api/profile', {
      method: 'PUT',
      body: { diet: 'nonveg', city: 'Bengaluru', allergens: [], budget: 500, ...profile },
    });
}

/** Signed up, with a profile. */
export async function newVisitor(profile: object = {}) {
  const visitor = new Visitor();
  await visitor.signUp();
  await visitor.saveProfile(profile);
  return visitor;
}
