// Next.js runs this once when the server starts. A missing setting should stop it here, with its name, and not at
// the first sign-up.
export async function register() {
  const missing = ['DATABASE_URL', 'APP_URL', 'BETTER_AUTH_SECRET'].filter(name => !process.env[name]);
  if (missing.length) throw new Error(`Missing settings: ${missing.join(', ')}. See .env.example.`);

  const site = process.env.APP_URL!;
  if (new URL(site).origin !== site) throw new Error(`APP_URL must look like https://example.com, but it is ${site}`);
  if (process.env.NEXT_RUNTIME === 'nodejs') (await import('./src/cleanup.ts')).keepClean();
}
