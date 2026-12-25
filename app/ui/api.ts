'use client';
// Calls our own API from the page.

export type Answer = { ok: boolean; status: number; data: any };

/** Never throws: a lost connection comes back as status 0. */
export async function api(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: object): Promise<Answer> {
  try {
    const response = await fetch(path, {
      method, headers: body && { 'content-type': 'application/json' }, body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    return { ok: response.ok, status: response.status, data: await response.json().catch(() => null) };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

export const messageOf = ({ status, data }: Answer): string =>
  data?.error ?? data?.message ?? (status === 0 ? 'No connection. Check your internet and try again.'
    : status === 429 ? 'Too many tries. Wait a few seconds.' : 'Something went wrong. Please try again.');

/** One of the shop's tools, through the same checks as in chat. */
export const shop = (tool: string, args: object = {}) => api('POST', '/api/shop', { tool, args });

export const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;
