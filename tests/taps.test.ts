// Taps on the chat page that say exactly what to do. They must cost nothing: no model is called for them.
import { owner } from './helpers/database.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newVisitor } from './helpers/browser.ts';
import { type Chat, newChat } from './helpers/genie.ts';
import { caller } from './helpers/mcp.ts';

const { GET, PATCH } = await import('../app/api/profile/route.ts');

const dishWith = async (where: string) =>
  (
    await owner.query(`select d.id, d.name, d.restaurant_id from dishes d join restaurants r on r.id = d.restaurant_id
      where r.city = 'Bengaluru' and r.is_open and d.veg_type = 'veg' and ${where} order by d.id limit 1`)
  ).rows[0];
const peanut = await dishWith("'peanut' = any(d.allergens::text[])");
const plain = await dishWith("d.allergens = '{}'");
const elsewhere = await dishWith(`d.allergens = '{}' and r.id <> '${plain.restaurant_id}'`);
const tap = (dish: { id: string; name: string }) => `Add ${dish.name} (${dish.id})`;
const cart = async (chat: Chat) =>
  (await caller(chat.token)('view_cart')).items.map((item: any) => `${item.quantity} x ${item.dish_id}`);
const usedModel = (chat: Chat) => chat.main.prompts.length + chat.backup.prompts.length;

test('a tapped dish goes into the cart and is shown to say yes to, without the model', async () => {
  const chat = await newChat();
  const reply = await chat.say(tap(plain));
  assert.deepEqual(reply.tools, ['ok']);
  assert.equal(reply.confirm!.items[0].name, plain.name);
  assert.match(reply.text, /Say yes to place it/);
  assert.match((await chat.say('yes')).text, /Your order is placed/);
  assert.equal(usedModel(chat), 0);
});

test('a tap does not use up the messages of the day', async () => {
  const chat = await newChat();
  const count = async () =>
    (await owner.query("select coalesce(sum(n), 0) n from chat_usage where who = 'all'")).rows[0].n;
  const before = await count();
  await chat.say(tap(plain));
  assert.equal(await count(), before);
});

test('a tapped dish with their allergen is refused, says why, and adds nothing', async () => {
  const chat = await newChat({ diet: 'veg', allergens: ['peanut'] });
  const reply = await chat.say(tap(peanut));
  assert.deepEqual(reply.tools, ['ALLERGEN_BLOCKED']);
  assert.match(reply.text, /contains peanut, which you avoid/);
  assert.equal(reply.confirm, null);
  assert.deepEqual(await cart(chat), []);
  assert.equal(usedModel(chat), 0);
});

test('a dish from another restaurant asks first; the second tap replaces the cart', async () => {
  const chat = await newChat();
  await chat.say(tap(plain));
  const asked = await chat.say(tap(elsewhere));
  assert.deepEqual(asked.tools, ['DIFFERENT_RESTAURANT']);
  assert.equal(asked.confirm, null, 'a yes to this question must not place the old order');
  assert.deepEqual(await cart(chat), [`1 x ${plain.id}`]);
  const replaced = await chat.say(`${tap(elsewhere)} instead of my cart`);
  assert.equal(replaced.confirm!.items[0].name, elsewhere.name);
  assert.deepEqual(await cart(chat), [`1 x ${elsewhere.id}`]);
  assert.equal(usedModel(chat), 0);
});

test('a tap cannot get past "is it an allergy?"', async () => {
  for (const [answer, inCart] of [
    ["It's fine", [`1 x ${peanut.id}`]],
    ["I'm allergic", []],
  ] as const) {
    const chat = await newChat();
    await chat.say('no peanuts please', 'What would you like?');
    const calls = usedModel(chat);
    const asked = await chat.say(tap(peanut));
    assert.deepEqual(asked.ask, ['peanut']);
    assert.deepEqual(await cart(chat), []);
    await chat.say(answer);
    assert.deepEqual(await cart(chat), inCart, answer);
    assert.equal(usedModel(chat), calls);
  }
});

test('"Order again" brings back the same dishes to say yes to', async () => {
  const chat = await newChat();
  await caller(chat.token)('add_to_cart', { dish_id: plain.id, quantity: 3 });
  await chat.say(tap(plain));
  const { order } = await chat.say('yes');
  const again = await chat.say(`Order again (${order!.order_id})`);
  assert.deepEqual(
    again.confirm!.items.map(({ name, quantity }: any) => [name, quantity]),
    [[plain.name, 4]],
  );
  assert.equal(usedModel(chat), 0);
});

test('"Order again" leaves out what they may no longer have, and finds no order of somebody else', async () => {
  const chat = await newChat({ diet: 'veg' });
  await chat.say(tap(peanut));
  const { order } = await chat.say('yes');
  await chat.say("I'm allergic to peanuts", 'Noted.');
  const calls = usedModel(chat);
  const again = await chat.say(`Order again (${order!.order_id})`);
  assert.match(again.text, /contains peanut, which you avoid/);
  assert.deepEqual(await cart(chat), []);
  const stranger = await newChat();
  assert.match((await stranger.say(`Order again (${order!.order_id})`)).text, /could not find that order/);
  assert.deepEqual([usedModel(chat), usedModel(stranger)], [calls, 0]);
});

test('words that only look like a tap go to the model', async () => {
  const chat = await newChat();
  await chat.say(`Add ${plain.name} (${plain.id}) and a coke`, 'We have no coke.');
  assert.equal(usedModel(chat) > 0, true);
});

test('a new address changes nothing else, also not an allergy told in chat', async () => {
  const visitor = await newVisitor({ diet: 'veg', allergens: ['peanut'], budget: 300 });
  await owner.query(
    "update profiles set chat_allergens = '{soy}' where user_id = (select id from users where email = $1)",
    [visitor.email],
  );
  const save = (address: unknown) => visitor.send(PATCH, '/api/profile', { method: 'PATCH', body: { address } });
  const { profile } = (await save('  12 MG Road,\n 2nd floor ')).body;
  assert.equal(profile.address, '12 MG Road, 2nd floor');
  assert.deepEqual(
    [profile.diet, profile.allergens, profile.chat_allergens, profile.budget],
    ['veg', ['peanut'], ['soy'], 300],
  );
  for (const wrong of ['', '   ', 'x'.repeat(201), 7, undefined]) assert.equal((await save(wrong)).status, 400);
});

test('the menu offers only cuisines that their city has', async () => {
  const visitor = await newVisitor({ city: 'Hyderabad' });
  const { cuisines } = (await visitor.send(GET, '/api/profile')).body;
  assert.deepEqual(cuisines, ['Biryani', 'Healthy', 'Seafood', 'South Indian']);
});
