// npm run migrate: brings a database up to date. Every file in db/migrations runs once, in the order of its name.
import { readFile, readdir } from 'node:fs/promises';
import pg from 'pg';

const folder = new URL('./migrations/', import.meta.url);

/** Returns the names of the files that ran now. Each has its own transaction: it is applied completely or not at all. */
export async function migrate(owner: pg.Client): Promise<string[]> {
  const applied: string[] = [];
  for (const name of (await readdir(folder)).filter(file => file.endsWith('.sql')).toSorted()) {
    await owner.query('begin');
    try {
      // Two people who run this at once take turns. The lock goes when the transaction ends.
      await owner.query("select pg_advisory_xact_lock(hashtext('twiggy migrations'))");
      await owner.query(
        'create table if not exists migrations (name text primary key, applied_at timestamptz not null default now())',
      );
      const { rowCount } = await owner.query(
        'insert into migrations (name) values ($1) on conflict do nothing returning 1',
        [name],
      );
      if (rowCount) {
        await owner.query(await readFile(new URL(name, folder), 'utf8'));
        applied.push(name);
      }
      await owner.query('commit');
    } catch (error) {
      await owner.query('rollback');
      throw new Error(`${name} changed nothing: ${(error as Error).message}`, { cause: error });
    }
  }
  return applied;
}

// From the command line: OWNER_DATABASE_URL=... node db/migrate.ts
if (import.meta.main) {
  const { OWNER_DATABASE_URL } = process.env;
  if (!OWNER_DATABASE_URL) throw new Error('Set OWNER_DATABASE_URL.');
  const owner = new pg.Client({ connectionString: OWNER_DATABASE_URL });
  await owner.connect();
  try {
    console.log(`Applied: ${(await migrate(owner)).join(', ') || 'nothing, it was up to date'}.`);
  } finally {
    await owner.end();
  }
}
