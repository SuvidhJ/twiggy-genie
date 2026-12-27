import { owner } from './helpers/database.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SITE, Visitor, newVisitor } from './helpers/browser.ts';
import { caller, post } from './helpers/mcp.ts';

const { GET: getProfile, PATCH: patchProfile } = await import('../app/api/profile/route.ts');
const { DELETE: deleteToken, GET: getTokens, POST: postToken } = await import('../app/api/tokens/route.ts');

test('sign up, fill in the profile, come back later', async () => {
  const asha = new Visitor();
  assert.equal((await asha.send(getProfile, '/api/profile')).status, 401);
  assert.equal((await asha.signUp('short')).status, 400);
  assert.equal((await asha.signUp()).status, 200);
  assert.equal((await asha.send(getProfile, '/api/profile')).body.profile, null);
  assert.equal((await asha.send(postToken, '/api/tokens', { method: 'POST', body: {} })).body.code, 'PROFILE_MISSING');
  const early = await asha.send(patchProfile, '/api/profile', { method: 'PATCH', body: { address: 'Flat 1' } });
  assert.equal(early.body.code, 'PROFILE_MISSING');

  const saved = await asha.saveProfile({
    diet: 'jain',
    allergens: ['Peanuts', 'mustard'],
    area: 'Koramangala',
    address: ' 12,  5th Block ',
  });
  assert.deepEqual(saved.body.profile, {
    diet: 'jain',
    allergens: ['peanut'],
    chat_allergens: [],
    unverified_allergens: ['mustard'],
    budget: 500,
    city: 'Bengaluru',
    area: 'Koramangala',
    address: '12, 5th Block',
  });
  asha.cookie = '';
  assert.equal((await asha.signIn('wrong password')).status, 401);
  assert.equal((await asha.signIn()).status, 200);
  assert.equal((await asha.send(getProfile, '/api/profile')).body.profile.diet, 'jain');
  assert.equal((await asha.signUp()).status, 422, 'the same email twice');
});

test('a wrong profile changes nothing', async () => {
  const asha = await newVisitor({ diet: 'veg' });
  for (const wrong of [
    { diet: 'vegan' },
    { area: 'Bandra West' },
    { area: 'constructor' },
    { address: 'x'.repeat(201) },
    { budget: -1 },
  ]) {
    assert.equal((await asha.saveProfile(wrong)).status, 400, JSON.stringify(wrong).slice(0, 40));
  }
  assert.equal((await asha.send(getProfile, '/api/profile')).body.profile.diet, 'veg');
});

test('the area decides the travel time, and the address is in the preview', async () => {
  const eta = async (area: string) => {
    const asha = await newVisitor({ area, address: '7 Main Road' });
    const { body } = await asha.send(postToken, '/api/tokens', { method: 'POST', body: { label: 'Claude\0' } });
    const call = caller(body.token);
    await call('add_to_cart', { dish_id: 'D0001' });
    const preview = await call('preview_order');
    assert.equal(preview.address, `7 Main Road, ${area}, Bengaluru`);
    return preview.eta_minutes;
  };
  assert.notEqual(await eta('HSR Layout'), await eta('Malleshwaram'));
});

test('saving the profile page replaces allergies heard in chat', async () => {
  const asha = await newVisitor();
  const { body } = await asha.send(postToken, '/api/tokens', { method: 'POST', body: {} });
  await caller(body.token)('avoid_allergen', { allergen: 'egg' });
  assert.deepEqual((await asha.send(getProfile, '/api/profile')).body.profile.chat_allergens, ['egg']);
  await asha.saveProfile({ allergens: [] });
  assert.deepEqual((await caller(body.token)('get_profile')).allergens, []);
});

test('a profile page opened before an allergy was told does not erase it', async () => {
  const asha = await newVisitor();
  const { body } = await asha.send(postToken, '/api/tokens', { method: 'POST', body: {} });
  const call = caller(body.token);
  await call('avoid_allergen', { allergen: 'egg' });
  const { chat_allergens } = (await asha.send(getProfile, '/api/profile')).body.profile; // the page is open now
  await call('avoid_allergen', { allergen: 'soy' });
  await asha.saveProfile({ allergens: [], seen: chat_allergens });
  assert.deepEqual((await call('get_profile')).allergens, ['soy'], 'egg was shown and unticked, soy was never shown');
  await asha.saveProfile({ allergens: ['soy'], seen: ['soy'] });
  assert.deepEqual((await asha.send(getProfile, '/api/profile')).body.profile.chat_allergens, []);
  await asha.saveProfile({ allergens: [], seen: 'soy' }); // unreadable: as if nothing was said about it
  assert.deepEqual((await call('get_profile')).allergens, []);
});

test('personal tokens: shown once, at most ten, gone at once when removed', async () => {
  const asha = await newVisitor();
  const bala = await newVisitor();
  const {
    body: { token },
  } = await asha.send(postToken, '/api/tokens', { method: 'POST', body: { label: 'My laptop' } });
  const {
    body: { tokens },
  } = await asha.send(getTokens, '/api/tokens');
  assert.equal(tokens.length, 1);
  assert.equal(tokens[0].label, 'My laptop');
  assert.ok(!JSON.stringify(tokens).includes(token));

  const remove = (who: Visitor) =>
    who.send(deleteToken, '/api/tokens', { method: 'DELETE', body: { id: tokens[0].id } });
  assert.equal((await remove(bala)).status, 404, "another person's token");
  assert.equal((await post(token, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status, 200);
  assert.equal((await remove(asha)).status, 200);
  assert.equal((await post(token, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status, 401);

  const statuses: number[] = [];
  for (let i = 0; i < 11; i++)
    statuses.push((await asha.send(postToken, '/api/tokens', { method: 'POST', body: {} })).status);
  assert.deepEqual([statuses.filter(status => status === 200).length, statuses.at(-1)], [10, 409]);
});

test('another site cannot act for a signed-in person', async () => {
  const asha = await newVisitor();
  for (const origin of ['https://evil.example', '', `${SITE}.evil.example`]) {
    const { status } = await asha.send(postToken, '/api/tokens', { method: 'POST', body: {}, headers: { origin } });
    assert.equal(status, 401, origin);
  }
});

test('guessing passwords is slowed per person, and a forged address does not help', async () => {
  const guesser = await newVisitor();
  const other = await newVisitor();
  const guess = async () => (await guesser.signIn('wrong')).status;
  const tries = [];
  for (let i = 0; i < 5; i++) {
    guesser.address = guesser.address.replace(/:\d+$/, `:${6000 + i}`); // a new connection each time
    tries.push(await guess());
  }
  assert.ok(tries.includes(429), String(tries));
  assert.equal((await other.signIn()).status, 200);
});

test('twenty people on one Wi-Fi can start at once, but not without end', async () => {
  const people = Array.from({ length: 35 }, () => Object.assign(new Visitor(), { address: '10.9.9.9:50000' }));
  const answers = [];
  for (const person of people) answers.push((await person.signUp()).status);
  assert.deepEqual(new Set(answers.slice(0, 20)), new Set([200]));
  assert.equal(answers.at(-1), 429);
});

test('passwords are not stored readable', async () => {
  const asha = await newVisitor();
  const { rows } = await owner.query(
    'select a.password from accounts a join users u on u.id = a."userId" where u.email = $1',
    [asha.email],
  );
  assert.ok(rows[0].password.length > 60 && !rows[0].password.includes('long enough'));
});
