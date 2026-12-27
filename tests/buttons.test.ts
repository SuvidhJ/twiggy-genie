// The page's own buttons: they shop without the model, under the same rules.
import { owner } from './helpers/database.ts';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { newVisitor } from './helpers/browser.ts';
import { press, shop } from './helpers/shop.ts';

const { handleLive, handlePreview, handleConfirm, handleSpeed } = await import('../src/genie/routes.ts');
const { readState } = await import('../src/genie/live.ts');
const { route } = await import('../src/route.ts');
type Visitor = Awaited<ReturnType<typeof newVisitor>>;

const post = (visitor: Visitor, handler: (request: Request) => Promise<Response>, body: object) =>
  visitor.send(route(handler), '/api', { method: 'POST', body });

test('browse, add, review, order and speed up, with no model anywhere', async () => {
  const visitor = await newVisitor();
  const id = randomUUID();
  const found = await shop(visitor, 'search_restaurants', { query: 'masala dosa' });
  await shop(visitor, 'add_to_cart', { dish_id: found.restaurants[0].dishes[0].id });

  const { confirm } = (await post(visitor, handlePreview, { id })).body;
  assert.equal(confirm.items.length, 1);
  const order = { id, confirmation_id: confirm.confirmation_id };
  const [first, second] = await Promise.all([post(visitor, handleConfirm, order), post(visitor, handleConfirm, order)]);
  assert.equal(first.body.status, 'PLACED');
  assert.equal(first.body.order_id, second.body.order_id, 'two taps, one order');

  await post(visitor, handleSpeed, { order_id: first.body.order_id });
  await owner.query("update orders set placed_at = placed_at - interval '3 minutes' where id = $1", [
    first.body.order_id,
  ]);
  assert.equal((await shop(visitor, 'get_order_history')).orders[0].status, 'DELIVERED');
});

test('the rules hold for buttons too', async () => {
  const visitor = await newVisitor({ diet: 'veg', allergens: ['peanut'] });
  const {
    rows: [dish],
  } = await owner.query(`select d.id from dishes d join restaurants r on r.id = d.restaurant_id
    where r.city = 'Bengaluru' and r.is_open and 'peanut' = any(d.allergens::text[]) and d.veg_type = 'veg' limit 1`);
  assert.equal((await shop(visitor, 'add_to_cart', { dish_id: dish.id })).code, 'ALLERGEN_BLOCKED');
  assert.equal((await press(visitor, 'place_order')).status, 400);
  assert.equal((await post(visitor, handlePreview, { id: randomUUID() })).body.code, 'CART_EMPTY');
});

test("nobody can review into another user's chat, or speed up their order", async () => {
  const mine = await newVisitor();
  const other = await newVisitor();
  const id = randomUUID();
  await shop(mine, 'add_to_cart', { dish_id: 'D0001' });
  const { confirm } = (await post(mine, handlePreview, { id })).body;
  await shop(other, 'add_to_cart', { dish_id: 'D0001' });
  assert.equal((await post(other, handlePreview, { id })).status, 404);
  const placed = (await post(mine, handleConfirm, { id, confirmation_id: confirm.confirmation_id })).body;
  const refused = await post(other, handleSpeed, { order_id: placed.order_id });
  assert.ok(refused.status === 404 || refused.body.code === 'NOT_FOUND', JSON.stringify(refused));
});

test('the live stream shows a change made elsewhere', async () => {
  const visitor = await newVisitor();
  const page = new AbortController();
  const response = await route(handleLive)(
    new Request('http://twiggy.test/api/live', { headers: { cookie: visitor.cookie }, signal: page.signal }),
  );
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  const next = async (): Promise<any> => {
    for (;;) {
      const { value } = await reader.read();
      const data = value!.match(/^data: (.*)$/m);
      if (data) return JSON.parse(data[1]!);
    }
  };
  assert.deepEqual((await next()).items, []);
  await shop(visitor, 'add_to_cart', { dish_id: 'D0001', quantity: 2 });
  const { items, restaurant } = await next();
  assert.deepEqual([items[0].dish_id, items[0].quantity, restaurant.id], ['D0001', 2, 'R001']);
  await reader.cancel();
});

test('an old card that is tapped late leaves the newer one, and an empty cart has none', async () => {
  const visitor = await newVisitor();
  const id = randomUUID();
  await shop(visitor, 'add_to_cart', { dish_id: 'D0001' });
  const old = (await post(visitor, handlePreview, { id })).body.confirm;
  await shop(visitor, 'update_cart', { dish_id: 'D0001', quantity: 2 });
  const fresh = (await post(visitor, handlePreview, { id })).body.confirm;
  assert.equal(fresh.other_city, null);
  const late = await post(visitor, handleConfirm, { id, confirmation_id: old.confirmation_id });
  assert.notEqual(late.body.status, 'PLACED');
  assert.equal(late.body.confirm.confirmation_id, fresh.confirmation_id);

  await owner.query(
    "update profiles set city = 'Mumbai', area = null where user_id = (select id from users where email = $1)",
    [visitor.email],
  );
  assert.equal((await post(visitor, handlePreview, { id })).body.confirm.other_city, 'Bengaluru');
  await shop(visitor, 'update_cart', { dish_id: 'D0001', quantity: 0 });
  assert.equal((await post(visitor, handlePreview, { id })).body.code, 'CART_EMPTY');
  const { rows } = await owner.query('select waiting from chats where id = $1', [id]);
  assert.equal(rows[0].waiting, null);
});

test('what has no label is shown apart from what is checked', async () => {
  const visitor = await newVisitor();
  await owner.query(
    `update profiles set chat_allergens = '{peanut}', unverified_allergens = '{mustard}'
    where user_id = (select id from users where email = $1)`,
    [visitor.email],
  );
  const { rows } = await owner.query('select id from users where email = $1', [visitor.email]);
  const state = await readState(rows[0].id);
  assert.deepEqual([state.avoid, state.cannot_check], [['peanut'], ['mustard']]);
});
