// How the built app starts on a server: `exec node start.mjs`, so that Node itself gets the stop signal.
import { rmSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';

// Azure may put the container's name in HOSTNAME, and Next.js would then listen on that name only.
process.env.HOSTNAME = '0.0.0.0';
// Next.js keeps a copy of each page here and reads it before the page of the new build. A deployment leaves files
// that it does not know, so visitors would get the pages of an older version for ever.
rmSync(new URL('.next/server/route-cache', import.meta.url), { recursive: true, force: true });
await import('./server.js');

// The first visitors after a start would wait for code to load and for database connections. So we are the first.
const here = `http://127.0.0.1:${process.env.PORT ?? 3000}`;
const get = path => fetch(here + path, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
async function warmUp() {
  for (let i = 0; i < 60 && !(await get('/api/health')); i++) await setTimeout(500, null, { ref: false });
  const first = ['/genie', '/api/auth/get-session', '/api/profile', '/api/ideas', '/api/v1/cart'];
  await Promise.all([...first, ...Array(5).fill('/api/health')].map(get));
}
void warmUp();
