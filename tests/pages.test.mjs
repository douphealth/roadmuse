import test from 'node:test';
import assert from 'node:assert/strict';
import { rebase } from '../scripts/pages-paths.mjs';

test('GitHub Pages assets stay inside the roadmuse subdirectory', () => {
  assert.equal(rebase('"/engine/app.mjs" url("/fonts/font.woff2") "/favicon.svg"'), '"/roadmuse/engine/app.mjs" url("/roadmuse/fonts/font.woff2") "/roadmuse/favicon.svg"');
});
test('GitHub Pages rebasing is idempotent and preserves module-relative paths', () => {
  const text = '"/roadmuse/engine/app.mjs" "./worker.mjs" "https://api.panoramax.xyz/api"';
  assert.equal(rebase(text), text);
});
/* The app runs on its own: no shipped source file may reach for a Lovable service, a database or a sign-in. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const files = (dir, skip) => readdirSync(dir).flatMap((n) => { const f = join(dir, n); return skip.test(f) ? [] : statSync(f).isDirectory() ? files(f, skip) : /\.(?:tsx?|mjs|css)$/.test(f) ? [f] : []; });
test('the app that is shipped names no Lovable service, database or sign-in', () => {
  const root = new URL('..', import.meta.url).pathname;
  const shipped = [...files(join(root, 'src'), /src\/(?:integrations|test|routeTree)/), ...files(join(root, 'public/engine'), /engine\/lib/)];
  const bad = shipped.filter((f) => /lovable|supabase|createServerFn|ai-gateway/i.test(readFileSync(f, 'utf8')));
  assert.deepEqual(bad.map((f) => f.slice(root.length)), []);
});

/* Most engine modules only ever run in a browser: at least make sure every one of them can be read. */
import { execFileSync } from 'node:child_process';
test('every engine module is valid JavaScript', () => {
  const root = new URL('..', import.meta.url).pathname;
  for (const f of files(join(root, 'public/engine'), /engine\/lib/).filter((f) => f.endsWith('.mjs'))) execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
});
