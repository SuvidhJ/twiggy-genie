// npm test: starts a throwaway Postgres, builds the database once, then runs every test file.
// Each test file copies that database (tests/helpers/database.ts), so files cannot disturb each other.
import { spawn } from 'node:child_process';
import { globSync, rmSync } from 'node:fs';
import pg from 'pg';
import { buildDatabase } from '../db/build.ts';
import { APP_PASSWORD, randomName, startPostgres } from './local-postgres.ts';

const folder = `.data/${randomName('test')}`;
const port = 55000 + Math.floor(Math.random() * 1000);
const server = await startPostgres({ folder, port, keep: false });
let exitCode = 1;
try {
  const owner = new pg.Client({ connectionString: server.ownerUrl('postgres') });
  await owner.connect();
  await owner.query('create database template_twiggy');
  await owner.end();
  await buildDatabase(server.ownerUrl('template_twiggy'), APP_PASSWORD);

  const wanted = process.argv.slice(2);
  const files = wanted.length ? wanted : globSync('tests/**/*.test.ts').sort();
  const env = { ...process.env, TEST_OWNER_URL: server.ownerUrl('postgres'), TEST_APP_URL: server.appUrl('postgres') };
  const tests = spawn(process.execPath, ['--test', '--test-concurrency=4', ...files], { stdio: 'inherit', env });
  exitCode = await new Promise<number>(done => tests.on('close', code => done(code ?? 1)));
} finally {
  await server.stop();
  rmSync(folder, { recursive: true, force: true });
}
process.exitCode = exitCode;
