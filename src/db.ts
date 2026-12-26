// The one connection pool. Everything in src/ talks to Postgres through this file.
import pg from 'pg';

type Row = Record<string, any>;
export type Queryable = { query(text: string, values?: unknown[]): Promise<Row[]> };

const shared = globalThis as unknown as { twiggyPool?: pg.Pool };

function createPool() {
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 600_000, // a new connection takes longer than most requests
    // One slow query must not hold a connection for ever, and one lost transaction must not hold a cart's lock.
    statement_timeout: 15_000,
    idle_in_transaction_session_timeout: 30_000,
    application_name: 'twiggy',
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
  const onError = (error: Error) => {
    broken = error;
  };
  client.on('error', onError);
  try {
    await client.query('begin');
    const result = await work({ query: async (text, values) => (await client.query(text, values)).rows });
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback').catch(failure => {
      broken = failure;
    });
    throw error;
  } finally {
    client.off('error', onError);
    client.release(broken);
  }
}

// ---------- When Postgres restarts or the network drops

const LOST = new Set([
  '57P01',
  '57P02',
  '57P03',
  '08000',
  '08003',
  '08006',
  'ECONNRESET',
  'ECONNREFUSED',
  'EPIPE',
  'ETIMEDOUT',
]);

function isConnectionLost(error: any): boolean {
  if (!error) return false;
  return (
    LOST.has(error.code) ||
    /connection terminated|timeout exceeded when trying to connect/i.test(error.message ?? '') ||
    isConnectionLost(error.cause)
  );
}

/** Only for work that is safe to do twice. */
export async function retryOnce<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!isConnectionLost(error)) throw error;
    await new Promise(resolve => setTimeout(resolve, 200));
    return work();
  }
}
