// npm run package: after `npm run build`, gathers everything the server needs in .next/standalone.
// Next.js leaves the browser's files out, because some hosts serve them from elsewhere.
import { cpSync, existsSync, globSync, realpathSync, rmSync } from 'node:fs';

const target = '.next/standalone';
cpSync('.next/static', `${target}/.next/static`, { recursive: true });
if (existsSync('public')) cpSync('public', `${target}/public`, { recursive: true });
cpSync('start.mjs', `${target}/start.mjs`);
// Next.js links some packages here. A zip loses links, so put the real files in their place.
for (const link of globSync(`${target}/.next/node_modules/{*,@*/*}`)) {
  const files = realpathSync(link);
  rmSync(link, { recursive: true });
  cpSync(files, link, { recursive: true });
}
// Next.js copies these in; secrets belong in the server's settings.
for (const file of globSync(`${target}/.env*`)) rmSync(file);
console.log(`Ready: ${target}. Start it with: node start.mjs`);
