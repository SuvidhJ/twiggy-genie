// npm run db: a local database that keeps its data in .data/, until Ctrl+C.
import pg from 'pg';
import { buildDatabase } from '../db/build.ts';
import { migrate } from '../db/migrate.ts';
import { APP_PASSWORD, startPostgres } from './local-postgres.ts';

const server = await startPostgres({ folder: '.data/dev', port: 54329 });
const owner = new pg.Client({ connectionString: server.ownerUrl('postgres') });
await owner.connect();
const { rowCount } = await owner.query("select 1 from pg_database where datname = 'twiggy'");
if (!rowCount) {
  await owner.query('create database twiggy');
  await buildDatabase(server.ownerUrl('twiggy'), APP_PASSWORD);
}
await owner.end();
const twiggy = new pg.Client({ connectionString: server.ownerUrl('twiggy') });
await twiggy.connect();
await migrate(twiggy); // for a database made by an older version
await twiggy.end();

console.log(`Database ready. In .env.local:\nDATABASE_URL=${server.appUrl('twiggy')}`);
process.on('SIGINT', async () => {
  await server.stop();
  process.exit(0);
});
setInterval(() => {}, 1 << 30);
