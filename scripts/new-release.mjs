#!/usr/bin/env node
/** Create a new immutable release from the current latest release.
 * Usage: node scripts/new-release.mjs 1.1.0 "Σημειώσεις έκδοσης"
 * - copies releases/<latest> -> releases/<new>
 * - updates APP_VERSION in the copied core.js
 * - regenerates versions.json with SHA-256 integrity for every file
 * - points the bootstrap + service worker at the new default release
 * Existing users keep their active version until they explicitly consent to update.
 */
import { readdir, readFile, writeFile, mkdir, cp } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const [version, ...notesParts] = process.argv.slice(2);
if (!/^\d+\.\d+\.\d+$/.test(version || '')) { console.error('Usage: npm run release -- 1.1.0 "notes"'); process.exit(1); }
const notes = notesParts.join(' ') || 'Βελτιώσεις και διορθώσεις.';
const root = process.cwd();
const releasesDir = join(root, 'releases');
const existing = (await readdir(releasesDir)).filter(d => /^\d+\.\d+\.\d+$/.test(d)).sort((a,b) => a.localeCompare(b, undefined, { numeric: true }));
const latest = existing.at(-1) || '1.0.0';
const target = join(releasesDir, version);
if (existing.includes(version)) { console.error(`Release ${version} already exists. Immutable releases cannot be overwritten.`); process.exit(1); }
await cp(join(releasesDir, latest), target, { recursive: true });
const corePath = join(target, 'core.js');
await writeFile(corePath, (await readFile(corePath, 'utf8')).replace(/export const APP_VERSION = '[^']+';/, `export const APP_VERSION = '${version}';`));

async function listFilesRecursive(base, prefix = '') {
  const out = [];
  for (const entry of await readdir(join(base, prefix), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...await listFilesRecursive(base, rel));
    else if (entry.isFile()) out.push(rel);
  }
  return out.sort();
}

const manifest = { latest: version, releases: [] };
for (const dir of [...existing, version].sort((a,b) => a.localeCompare(b, undefined, { numeric: true }))) {
  // Hash every shipped file, including sounds/*.wav, so native/PWA updates verify the full release.
  const files = await listFilesRecursive(join(releasesDir, dir));
  const integrity = {};
  for (const f of files) integrity[f] = 'sha256-' + createHash('sha256').update(await readFile(join(releasesDir, dir, f))).digest('base64');
  const old = (await readManifestSafe()).releases?.find(r => r.version === dir);
  manifest.releases.push({ version: dir, date: old?.date || new Date().toISOString().slice(0,10), notes: dir === version ? notes : (old?.notes || 'Αρχική έκδοση.'), files, integrity });
}
manifest.releases.sort((a,b) => b.version.localeCompare(a.version, undefined, { numeric: true }));
await writeFile(join(root, 'versions.json'), JSON.stringify(manifest, null, 2) + '\n');

// New installs bootstrap directly into the latest stable release.
const bootPath = join(root, 'boot.js');
await writeFile(bootPath, (await readFile(bootPath, 'utf8')).replace(/var DEFAULT_VERSION = '[^']+';/, `var DEFAULT_VERSION = '${version}';`));
const swPath = join(root, 'sw.js');
let swSrc = await readFile(swPath, 'utf8');
swSrc = swSrc.replace(/const INITIAL_RELEASE = '[^']+';/, `const INITIAL_RELEASE = '${version}';`);
// Precache every JS module of the new release, otherwise a newly added module
// (e.g. backup.js) would be missing offline and the app would fail to boot.
const newFiles = manifest.releases.find(r => r.version === version).files;
const ordered = [...newFiles.filter(f => !f.startsWith('sounds/')), ...newFiles.filter(f => f.startsWith('sounds/'))];
swSrc = swSrc.replace(/const RELEASE_FILES = \[[\s\S]*?\];/,
  `const RELEASE_FILES = ${JSON.stringify(ordered)};`);
await writeFile(swPath, swSrc);
// Keep the native wrapper versions in lockstep, otherwise the native tests
// fail on every release and the APK/installer reports the previous version.
for (const rel of ['native/android/package.json', 'native/desktop/package.json']) {
  const p = join(root, rel);
  try {
    const pkg = JSON.parse(await readFile(p, 'utf8'));
    pkg.version = version;
    await writeFile(p, JSON.stringify(pkg, null, 2) + '\n');
  } catch { /* wrapper missing in a trimmed checkout */ }
}
console.log(`✔ Release ${version} created from ${latest}. versions.json + bootstrap + native wrappers updated.`);
console.log('  Next: git add -A && git commit -m "release ' + version + '" && git push');

async function readManifestSafe() { try { return JSON.parse(await readFile(join(root, 'versions.json'), 'utf8')); } catch { return { releases: [] }; } }
