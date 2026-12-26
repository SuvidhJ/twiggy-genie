'use client';
// Calls our own API from the page.
import { requestFor } from '../../src/api/endpoints.ts';
import type { ToolName } from '../../src/mcp/outputs.ts';

export { rupees } from '../../src/genie/lines.ts';

export type Answer = { ok: boolean; status: number; data: any };

/** Never throws: a lost connection comes back as status 0. */
export async function api(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: object,
): Promise<Answer> {
  try {
    const response = await fetch(path, {
      method,
      headers: body && { 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    return { ok: response.ok, status: response.status, data: await response.json().catch(() => null) };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

/** Refusals are worded for an assistant. These are for the person at the page. */
const FOR_PEOPLE: Record<string, string> = {
  INVALID_QUANTITY: 'You can order 1 to 50 of a dish.',
  RESTAURANT_CLOSED: 'This restaurant has just closed.',
  ALLERGEN_BLOCKED: 'Not added: it contains something you avoid.',
  DIET_BLOCKED: 'Not added: it does not fit your diet.',
  CANNOT_CANCEL: 'This order can no longer be cancelled.',
  GROUP_OPEN: 'Friends have added dishes from the restaurant in your cart. End the group order first.',
  NOT_IN_CART: 'That dish is no longer in your cart.',
  EMPTY_QUERY: 'Type the name of a dish, a cuisine or a restaurant.',
};

export const messageOf = ({ status, data }: Answer): string =>
  FOR_PEOPLE[data?.code] ??
  data?.error ??
  data?.message ??
  (status === 0
    ? 'No connection. Check your internet and try again.'
    : status === 429
      ? 'Too many tries. Wait a few seconds.'
      : 'Something went wrong. Please try again.');

/** One of the shop's tools, by its REST address: the same checks as in chat. */
export function shop(tool: ToolName, args?: object) {
  const { method, path, body } = requestFor(tool, args);
  return api(method, path, body);
}
