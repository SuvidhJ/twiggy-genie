// A real Postgres for development and tests, with nothing to install by hand.
// The embedded-postgres package brings the programs; we run them with Postgres's own pg_ctl.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';

// No pipes: the server would keep them open, and we would wait for it forever.
const run = (program: string, args: string[]) =>
  new Promise<void>((done, fail) => {
    spawn(program, args, { stdio: 'ignore' })
      .on('error', fail)
      .on('exit', code =>
        code === 0 ? done() : fail(new Error(`${basename(program)} ${args[0]} failed with code ${code}`)),
      );
  });
const PLATFORM = process.platform === 'win32' ? 'windows' : process.platform;

export const APP_PASSWORD = 'local-only';
export const randomName = (prefix: string) => `${prefix}_${randomBytes(6).toString('hex')}`;

export async function startPostgres(options: { folder: string; port: number }) {
  const { initdb, pg_ctl } = (await import(`@embedded-postgres/${PLATFORM}-${process.arch}`)) as Record<string, string>;
  const folder = resolve(options.folder);
  // It listens on this computer only, so local connections need no password.
  if (!existsSync(`${folder}/PG_VERSION`)) {
    await run(initdb!, ['-D', folder, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C']);
  }
  await run(pg_ctl!, [
    'start',
    '-w',
    '-D',
    folder,
    '-l',
    `${folder}/server.log`,
    '-o',
    `-p ${options.port} -h 127.0.0.1`,
  ]).catch(error => {
    throw new Error(`${error.message}. Is port ${options.port} in use? The reason is in ${folder}/server.log`);
  });

  const url = (user: string) => (database: string) => `postgres://${user}@127.0.0.1:${options.port}/${database}`;
  return {
    ownerUrl: url('postgres'),
    appUrl: url('genie_app'),
    stop: async () => {
      await run(pg_ctl!, ['stop', '-w', '-m', 'fast', '-D', folder]);
    },
  };
}
