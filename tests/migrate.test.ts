// A database that was built long ago and then migrated must be the same as one built today.
import { owner } from './helpers/database.ts';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { after, test } from 'node:test';
import pg from 'pg';
import { migrate } from '../db/migrate.ts';
import { randomName } from '../scripts/local-postgres.ts';

const schema = await readFile('db/schema.sql', 'utf8');
const connect = async (database: string) => {
  const client = new pg.Client({ connectionString: process.env.TEST_OWNER_URL!.replace(/[^/]+$/, database) });
  await client.connect();
  return client;
};
const server = await connect('postgres');
/** As the live one was before there were migrations. */
async function buildOld() {
  const name = randomName('old');
  await server.query(`create database ${name}`);
  const [old, second] = [await connect(name), await connect(name)];
  after(async () => {
    await old.end();
    await second.end();
    await server.query(`drop database ${name} with (force)`);
  });
  await old.query(schema);
  return [old, second] as const;
}
const [old] = await buildOld();
after(() => server.end());

/** Everything that makes two databases alike: columns, constraints, indexes, functions, views and rights. */
async function shapeOf(database: pg.Client | pg.Pool) {
  const { rows } = await database.query(`
    select 'column' as kind, table_name || '.' || column_name as name,
      concat_ws(' ', ordinal_position, udt_name, domain_name, is_nullable, column_default) as is
      from information_schema.columns where table_schema = 'public'
    union all select 'constraint', conrelid::regclass || ' ' || conname, pg_get_constraintdef(oid)
      from pg_constraint where connamespace = 'public'::regnamespace
    union all select 'index', indexname, indexdef from pg_indexes where schemaname = 'public'
    union all select 'view', viewname, definition from pg_views where schemaname = 'public'
    union all select 'function', oid::regprocedure::text, prosrc from pg_proc where pronamespace = 'public'::regnamespace
    union all select 'rights', relname, relacl::text from pg_class where relnamespace = 'public'::regnamespace
    union all select 'column rights', attrelid::regclass || '.' || attname, attacl::text
      from pg_attribute where attacl is not null and attrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace)
    order by 1, 2, 3`);
  return rows.map(({ kind, name, is }) => `${kind} ${name}: ${is}`);
}

test('a database from before migrations becomes the same as a new one, and keeps its data', async () => {
  await old.query(`insert into users (id, name, email, "emailVerified") values ('u', 'U', 'u@example.invalid', false)`);
  await old.query(
    "insert into mcp_tokens (token_hash, user_id, expires_at) values ('h', 'u', now() + interval '1 day')",
  );
  assert.notDeepEqual(await shapeOf(old), await shapeOf(owner));

  assert.deepEqual(await migrate(old), ['0001_connections.sql']);
  assert.deepEqual(await shapeOf(old), await shapeOf(owner));
  const { rows } = await old.query('select token_hash, user_id, connection_id from mcp_tokens');
  assert.deepEqual(rows, [{ token_hash: 'h', user_id: 'u', connection_id: null }]);
});

test('a second run changes nothing, also when two run at once', async () => {
  assert.deepEqual(await migrate(old), []);
  const [first, second] = await buildOld();
  const both = await Promise.all([migrate(first), migrate(second)]);
  assert.deepEqual(both.flat(), ['0001_connections.sql']);
  assert.deepEqual(await shapeOf(first), await shapeOf(owner));
});

test('a migration that fails leaves the database as it was', async () => {
  await old.query('delete from migrations');
  const before = await shapeOf(old);
  await assert.rejects(migrate(old), /0001_connections.sql changed nothing: .*already exists/);
  assert.deepEqual(await shapeOf(old), before);
  assert.equal((await old.query('select from migrations')).rowCount, 0);
});

test('the first schema is still the one the live database was built from', () => {
  const statements = schema.replace(/--.*$/gm, '').replace(/\s+/g, ' ').trim();
  const print = createHash('sha256').update(statements).digest('hex').slice(0, 16);
  assert.equal(print, 'e5a6ea2542558f2a', 'do not edit db/schema.sql: add a file to db/migrations');
});
