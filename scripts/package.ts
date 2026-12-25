// npm run package: after `npm run build`, gathers everything the server needs in .next/standalone.
// Next.js leaves the browser's files out, because some hosts serve them from elsewhere.
import { cpSync, existsSync, rmSync } from 'node:fs';

const target = '.next/standalone';
cpSync('.next/static', `${target}/.next/static`, { recursive: true });
if (existsSync('public')) cpSync('public', `${target}/public`, { recursive: true });
cpSync('start.mjs', `${target}/start.mjs`);
// Next.js copies these in; secrets belong in the server's settings.
for (const file of ['.env', '.env.local', '.env.production']) rmSync(`${target}/${file}`, { force: true });
console.log(`Ready: ${target}. Start it with: node start.mjs`);
