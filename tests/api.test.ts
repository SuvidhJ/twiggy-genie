// The REST API: every endpoint ends in the tool of the same rules, for a cookie and for a token.
import { owner } from './helpers/database.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newVisitor } from './helpers/browser.ts';
import { newToken } from './helpers/mcp.ts';
import { press, shop } from './helpers/shop.ts';

const { ENDPOINTS } = await import('../src/api/endpoints.ts');
const { TOOLS } = await import('../src/mcp/tools.ts');
const { GET: rest } = await import('../app/api/v1/[[...path]]/route.ts');

const program =
  (token: string | null) =>
  async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const response = await rest(
      new Request(`http://twiggy.test/api/v1${path}`, {
        method,
        headers: { ...(token && { authorization: `Bearer ${token}` }), ...headers },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      }),
    );
    return { status: response.status, headers: response.headers, body: (await response.json()) as any };
  };

test('a list in an address may be repeated or joined by commas', async () => {
  const call = program(await newToken());
  const repeated = await call('GET', '/restaurants?query=biryani&exclude=chicken&exclude=mutton');
  const joined = await call('GET', '/restaurants?query=biryani&exclude=chicken,mutton');
  assert.equal(repeated.status, 200);
  assert.deepEqual(repeated.body, joined.body);
  assert.ok(!/chicken|mutton/i.test(JSON.stringify(repeated.body.restaurants)));
});

test('a program finds food, orders it, follows it and cancels it', async () => {
  const call = program(await newToken());
  const found = await call('GET', '/restaurants?query=masala%20dosa&max_price=300');
  assert.equal(found.status, 200);
  const [place] = found.body.restaurants;
  assert.ok(place.dishes.every((dish: any) => dish.price <= 300));
  assert.equal((await call('GET', `/restaurants/${place.id}/menu`)).body.restaurant.id, place.id);

  const dish_id = place.dishes[0].id;
  assert.equal((await call('POST', '/cart/items', { dish_id, quantity: 2 })).body.items[0].quantity, 2);
  assert.equal((await call('PUT', `/cart/items/${dish_id}`, { quantity: 1 })).body.items[0].quantity, 1);
  assert.equal((await call('GET', '/cart')).body.items.length, 1);

  const preview = await call('POST', '/orders/preview');
  assert.deepEqual([preview.status, preview.body.status], [201, 'NOT_PLACED']);
  const yes = { confirmation_id: preview.body.confirmation_id };
  const placed = await call('POST', '/orders', yes);
  assert.deepEqual([placed.status, placed.body.status], [201, 'PLACED']);
  assert.equal((await call('POST', '/orders', yes)).body.order_id, placed.body.order_id, 'sent twice, ordered once');

  const head = await rest(new Request('http://twiggy.test/api/v1/openapi.json', { method: 'HEAD' }));
  assert.equal(head.status, 200);
  const [order] = (await call('GET', '/orders')).body.orders;
  assert.equal(order.order_id, placed.body.order_id);
  assert.equal(order.items[0].price * order.items[0].quantity, placed.body.total, 'a receipt adds up');
  assert.equal((await call('GET', `/orders/${order.order_id}`)).body.status, 'PLACED');
  assert.equal((await call('POST', `/orders/${order.order_id}/cancel`)).body.status, 'CANCELLED', 'without a body');
});

test('the status says what kind of refusal it is, and the code which one', async () => {
  const call = program(await newToken({ diet: 'veg', allergens: ['peanut'] }));
  const {
    rows: [peanut],
  } = await owner.query(`select d.id from dishes d join restaurants r on r.id = d.restaurant_id
    where r.city = 'Bengaluru' and r.is_open and 'peanut' = any(d.allergens::text[]) and d.veg_type = 'veg' limit 1`);
  const expected: [string, string, unknown, number, string | undefined][] = [
    ['POST', '/cart/items', { dish_id: peanut.id }, 422, 'ALLERGEN_BLOCKED'],
    ['POST', '/cart/items', {}, 400, 'INVALID_INPUT'],
    ['POST', '/cart/items', '{broken', 400, undefined],
    ['GET', '/restaurants/R999999/menu', undefined, 404, 'NOT_FOUND'],
    ['GET', '/restaurants?max_price=cheap', undefined, 400, 'INVALID_FILTER'],
    ['POST', '/orders/preview', undefined, 409, 'CART_EMPTY'],
    ['POST', '/orders', { confirmation_id: 'made up' }, 400, 'INVALID_CONFIRMATION'],
    ['GET', '/nothing', undefined, 404, undefined],
    ['GET', '/orders/%E0%A4%A', undefined, 404, 'NOT_FOUND'],
    ['GET', '/orders/..%2Fcart', undefined, 404, 'NOT_FOUND'],
  ];
  for (const [method, path, body, status, code] of expected) {
    const answer = await call(method, path, body);
    assert.deepEqual([answer.status, answer.body.code], [status, code], `${method} ${path}`);
  }
  const wrongMethod = await call('DELETE', '/cart');
  assert.deepEqual([wrongMethod.status, wrongMethod.headers.get('allow')], [405, 'GET']);
  assert.equal((await call('GET', '/cart')).body.items.length, 0);
});

test('nobody shops without a sign-in, from another site, or for someone else', async () => {
  assert.equal((await program(null)('GET', '/cart')).status, 401);
  assert.equal((await program('tg_made_up')('GET', '/cart')).status, 401);
  const visitor = await newVisitor();
  const elsewhere = { cookie: visitor.cookie, origin: 'https://evil.example' };
  assert.ok((await program(null)('POST', '/cart/items', { dish_id: 'D0001' }, elsewhere)).status >= 400);
  assert.equal((await shop(visitor, 'view_cart')).items.length, 0);

  await shop(visitor, 'add_to_cart', { dish_id: 'D0001' });
  const { confirmation_id } = await shop(visitor, 'preview_order');
  const { order_id } = await shop(visitor, 'place_order', { confirmation_id });
  assert.equal((await press(await newVisitor(), 'track_order', { order_id })).status, 404);
  assert.equal((await press(visitor, 'track_order', { order_id })).status, 200);
});

test('every tool has an endpoint, and the description names them all', async () => {
  assert.deepEqual([...new Set(ENDPOINTS.map(({ tool }) => tool))].toSorted(), Object.keys(TOOLS).toSorted());
  const { status, body, headers } = await program(null)('GET', '/openapi.json');
  assert.equal(status, 200);
  assert.match(headers.get('x-request-id')!, /^[\da-f]{12}$/);
  const ids = Object.values(body.paths).flatMap((path: any) =>
    Object.values(path).map((each: any) => each.operationId),
  );
  assert.equal(ids.length, ENDPOINTS.length);
  assert.equal(new Set(ids).size, ids.length);
  for (const { method, path } of ENDPOINTS) {
    const described = body.paths[path][method.toLowerCase()];
    const inPath = described.parameters.filter((each: any) => each.in === 'path').map((each: any) => `{${each.name}}`);
    assert.deepEqual(inPath, path.match(/{.+?}/g) ?? []);
  }
});
