import { execFileSync } from 'node:child_process';
import type { NextConfig } from 'next';

// Next.js puts small scripts inside the page, hence 'unsafe-inline'. Nothing may load from another site.
const contentSecurity = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/** Which commit is running: /api/health tells it. */
function commit() {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8', stdio: 'pipe' }).trim();
  } catch {
    return 'unknown'; // built from a copy without git
  }
}

const config: NextConfig = {
  env: { COMMIT: commit() },
  output: 'standalone',
  outputFileTracingIncludes: { '/{mcp,connect/mcp}': ['./src/mcp/card/*'] }, // read while running, so the build cannot see them
  poweredByHeader: false,
  headers: async () => [
    {
      source: '/(.*)',
      headers: [
        { key: 'Content-Security-Policy', value: contentSecurity },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(self)' },
        { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
      ],
    },
    {
      // An assistant's page may open this one in a small window and wait for it. 'same-origin' would cut them apart.
      source: '/connect/authorize',
      headers: [{ key: 'Cross-Origin-Opener-Policy', value: 'unsafe-none' }],
    },
  ],
};
export default config;
