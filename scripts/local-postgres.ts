// A real Postgres for development and tests, with nothing to install by hand.
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import EmbeddedPostgres from 'embedded-postgres';

const OWNER = 'postgres';
const PASSWORD = 'local-only';

export type LocalPostgres = { ownerUrl(database: string): string; appUrl(database: string): string; stop(): Promise<void> };
export const APP_PASSWORD = 'local-only-app';

export async function startPostgres(options: { folder: string; port: number; keep: boolean }): Promise<LocalPostgres> {
  const server = new EmbeddedPostgres({
    databaseDir: options.folder,
    port: options.port,
    user: OWNER,
    password: PASSWORD,
    persistent: options.keep,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => {},
    onError: () => {},
  });
  if (!existsSync(`${options.folder}/PG_VERSION`)) await server.initialise();
  await server.start();
  const url = (user: string, password: string) => (database: string) =>
    `postgres://${user}:${password}@127.0.0.1:${options.port}/${database}`;
  return { ownerUrl: url(OWNER, PASSWORD), appUrl: url('genie_app', APP_PASSWORD), stop: () => server.stop() };
}

export const randomName = (prefix: string) => `${prefix}_${randomBytes(6).toString('hex')}`;
