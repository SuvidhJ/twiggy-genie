// Import this first in any test that needs the database: it points DATABASE_URL at a fresh copy.
import { after } from 'node:test';
import pg from 'pg';
import { randomName } from '../../scripts/local-postgres.ts';

const { TEST_OWNER_URL, TEST_APP_URL } = process.env;
if (!TEST_OWNER_URL || !TEST_APP_URL) throw new Error('Run the tests with: npm test');

const name = randomName('t');
const on = (url: string) => url.replace(/[^/]+$/, name);

const server = new pg.Client({ connectionString: TEST_OWNER_URL });
await server.connect();
await server.query(`create database ${name} template template_twiggy`);
process.env.DATABASE_URL = on(TEST_APP_URL);
process.env.APP_URL = 'http://twiggy.test';
process.env.BETTER_AUTH_SECRET = 'only-for-tests-0123456789abcdefgh';

/** The owner's connection, for looking at things the app itself may not see. */
export const owner = new pg.Pool({ connectionString: on(TEST_OWNER_URL), max: 3 });
owner.on('error', () => {});

after(async () => {
  const { pool } = await import('../../src/db.ts');
  await pool.end();
  await owner.end();
  await server.query(`drop database ${name} with (force)`);
  await server.end();
});
