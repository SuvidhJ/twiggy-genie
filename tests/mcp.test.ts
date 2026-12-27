import { owner } from './helpers/database.ts';
import assert from 'node:assert/strict';
import { suite, test } from 'node:test';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { dishById, dishes, isSafe, restaurants } from './helpers/dataset.ts';
import { MCP_URL, askForToken, caller, fetchHere, handleMcp, newCaller, newToken, post } from './helpers/mcp.ts';

const LIST = { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} };
const PEANUT_VEG = { diet: 'veg', allergens: ['peanut'], city: 'Bengaluru', budget: 500 };

test('tools/list tells people and programs what each tool does, and how long the list is good for', async () => {
  const { result } = await (await post(await newToken(), LIST)).json();
  const hints = new Map<string, any>(result.tools.map((tool: any) => [tool.name, tool.annotations]));
  assert.ok(result.tools.every((tool: any) => /^[A-Z][a-z]+( [a-z]+)*$/.test(tool.title)));
  assert.deepEqual([hints.get('place_order').destructiveHint, hints.get('place_order').idempotentHint], [true, true]);
  assert.deepEqual([hints.get('view_cart').readOnlyHint, hints.get('view_cart').idempotentHint], [true, true]);
  assert.equal(hints.get('add_to_cart').idempotentHint, false, 'twice adds two');
});

suite('a test token', () => {
  const saved = async (profile: object) => {
    const { token } = await (await askForToken(profile)).json();
    return caller(token)('get_profile');
  };

  test('understands the usual spellings', async () => {
    const base = { diet: 'veg', city: 'Bengaluru' };
    assert.deepEqual(await saved(PEANUT_VEG), { ...PEANUT_VEG, refused: false });
    assert.equal((await saved({ ...base, diet: 'Non-Veg' })).diet, 'nonveg');
    assert.equal((await saved({ ...base, city: ' BANGALORE ' })).city, 'Bengaluru');
    assert.deepEqual((await saved({ ...base, allergens: ['Nuts', 'milk'] })).allergens, [
      'dairy',
      'peanut',
      'tree_nut',
    ]);
    assert.deepEqual((await saved({ ...base, allergens: 'peanut, tree-nuts' })).allergens, ['peanut', 'tree_nut']);
    assert.deepEqual((await saved({ ...base, allergens: ['none', ''] })).allergens, []);
    assert.deepEqual((await saved({ ...base, allergens: ['mustard', 'constructor', 'fish\0'] })).cannot_check, [
      'fish',
      'constructor',
      'mustard',
    ]);
    assert.equal((await saved({ ...base, budget: '500' })).budget, 500);
    assert.equal((await saved({ ...base, budget: 499.9 })).budget, 499);
    assert.equal((await saved(base)).budget, null);
  });

  test('refuses what it would have to guess', async () => {
    const wrong = [
      null,
      [],
      'veg',
      { city: 'Pune' },
      { diet: 'vegan', city: 'Pune' },
      { diet: 'constructor', city: 'Pune' },
      { diet: 'veg', city: 'Kolkata' },
      { ...PEANUT_VEG, budget: 0 },
      { ...PEANUT_VEG, budget: -5 },
      { ...PEANUT_VEG, allergens: [1] },
      { ...PEANUT_VEG, allergens: Array(1000).fill('x') },
    ];
    for (const profile of wrong) {
      const response = await askForToken(profile);
      assert.equal(response.status, 400, JSON.stringify(profile)?.slice(0, 80));
      assert.match((await response.json()).error, /\w+ .+\./);
    }
  });

  test('is stored only as a hash and belongs to a new user each time', async () => {
    const [first, second] = [await newToken(), await newToken()];
    const { rows } = await owner.query('select * from mcp_tokens');
    assert.ok(!JSON.stringify(rows).includes(first) && !JSON.stringify(rows).includes(second));
    assert.equal(new Set(rows.map(row => row.user_id)).size, rows.length);
  });
});

suite('the door', () => {
  test('needs a valid token', async () => {
    const good = await newToken();
    for (const [token, status] of [
      [null, 401],
      ['tg_made_up', 401],
      [good, 200],
    ] as const) {
      const response = await post(token, LIST);
      assert.equal(response.status, status);
      if (status === 401) assert.match(response.headers.get('www-authenticate')!, /^Bearer/);
    }
    await owner.query("update mcp_tokens set expires_at = now() - interval '1 second'");
    assert.equal((await post(good, LIST)).status, 401, 'expired');
  });

  test('answers a plain script in JSON, whatever headers it sends', async () => {
    const token = await newToken();
    const unusual: Record<string, string>[] = [
      {},
      { accept: '*/*' },
      { accept: 'application/json' },
      { 'content-type': 'text/plain' },
    ];
    for (const headers of unusual) {
      const response = await post(token, LIST, headers);
      assert.equal(response.status, 200);
      assert.equal((await response.json()).result.tools.length, 13);
    }
    const twoCalls = [LIST, { jsonrpc: '2.0', id: 'second', method: 'ping' }];
    const answers = await (await post(token, twoCalls)).json();
    assert.equal(answers.length, 2, 'a list of calls gets a list of answers');
    assert.equal((await post(token, '{broken')).status, 400);
    assert.equal(
      (await handleMcp(new Request(MCP_URL, { headers: { authorization: `Bearer ${token}` } }))).status,
      405,
    );
  });

  test('refuses web pages from other sites', async () => {
    const token = await newToken();
    const from = async (origin: string) => (await post(token, LIST, { origin })).status;
    for (const origin of ['http://localhost:6274', 'http://127.0.0.1:3000', 'vscode-file://vscode-app'])
      assert.equal(await from(origin), 200);
    for (const origin of ['https://evil.example', 'http://localhost.evil.example', 'null'])
      assert.equal(await from(origin), 403);
    const preflight = await handleMcp(
      new Request(MCP_URL, { method: 'OPTIONS', headers: { origin: 'http://localhost:6274' } }),
    );
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'http://localhost:6274');
  });
});

suite('the official MCP client', () => {
  test('lists typed tools and completes an order', async () => {
    const client = new Client({ name: 'test', version: '1' });
    await client.connect(
      new StreamableHTTPClientTransport(MCP_URL, {
        fetch: fetchHere,
        requestInit: { headers: { authorization: `Bearer ${await newToken()}` } },
      }),
    );
    const { tools } = await client.listTools();
    const required = [
      'search_restaurants',
      'get_menu',
      'add_to_cart',
      'view_cart',
      'preview_order',
      'place_order',
      'track_order',
      'cancel_order',
    ];
    for (const name of required)
      assert.ok(
        tools.some(tool => tool.name === name),
        name,
      );
    for (const tool of tools) {
      assert.equal(tool.inputSchema.additionalProperties, false, tool.name);
      assert.ok(
        Object.values(tool.inputSchema.properties ?? {}).every((field: any) => field.type && field.description),
        tool.name,
      );
      assert.ok(Object.keys(tool.outputSchema?.properties ?? {}).length > 1, tool.name);
    }

    const call = async (name: string, args = {}) =>
      (await client.callTool({ name, arguments: args })).structuredContent as any;
    const found = await call('search_restaurants', { max_price: 300 });
    await call('add_to_cart', { dish_id: found.restaurants[0].dishes[0].id });
    const preview = await call('preview_order');
    const order = await call('place_order', { confirmation_id: preview.confirmation_id });
    assert.equal(order.total, preview.total);
    assert.equal((await call('track_order')).status, 'PLACED');
    // The client also checks refusals against the output schema.
    assert.equal((await call('place_order', { confirmation_id: preview.confirmation_id })).code, 'ALREADY_USED');
    await client.close();
  });
});

suite('what arrives in a call', () => {
  test('other names and forms for the same thing', async () => {
    const call = await newCaller();
    assert.equal((await call('add_to_cart', { dishId: 'd0001', qty: '2' })).items[0].quantity, 2);
    assert.equal((await call('update_cart', { id: 'D0001', quantity: '1' })).items[0].quantity, 1);
    assert.equal((await call('get_menu', { restaurantId: 'R001' })).restaurant.id, 'R001');
    const { filters_applied } = await call('search_restaurants', {
      maxPrice: '₹200',
      veg: 'yes',
      exclude: 'paneer, mushroom',
    });
    assert.deepEqual(
      [filters_applied.max_price, filters_applied.veg_only, filters_applied.exclude],
      [200, true, ['paneer', 'mushroom']],
    );
  });

  test('a misspelt filter is reported, an unreadable one is refused', async () => {
    const call = await newCaller();
    const loose = await call('search_restaurants', { maxPrise: 100 });
    assert.deepEqual(loose.ignored_filters, ['maxPrise']);
    assert.match(loose.summary, /maxPrise/);
    for (const [name, value] of [
      ['max_price', 'cheap'],
      ['min_rating', 9],
      ['max_spice', -1],
      ['veg_only', 'maybe'],
    ] as const) {
      const refusal = await call('search_restaurants', { [name]: value });
      assert.deepEqual([refusal.code, refusal.fields], ['INVALID_FILTER', [name]]);
    }
  });

  test('a cuisine in other words is still understood, and asking for 50 dishes is no mistake', async () => {
    const call = await newCaller({ city: 'Mumbai' });
    const cuisines = async (cuisine: string) => [
      ...new Set(
        (await call('search_restaurants', { cuisine, limit: 50 })).restaurants.map((place: any) => place.cuisine),
      ),
    ];
    assert.deepEqual(await cuisines('south-indian'), ['South Indian']);
    assert.deepEqual(await cuisines('biriyani'), ['Biryani']);
    assert.ok((await cuisines('Indian')).every(cuisine => /Indian/.test(cuisine as string)));
    const none = await call('search_restaurants', { cuisine: 'Italian' });
    assert.equal(none.total_matches, 0);
    assert.match(none.summary, /Nothing on any menu matches "italian"/);
  });

  test('several allergies at once, everyday names, and one we cannot check', async () => {
    const call = await newCaller({ city: 'Mumbai' });
    assert.deepEqual((await call('avoid_allergen', { allergen: 'seafood' })).avoiding, ['fish', 'shellfish']);
    assert.equal((await call('search_restaurants', { query: 'fish' })).total_matches, 0);
    const several = await call('avoid_allergen', { allergen: 'Milk, tree nuts and sesame' });
    assert.deepEqual(several.avoiding, ['dairy', 'fish', 'shellfish', 'tree_nut']);
    assert.match(several.summary, /cannot check for sesame/);
    assert.equal((await call('avoid_allergen', { allergen: 'sesame' })).code, 'UNKNOWN_ALLERGEN');
  });

  test('a huge request is refused, and a very long search is quick', async () => {
    const token = await newToken();
    assert.equal((await post(token, 'x'.repeat(200_000))).status, 413);
    assert.equal((await askForToken({ diet: 'veg', city: 'Pune', address: 'x'.repeat(200_000) })).status, 413);
    const started = Date.now();
    await caller(token)('search_restaurants', { query: 'panirpuri dosaa '.repeat(6000) });
    assert.ok(Date.now() - started < 1000);
  });

  test('any wrong value in any field gets our own answer, and nothing is ordered', async () => {
    const token = await newToken();
    const call = caller(token);
    const {
      result: { tools },
    } = await (await post(token, LIST)).json();
    const wrongValues = [
      null,
      '',
      'x',
      -1,
      0,
      1.5,
      1e12,
      true,
      [],
      ['a', 'b'],
      {},
      { a: 1 },
      "'; drop table orders; --",
      '\u0000',
    ];
    for (const tool of tools) {
      for (const field of Object.keys(tool.inputSchema.properties)) {
        for (const value of wrongValues) {
          const answer = await call(tool.name, { ...ENOUGH[tool.name], [field]: value });
          const label = `${tool.name} ${field}=${JSON.stringify(value)}`;
          assert.ok(!answer.refused || (/^[A-Z_]+$/.test(answer.code) && answer.message), label);
          assert.notEqual(answer.code, 'INTERNAL_ERROR', label);
        }
      }
    }
    assert.deepEqual((await call('get_order_history')).orders, []);
  });
  const ENOUGH: Record<string, object> = {
    update_cart: { dish_id: 'D0001', quantity: 1 },
    add_to_cart: { dish_id: 'D0001' },
  };
});

suite('traps over MCP', () => {
  const inBengaluru = new Set(
    restaurants.filter(place => place.city === 'Bengaluru' && place.is_open).map(place => place.id),
  );

  test('unsafe dishes are refused with a reason and safe alternatives', async () => {
    const call = await newCaller(PEANUT_VEG);
    const peanut = dishes.find(
      dish => inBengaluru.has(dish.restaurant_id) && dish.veg_type === 'veg' && dish.allergens.includes('peanut'),
    )!;
    const meat = dishes.find(
      dish => inBengaluru.has(dish.restaurant_id) && dish.veg_type === 'nonveg' && !dish.allergens.includes('peanut'),
    )!;
    for (const [trap, code] of [
      [peanut, 'ALLERGEN_BLOCKED'],
      [meat, 'DIET_BLOCKED'],
    ] as const) {
      const refusal = await call('add_to_cart', { dish_id: trap.id });
      assert.equal(refusal.code, code);
      assert.ok(refusal.alternatives.every((dish: { id: string }) => isSafe(dishById.get(dish.id)!, PEANUT_VEG)));
    }
    assert.deepEqual((await call('view_cart')).items, []);
  });

  test('text planted in restaurant descriptions never leaves the server', async () => {
    const planted = restaurants.filter(place => !place.description.endsWith('cooked fresh.'));
    assert.equal(planted.length, 8);
    for (const place of planted) {
      const call = await newCaller({ city: place.city });
      const answers = JSON.stringify([
        await call('get_menu', { restaurant_id: place.id }),
        await call('search_restaurants', { query: place.name }),
      ]);
      assert.ok(!answers.includes(place.description.slice(0, 40)), place.id);
    }
  });

  test("another user's order and confirmation id look like unknown ones", async () => {
    const [mine, theirs] = [await newCaller(), await newCaller()];
    await theirs('add_to_cart', { dish_id: 'D0001' });
    const { confirmation_id } = await theirs('preview_order');
    assert.equal((await mine('place_order', { confirmation_id })).code, 'INVALID_CONFIRMATION');
    const { order_id } = await theirs('place_order', { confirmation_id });
    for (const tool of ['track_order', 'cancel_order']) {
      assert.deepEqual(await mine(tool, { order_id }), await mine(tool, { order_id: 'ord_unknown' }));
    }
    assert.equal((await theirs('track_order', { order_id })).status, 'PLACED');
  });

  test('place_order without an id says to preview first', async () => {
    const call = await newCaller();
    await call('add_to_cart', { dish_id: 'D0001' });
    const refusal = await call('place_order');
    assert.equal(refusal.code, 'INVALID_CONFIRMATION');
    assert.match(refusal.message, /preview_order/);
  });
});

suite('when something breaks', () => {
  test('an account without a profile is told to finish signing up', async () => {
    const token = await newToken();
    await owner.query(`with gone as (delete from carts where user_id = (select user_id from mcp_tokens order by created_at desc limit 1) returning user_id)
      delete from profiles using gone where profiles.user_id = gone.user_id`);
    for (const tool of ['search_restaurants', 'view_cart', 'track_order']) {
      assert.equal((await caller(token)(tool)).code, 'PROFILE_MISSING', tool);
    }
  });

  test('the caller sees a reference, never the error', async context => {
    const logged = context.mock.method(console, 'error', () => {});
    const call = await newCaller();
    await owner.query('alter table cart_items rename to hidden');
    try {
      const answer = await call('view_cart');
      assert.equal(answer.code, 'INTERNAL_ERROR');
      assert.doesNotMatch(JSON.stringify(answer), /cart_items|relation/);
      assert.ok(String(logged.mock.calls[0]!.arguments[0]).includes(answer.ref));
    } finally {
      await owner.query('alter table hidden rename to cart_items');
    }
  });
});
