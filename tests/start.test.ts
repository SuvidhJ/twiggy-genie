// How the built app starts on a server (start.mjs).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('a new version does not show pages that the version before it saved', () => {
  const site = mkdtempSync(join(tmpdir(), 'twiggy-start-'));
  try {
    const saved = join(site, '.next/server/route-cache/APP_PAGE');
    const built = join(site, '.next/server/app');
    for (const folder of [saved, built]) mkdirSync(folder, { recursive: true });
    writeFileSync(join(saved, 'genie.html'), 'old page');
    writeFileSync(join(built, 'genie.html'), 'new page');
    cpSync('start.mjs', join(site, 'start.mjs'));
    // In the place of the built server: says what is left when the server starts.
    writeFileSync(
      join(site, 'server.js'),
      "console.log(require('fs').readdirSync(__dirname + '/.next/server').join())",
    );
    // Started from another folder: the site's own files count, not the current folder's.
    assert.equal(
      execFileSync(process.execPath, [join(site, 'start.mjs')], { cwd: tmpdir() })
        .toString()
        .trim(),
      'app',
    );
    assert.ok(existsSync(join(built, 'genie.html')));
  } finally {
    rmSync(site, { recursive: true, force: true });
  }
});
