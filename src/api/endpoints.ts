// The REST API: which address leads to which tool. Rules, inputs and answers are those of the tool, so the API and MCP
// cannot drift apart.
import type { ToolName } from '../mcp/outputs.ts';

export type Endpoint = {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  tool: ToolName;
  summary: string;
  /** Inputs that the address already decides. */
  fixed?: Record<string, unknown>;
  /** 200 unless something is made. */
  status?: number;
};

export const BASE = '/api/v1';

export const ENDPOINTS: Endpoint[] = [
  { method: 'GET', path: '/restaurants', tool: 'search_restaurants', summary: 'Search dishes and restaurants' },
  { method: 'GET', path: '/restaurants/{restaurant_id}/menu', tool: 'get_menu', summary: 'One menu, for this user' },
  { method: 'GET', path: '/dishes/{dish_id}/swaps', tool: 'suggest_swaps', summary: 'What could replace a dish' },
  { method: 'GET', path: '/cart', tool: 'view_cart', summary: 'The cart' },
  { method: 'POST', path: '/cart/items', tool: 'add_to_cart', summary: 'Add a dish' },
  { method: 'PUT', path: '/cart/items/{dish_id}', tool: 'update_cart', summary: 'Set the portions of a dish' },
  {
    method: 'DELETE',
    path: '/cart/items/{dish_id}',
    tool: 'update_cart',
    summary: 'Take a dish out',
    fixed: { quantity: 0 },
  },
  {
    method: 'POST',
    path: '/orders/preview',
    tool: 'preview_order',
    summary: 'See the order and get a confirmation_id',
    status: 201,
  },
  { method: 'POST', path: '/orders', tool: 'place_order', summary: 'Place the previewed order', status: 201 },
  { method: 'GET', path: '/orders', tool: 'get_order_history', summary: 'Past orders and the usual one' },
  { method: 'GET', path: '/orders/{order_id}', tool: 'track_order', summary: 'Where an order is' },
  { method: 'POST', path: '/orders/{order_id}/cancel', tool: 'cancel_order', summary: 'Cancel before cooking starts' },
  { method: 'GET', path: '/profile', tool: 'get_profile', summary: 'Diet, allergens, city and budget' },
  { method: 'POST', path: '/profile/allergens', tool: 'avoid_allergen', summary: 'Avoid one more allergen' },
];

/** A refusal is an answer, so its code says why; the status sorts it for programs. */
export const STATUS: Record<string, number> = {
  INVALID_INPUT: 400,
  INVALID_FILTER: 400,
  INVALID_QUANTITY: 400,
  INVALID_CONFIRMATION: 400,
  EMPTY_QUERY: 400,
  UNKNOWN_ALLERGEN: 400,
  NOT_FOUND: 404,
  NOT_IN_CART: 404,
  CONFIRMATION_EXPIRED: 410,
  ALLERGEN_BLOCKED: 422,
  DIET_BLOCKED: 422,
  INTERNAL_ERROR: 503,
}; // every other refusal is a 409: the request is fine, the state is not

/** The request that runs a tool: what our page sends. */
export function requestFor(tool: ToolName, args: object = {}) {
  const { method, path } = ENDPOINTS.find(endpoint => endpoint.tool === tool)!;
  const rest = new Map(Object.entries(args).filter(([, value]) => value !== undefined && value !== ''));
  const address = path.replace(/{(.+?)}/g, (_, name) => {
    const value = String(rest.get(name));
    rest.delete(name);
    return encodeURIComponent(value);
  });
  if (method !== 'GET') return { method, path: BASE + address, body: Object.fromEntries(rest) };
  const query = new URLSearchParams([...rest].map(([name, value]) => [name, String(value)]));
  return { method, path: `${BASE}${address}${rest.size ? `?${query}` : ''}` };
}

/** A broken address leads nowhere, so it may stay as it is. */
function decoded(part: string) {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** The endpoint for a request, with what its address holds. Undefined with the allowed methods when only those fit. */
export function findEndpoint(method: string, path: string) {
  const here = path.split('/').filter(Boolean).map(decoded);
  const allowed: string[] = [];
  for (const endpoint of ENDPOINTS) {
    const parts = endpoint.path.split('/').filter(Boolean);
    const inPath: Record<string, string> = {};
    const fits =
      parts.length === here.length &&
      parts.every((part, i) => {
        const name = /^{(.+)}$/.exec(part)?.[1];
        if (name) inPath[name] = here[i]!;
        return name || part === here[i];
      });
    if (!fits) continue;
    if (endpoint.method === method) return { endpoint, inPath, allowed };
    allowed.push(endpoint.method);
  }
  return { endpoint: undefined, inPath: {}, allowed };
}
