// npm test: starts a throwaway Postgres, builds the database once, then runs every test file.
// Each test file copies that database (tests/helpers/database.ts), so files cannot disturb each other.
import { spawn } from 'node:child_process';
import { globSync, rmSync } from 'node:fs';
import { type AddressInfo, createServer } from 'node:net';
import pg from 'pg';
import { buildDatabase } from '../db/build.ts';
import { APP_PASSWORD, randomName, startPostgres } from './local-postgres.ts';

/** One that the system says is free. A guess can hit a port of another program. */
const freePort = () =>
  new Promise<number>(done => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => done(port));
    });
  });

const folder = `.data/${randomName('test')}`;
const port = await freePort();
const server = await startPostgres({ folder, port });
let exitCode = 1;
try {
  const owner = new pg.Client({ connectionString: server.ownerUrl('postgres') });
  await owner.connect();
  await owner.query('create database template_twiggy');
  await owner.end();
  await buildDatabase(server.ownerUrl('template_twiggy'), APP_PASSWORD);

  const wanted = process.argv.slice(2);
  const files = wanted.length ? wanted : globSync('tests/**/*.test.ts').toSorted();
  const env = { ...process.env, TEST_OWNER_URL: server.ownerUrl('postgres'), TEST_APP_URL: server.appUrl('postgres') };
  const tests = spawn(process.execPath, ['--test', '--test-concurrency=4', ...files], { stdio: 'inherit', env });
  exitCode = await new Promise<number>(done => tests.on('close', code => done(code ?? 1)));
} finally {
  await server.stop();
  rmSync(folder, { recursive: true, force: true });
}
process.exitCode = exitCode;
