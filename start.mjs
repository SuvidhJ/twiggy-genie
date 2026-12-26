// How the built app starts on a server: `exec node start.mjs`, so that Node itself gets the stop signal.
import { rmSync } from 'node:fs';

// Azure may put the container's name in HOSTNAME, and Next.js would then listen on that name only.
process.env.HOSTNAME = '0.0.0.0';
// Next.js keeps a copy of each page here and reads it before the page of the new build. A deployment leaves files
// that it does not know, so visitors would get the pages of an older version for ever.
rmSync(new URL('.next/server/route-cache', import.meta.url), { recursive: true, force: true });
await import('./server.js');
