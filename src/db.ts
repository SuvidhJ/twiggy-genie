// The one connection pool. Everything in src/ talks to Postgres through this file.
import pg from 'pg';

export type Row = Record<string, any>;
export type Queryable = { query(text: string, values?: unknown[]): Promise<Row[]> };

const shared = globalThis as unknown as { twiggyPool?: pg.Pool };

function createPool() {
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 5000,
  });
  // Without this listener, a database restart stops the whole app.
  pool.on('error', error => console.error('database: idle connection lost:', error.message));
  return pool;
}

// Next.js can load this file more than once in one process; all copies must share the pool.
export const pool = (shared.twiggyPool ??= createPool());

export const db: Queryable = {
  query: async (text, values) => (await pool.query(text, values)).rows,
};

// Runs work in one transaction. Inside it use only the `tx` you are given: asking the pool
// for a second connection there can freeze the app when many requests arrive together.
export async function transaction<T>(work: (tx: Queryable) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken: Error | undefined;
  const onError = (error: Error) => { broken = error; };
  client.on('error', onError);
  try {
    await client.query('begin');
    const result = await work({ query: async (text, values) => (await client.query(text, values)).rows });
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback').catch(failure => { broken = failure; });
    throw error;
  } finally {
    client.off('error', onError);
    client.release(broken);
  }
}
