import { owner } from './helpers/database.ts';
import assert from 'node:assert/strict';
import { suite, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { openCard } from './helpers/card-page.ts';
import { caller, newToken, post } from './helpers/mcp.ts';

const ask = async (method: string, params = {}) =>
  (await (await post(await newToken(), { jsonrpc: '2.0', id: 1, method, params })).json()).result;
const orders = async (token: string) => (await caller(token)('get_order_history')).orders;
/** The button for the yes sleeps for a second, so that a double tap cannot reach it. */
const untilAwake = () => wait(1100);

suite('what an app is told about the card', () => {
  test('tools point to it, and it is there', async () => {
    const { tools } = await ask('tools/list');
    const uris = tools.flatMap(({ _meta: meta }: any) => meta?.ui.resourceUri ?? []);
    assert.equal(uris.length, 8);
    assert.deepEqual([...new Set(uris)], ['ui://twiggy/card.html']);
    const [listed] = (await ask('resources/list')).resources;
    const [read] = (await ask('resources/read', { uri: uris[0] })).contents;
    for (const { _meta: meta, ...resource } of [listed, read]) {
      assert.equal(resource.uri, uris[0]);
      assert.equal(resource.mimeType, 'text/html;profile=mcp-app');
      assert.deepEqual(meta.ui.csp, { connectDomains: [], resourceDomains: [] });
    }
    assert.match(read.text, /^<!doctype html>/);
  });

  test('it is one page that loads nothing and never reads text as HTML', async () => {
    const [{ text }] = (await ask('resources/read', { uri: 'ui://twiggy/card.html' })).contents;
    assert.ok(text.length < 40_000);
    assert.doesNotMatch(text, /^(import|export) |\/\* card\./m, 'every file is in it');
    assert.doesNotMatch(text.replace('http://www.w3.org/2000/svg', ''), /https?:|src=|url\(|@import|fetch\(/);
    assert.doesNotMatch(text, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/);
  });

  test('ready-made requests ask for the preview first', async () => {
    const { prompts } = await ask('prompts/list');
    assert.deepEqual(
      prompts.map((prompt: any) => prompt.name),
      ['order_food', 'my_usual'],
    );
    const { messages } = await ask('prompts/get', {
      name: 'order_food',
      arguments: { craving: 'dosa', budget: '300' },
    });
    assert.match(messages[0].content.text, /dosa, for at most ₹300 in total.*only after I say yes/);
  });
});

suite('the card', () => {
  test('from a search to an order, by presses alone', async () => {
    const token = await newToken();
    const card = await openCard(token, 'search_restaurants', { query: 'masala dosa' });
    await card.press(/^Add Masala Dosa/);
    assert.match(card.text(), /1 item/);
    await card.press('Review order');
    assert.match(card.text(), /Not ordered yet.*Total, paid on delivery.*Arrives.*To.*Bengaluru/s);
    await untilAwake();
    assert.deepEqual(await orders(token), []);
    await card.press(/^Place order, ₹\d+$/);
    assert.match(card.text(), /Placed.*min.*Cancel order/s);
    assert.equal((await orders(token)).length, 1);
    assert.deepEqual(card.calls, ['add_to_cart', 'preview_order', 'place_order', 'track_order']);
    assert.match(card.told.at(-1)!, /^The user pressed Place order. Order ord_\w+ is placed/);
  });

  test('a preview orders nothing by itself, nor by a tap that came too early', async () => {
    const token = await newToken();
    await caller(token)('add_to_cart', { dish_id: 'D0001' });
    const card = await openCard(token, 'preview_order');
    await card.press(/^Place order/);
    await untilAwake();
    assert.deepEqual(card.calls, []);
    assert.deepEqual(await orders(token), []);
  });

  test('above ₹2,000 it asks twice, and a double tap is not two answers', async () => {
    const token = await newToken({ budget: null });
    await caller(token)('add_to_cart', { dish_id: 'D0001', quantity: 30 });
    const card = await openCard(token, 'preview_order');
    await untilAwake();
    await card.press(/^Place order/);
    assert.match(card.text(), /This is a large order\. Are you sure\?.*30 x/s);
    await card.press(/^Yes, place it for ₹/);
    assert.deepEqual(card.calls, ['place_order']);
    assert.deepEqual(await orders(token), []);
    await untilAwake();
    await card.press(/^Yes, place it for ₹/);
    assert.equal((await orders(token)).length, 1);
  });

  test('when the assistant gets the second question, the card shows the whole order before it asks', async () => {
    const token = await newToken({ budget: null });
    const call = caller(token);
    await call('add_to_cart', { dish_id: 'D0001', quantity: 30 });
    const { confirmation_id } = await call('preview_order');
    const card = await openCard(token, 'place_order', { confirmation_id });
    assert.equal(card.find(/place/i), undefined);
    await card.press('See the order');
    assert.match(card.text(), /Ready to order\?.*30 x/s);
  });

  test('a cart that changed after the ticket is not ordered', async () => {
    const token = await newToken();
    const call = caller(token);
    await call('add_to_cart', { dish_id: 'D0001' });
    const card = await openCard(token, 'preview_order');
    await call('update_cart', { dish_id: 'D0001', quantity: 3 });
    await untilAwake();
    await card.press(/^Place order/);
    assert.match(card.text(), /Nothing was ordered: your cart has changed/);
    await card.press('See the order again');
    assert.match(card.text(), /3 x/);
    assert.deepEqual(await orders(token), []);
  });

  test('names are text, whatever is in them', async () => {
    const name = '<img src=x onerror=alert(1)>';
    await owner.query("update dishes set name = $1 where id = 'D0001'", [name]);
    const card = await openCard(await newToken(), 'add_to_cart', { dish_id: 'D0001' });
    assert.ok(card.text().includes(name));
  });

  test('a refused dish comes with others; another restaurant is asked about first', async () => {
    const token = await newToken({ diet: 'veg', allergens: ['peanut'] });
    const refused = await openCard(token, 'add_to_cart', { dish_id: 'D0010' });
    assert.match(refused.text(), /Not added: it contains peanut, which you avoid\./);
    await refused.press(/^Add /);
    assert.match(refused.text(), /1 item/);

    const call = caller(token);
    const { restaurants } = await call('search_restaurants', { query: 'paneer' });
    const elsewhere = restaurants.find((place: any) => place.id !== 'R001');
    const menu = await openCard(token, 'get_menu', { restaurant_id: elsewhere.id });
    await menu.press(/^Add /);
    assert.match(menu.text(), /One order comes from one restaurant/);
    assert.equal((await call('view_cart')).restaurant.id, 'R001');
    await menu.press('Empty it and add this');
    assert.equal((await call('view_cart')).restaurant.id, elsewhere.id);
  });

  test('what we cannot check is said on the list and on the ticket, in words for the person', async () => {
    const token = await newToken({ allergens: ['sesame'], budget: 50 });
    const unchecked = /Dishes are not labelled for sesame, which you avoid\./;
    assert.match((await openCard(token, 'search_restaurants', { query: 'dosa', max_price: 400 })).text(), unchecked);
    await caller(token)('add_to_cart', { dish_id: 'D0001' });
    const ticket = (await openCard(token, 'preview_order')).text();
    assert.match(ticket, unchecked);
    assert.match(ticket, /above your ₹50 budget/);
    assert.doesNotMatch(ticket, /the user|Tell|Offer/);
  });

  test('cancelling asks first', async () => {
    const token = await newToken();
    const call = caller(token);
    await call('add_to_cart', { dish_id: 'D0001' });
    await call('place_order', { confirmation_id: (await call('preview_order')).confirmation_id });
    const card = await openCard(token, 'track_order');
    await card.press('Cancel order');
    assert.equal((await call('track_order')).status, 'PLACED');
    await card.press('Yes, cancel it');
    assert.match(card.text(), /Order cancelled/);
  });

  test('the heading says why: over budget, or not for this person', async () => {
    const poor = await openCard(await newToken({ budget: 60 }), 'search_restaurants', { query: 'masala dosa' });
    assert.match(poor.text(), /All of these are over your budget/);
    assert.doesNotMatch(poor.text(), /Left out for you/);
    const vegetarian = await openCard(await newToken({ diet: 'veg' }), 'search_restaurants', { query: 'chicken' });
    assert.match(vegetarian.text(), /You cannot have that here/);
    assert.doesNotMatch(vegetarian.text(), /Not on any menu/);
  });

  test('only the host is heard', async () => {
    const card = await openCard(await newToken(), 'view_cart');
    const answer = { method: 'ui/notifications/tool-result', params: { structuredContent: { order_id: 'ord_x' } } };
    card.toCard(answer, { another: 'frame' });
    await card.settle();
    assert.deepEqual(card.calls, []);
    assert.match(card.text(), /Your cart is empty/);
    card.toCard(answer);
    await card.settle();
    assert.deepEqual(card.calls, ['track_order']);
  });
});
