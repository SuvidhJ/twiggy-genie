// A guest keeps the account. And what has expired does not stay.
import { owner } from './helpers/database.ts';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { Visitor, newVisitor } from './helpers/browser.ts';
import { shop } from './helpers/shop.ts';

const { POST: keep } = await import('../app/api/account/route.ts');
const { GET: getProfile } = await import('../app/api/profile/route.ts');
const { cleanUp } = await import('../src/cleanup.ts');

async function newGuest() {
  const guest = new Visitor();
  guest.email = `guest-${randomUUID()}@guest.invalid`;
  await guest.signUp(randomUUID());
  await guest.saveProfile({});
  return guest;
}
const keepAs = (visitor: Visitor, body: object) => visitor.send(keep, '/api/account', { method: 'POST', body });
const accountOf = async (visitor: Visitor) => (await visitor.send(getProfile, '/api/profile')).body.account;

test('a guest adds an email and a password, and finds the same cart on another device', async () => {
  const guest = await newGuest();
  assert.deepEqual(await accountOf(guest), { is_guest: true, email: null });
  await shop(guest, 'add_to_cart', { dish_id: 'D0001' });

  const email = `${randomUUID()}@example.com`;
  const kept = await keepAs(guest, { name: 'Asha', email: ` ${email.toUpperCase()} `, password: 'long enough' });
  assert.deepEqual([kept.status, kept.body], [200, { is_guest: false, email }]);
  assert.equal((await shop(guest, 'view_cart')).items.length, 1, 'still signed in here');

  const elsewhere = new Visitor();
  elsewhere.email = email;
  assert.equal((await elsewhere.signIn()).status, 200);
  assert.equal((await shop(elsewhere, 'view_cart')).items[0].dish_id, 'D0001');
  assert.deepEqual(await accountOf(elsewhere), { is_guest: false, email });
});

test('nobody takes over an account this way', async () => {
  const known = await newVisitor();
  const guest = await newGuest();
  const good = { name: 'Asha', email: `${randomUUID()}@example.com`, password: 'long enough' };
  assert.equal((await keepAs(guest, { ...good, email: known.email })).status, 409, 'an email that is in use');
  assert.equal((await keepAs(known, good)).status, 409, 'not a guest');
  assert.equal((await keepAs(new Visitor(), good)).status, 401, 'not signed in');
  for (const wrong of [
    { name: ' ' },
    { email: 'asha' },
    { email: 'a@guest.invalid' },
    { password: 'short' },
    { name: 'a\0' },
    // The login refuses these, so they must not be saved.
    { email: 'asha@gmail.c' },
    { email: 'a..b@example.com' },
  ])
    assert.equal((await keepAs(guest, { ...good, ...wrong })).status, 400, JSON.stringify(wrong));
  assert.deepEqual(await accountOf(guest), { is_guest: true, email: null });
  assert.equal((await known.signIn()).status, 200, 'their password is as it was');
});

test('expired sessions go, and the others stay', async () => {
  const [gone, stays] = [await newVisitor(), await newVisitor()];
  await owner.query(
    `update sessions set "expiresAt" = now() - interval '1 minute' where "userId" = (select id from users where email = $1)`,
    [gone.email],
  );
  await cleanUp();
  const { rows } = await owner.query(
    'select u.email from sessions s join users u on u.id = s."userId" where u.email = any($1)',
    [[gone.email, stays.email]],
  );
  assert.deepEqual(
    rows.map(row => row.email),
    [stays.email],
  );
});
