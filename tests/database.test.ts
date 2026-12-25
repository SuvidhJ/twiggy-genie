import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { owner } from './helpers/database.ts';

const { db, transaction } = await import('../src/db.ts');
const dataset = async (file: string) => JSON.parse(await readFile(`db/dataset/${file}`, 'utf8'));

test('every restaurant and dish is loaded exactly as in the dataset', async () => {
  const restaurants = await owner.query(
    'select id, name, city, raw_description, lat, is_open from restaurants order by id',
  );
  const dishes = await owner.query(
    'select id, name, veg_type, allergens, price, spice_level, rating::float8 from dishes order by id',
  );
  assert.deepEqual(
    restaurants.rows,
    (await dataset('restaurants.json')).map((r: any) => ({
      id: r.id,
      name: r.name,
      city: r.city,
      raw_description: r.description,
      lat: r.lat,
      is_open: r.is_open,
    })),
  );
  assert.deepEqual(
    dishes.rows,
    (await dataset('dishes.json')).map((d: any) => ({
      id: d.id,
      name: d.name,
      veg_type: d.veg_type,
      allergens: d.allergens,
      price: d.price,
      spice_level: d.spice_level,
      rating: d.rating,
    })),
  );
  assert.equal(restaurants.rowCount, 120);
  assert.equal(dishes.rowCount, 3000);
});

test('the app cannot read raw descriptions, change the catalogue, or rewrite orders', async () => {
  for (const forbidden of [
    'select raw_description from restaurants',
    'select * from restaurants',
    'update dishes set price = 1',
    "update dishes set allergens = '{}'",
    'update restaurants set is_open = true',
    'delete from orders',
    'update orders set total = 1',
    'update previews set total = 1',
    'create table mine (id int)',
  ])
    await assert.rejects(db.query(forbidden), /permission denied/, forbidden);
});

test('the diet rule matches the dataset for every diet and kind of dish', async () => {
  const allowed = { veg: ['veg', 'veg jain'], jain: ['veg jain'], eggetarian: ['veg', 'veg jain', 'egg', 'egg jain'] };
  for (const [diet, kinds] of Object.entries(allowed)) {
    const rows = await db.query(
      `select kind || case when jain then ' jain' else '' end as name, fits_diet($1, kind, jain) as fits
      from unnest(array['veg', 'egg', 'nonveg']) kind, unnest(array[true, false]) jain`,
      [diet],
    );
    assert.deepEqual(
      rows
        .filter(r => r.fits)
        .map(r => r.name)
        .toSorted(),
      kinds.toSorted(),
      diet,
    );
  }
  assert.equal((await db.query("select fits_diet('unknown', 'veg', true) as fits"))[0]!.fits, false);
});

test('an order cannot exist without its preview, or above 2,000 without the second yes', async () => {
  await db.query(`insert into users (id, name, email, "emailVerified") values ('u', 'U', 'u@example.invalid', false)`);
  await db.query(`insert into previews (id_hash, user_id, stage, snapshot, total, expires_at)
    values ('small', 'u', 1, '{}', 500, now()), ('large', 'u', 1, '{}', 2001, now())`);
  const order = (id: string, hash: string, stage: number, total: number) =>
    db.query(
      `insert into orders (id, user_id, preview_hash, stage, total, snapshot, prep_minutes, eta_minutes)
     values ($1, 'u', $2, $3, $4, '{}', 10, 20)`,
      [id, hash, stage, total],
    );

  await assert.rejects(order('o1', 'made-up', 1, 500), /foreign key/);
  await assert.rejects(order('o2', 'small', 1, 499), /foreign key/);
  await assert.rejects(order('o3', 'large', 1, 2001), /high_value_needs_second_yes/);
  await order('o4', 'small', 1, 500);
  await assert.rejects(order('o5', 'small', 1, 500), /unique/);
});

test('order status follows the clock', async () => {
  const at = async (minutes: number, speed = 1) =>
    (
      await owner.query(
        `select order_status(o, now()) as status from (select (jsonb_populate_record(null::orders, jsonb_build_object(
      'placed_at', now() - make_interval(secs => $1 * 60), 'prep_minutes', 15, 'eta_minutes', 30, 'speed', $2::numeric))).*) o`,
        [minutes, speed],
      )
    ).rows[0].status;
  assert.deepEqual(
    [await at(0), await at(1), await at(3), await at(15), await at(30)],
    ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'],
  );
  assert.equal(await at(3, 10), 'DELIVERED');
});

test('a failed transaction leaves nothing behind, and the pool still works', async () => {
  await assert.rejects(
    transaction(async tx => {
      await tx.query("insert into chat_usage values (current_date, 'someone', 1)");
      throw new Error('stop');
    }),
    /stop/,
  );
  assert.deepEqual(await db.query("select * from chat_usage where who = 'someone'"), []);
});

test('the app keeps working after the database drops its connections', async () => {
  await db.query('select 1');
  await owner.query(
    "select pg_terminate_backend(pid) from pg_stat_activity where usename = 'genie_app' and datname = current_database()",
  );
  await new Promise(done => setTimeout(done, 100));
  assert.equal((await db.query('select 1 as one'))[0]!.one, 1);
});
