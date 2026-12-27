// Builds the database from empty: the app's login, the schema, the dataset, then the migrations.
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { migrate } from './migrate.ts';

const here = (path: string) => new URL(path, import.meta.url);

// Column order here is the order of the JSON keys we read; the dataset calls raw_description "description".
const LOAD_RESTAURANTS = `
  insert into restaurants (id, name, city, cuisine, raw_description, lat, lng, rating, open_hours, is_open, price_band)
  select id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band
  from json_to_recordset($1::json) as r(id text, name text, city text, cuisine text, description text,
    lat float8, lng float8, rating numeric, open_hours text, is_open boolean, price_band integer)`;

const LOAD_DISHES = `
  insert into dishes (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating)
  select d.id, d.restaurant_id, d.name, d.veg_type, d.jain_friendly, d.spice_level,
    array(select json_array_elements_text(d.allergens)), d.price, d.prep_minutes, d.rating
  from json_to_recordset($1::json) as d(id text, restaurant_id text, name text, veg_type text, jain_friendly boolean,
    spice_level integer, allergens json, price integer, prep_minutes integer, rating numeric)`;

export async function buildDatabase(ownerUrl: string, appPassword: string): Promise<void> {
  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    const { rows } = await client.query('show server_encoding');
    if (rows[0].server_encoding !== 'UTF8')
      throw new Error('Create the database as UTF8: Hindi searches fail otherwise.');

    await createAppLogin(client, appPassword);
    await client.query('begin');
    await client.query(await readFile(here('./schema.sql'), 'utf8'));
    await client.query(LOAD_RESTAURANTS, [await readFile(here('./dataset/restaurants.json'), 'utf8')]);
    await client.query(LOAD_DISHES, [await readFile(here('./dataset/dishes.json'), 'utf8')]);
    await client.query('commit');
    await migrate(client);
    await client.query('analyze');
  } finally {
    await client.end();
  }
}

async function createAppLogin(client: pg.Client, password: string) {
  const { rowCount } = await client.query("select 1 from pg_roles where rolname = 'genie_app'");
  const secret = client.escapeLiteral(password);
  await client.query(`${rowCount ? 'alter' : 'create'} role genie_app login password ${secret}`);
}

// From the command line: OWNER_DATABASE_URL=... APP_DB_PASSWORD=... node db/build.ts
if (import.meta.main) {
  const { OWNER_DATABASE_URL, APP_DB_PASSWORD } = process.env;
  if (!OWNER_DATABASE_URL || !APP_DB_PASSWORD) throw new Error('Set OWNER_DATABASE_URL and APP_DB_PASSWORD.');
  await buildDatabase(OWNER_DATABASE_URL, APP_DB_PASSWORD);
  console.log('Database built and seeded.');
}
