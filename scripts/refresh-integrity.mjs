#!/usr/bin/env node
/** Recompute SHA-256 for every file of every release after editing a release.
 * Releases are immutable once published; this is for in-development edits only.
 * Usage: node scripts/refresh-integrity.mjs
 */
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const root = process.cwd();
const manifest = JSON.parse(await readFile(join(root, 'versions.json'), 'utf8'));

async function list(base, prefix = '') {
  const out = [];
  for (const e of await readdir(join(base, prefix), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...await list(base, rel));
    else if (e.isFile()) out.push(rel);
  }
  return out.sort();
}

for (const r of manifest.releases) {
  const base = join(root, 'releases', r.version);
  r.files = await list(base);
  r.integrity = {};
  for (const f of r.files) {
    r.integrity[f] = 'sha256-' + createHash('sha256').update(await readFile(join(base, f))).digest('base64');
  }
}
await writeFile(join(root, 'versions.json'), JSON.stringify(manifest, null, 2) + '\n');

// Keep the service worker precache list in sync with the newest release.
const newest = manifest.releases.find(r => r.version === manifest.latest);
const ordered = [...newest.files.filter(f => !f.startsWith('sounds/')), ...newest.files.filter(f => f.startsWith('sounds/'))];
const swPath = join(root, 'sw.js');
const sw = (await readFile(swPath, 'utf8'))
  .replace(/const RELEASE_FILES = \[[\s\S]*?\];/, `const RELEASE_FILES = ${JSON.stringify(ordered)};`)
  .replace(/const INITIAL_RELEASE = '[^']+';/, `const INITIAL_RELEASE = '${manifest.latest}';`);
await writeFile(swPath, sw);
console.log(`✔ integrity refreshed for ${manifest.releases.length} releases; sw precaches ${ordered.length} files of ${manifest.latest}`);
