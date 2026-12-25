// How the built app starts on a server: `exec node start.mjs`, so that Node itself gets the stop signal.
// Azure may put the container's name in HOSTNAME, and Next.js would then listen on that name only.
process.env.HOSTNAME = '0.0.0.0';
await import('./server.js');
