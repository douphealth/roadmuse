import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { rebase } from './pages-paths.mjs';

// Run after ROADMUSE_PAGES=true bun run build. Ship only public client files.
const target = resolve(process.argv[2] || '/tmp/roadmuse-pages');
const candidates = ['dist/client', '.output/public'];
let source;
for (const path of candidates) {
  try { await readFile(join(path, 'roadmuse/index.html')); source = path; break; } catch {}
  try { await readFile(join(path, 'index.html')); source = path; break; } catch {}
}
if (!source) throw new Error('No prerendered index.html found. Build with ROADMUSE_PAGES=true first.');
await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await cp(source, target, { recursive: true });
try { await cp(join(target, 'roadmuse/index.html'), join(target, 'index.html')); } catch {}

async function patch(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) await patch(file);
    else if (/\.(?:html|js|mjs|css|json)$/.test(file)) {
      const before = await readFile(file, 'utf8');
      const after = rebase(before);
      if (before !== after) await writeFile(file, after);
    }
  }
}
// Leftovers of the build that GitHub Pages has no use for.
for (const extra of ['roadmuse', '_headers', '.vite', 'output.json']) await rm(join(target, extra), { recursive: true, force: true });
await patch(target);
await writeFile(join(target, '.nojekyll'), '');
console.log(`GitHub Pages files exported to ${target}`);