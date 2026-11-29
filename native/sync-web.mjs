#!/usr/bin/env node
/** Copy the web app into native wrappers. Keeps web/ as the single source of truth. */
import { cp, mkdir, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const includeFiles = ['index.html','boot.js','boot.css','sw.js','manifest.webmanifest','versions.json','.nojekyll'];
const includeDirs = ['icons','releases'];
const targets = [join(here,'desktop','www'), join(here,'android','www')];

for (const target of targets) {
  await rm(target, { recursive: true, force: true });
  await mkdir(target, { recursive: true });
  for (const f of includeFiles) { try { await cp(join(root,f), join(target,f)); } catch {} }
  for (const d of includeDirs) await cp(join(root,d), join(target,d), { recursive: true });
}
// Native wrappers are bundled: without this they would read their own frozen
// versions.json and never discover a newer release.
const repo = process.env.GITHUB_REPOSITORY || '';
const owner = repo.split('/')[0] || '';
const name = repo.split('/')[1] || '';
const pagesUrl = process.env.ORBIT_PAGES_URL || (owner && name ? `https://${owner.toLowerCase()}.github.io/${name}/` : '');
const channel = (process.env.ORBIT_CHANNEL || 'stable').toLowerCase();
// Dev builds live in a SEPARATE PRIVATE repo so only the developer can see them.
// Stable never gets a devRepo, so it can never reach the private feed.
const devRepo = channel === 'dev' ? (process.env.ORBIT_DEV_REPO || '').trim() : '';
if (channel === 'dev' && !devRepo) {
  console.error('\n✖ Λείπει το ORBIT_DEV_REPO.\n  Τα dev builds δημοσιεύονται σε ξεχωριστό ΙΔΙΩΤΙΚΟ repo\n  (π.χ. owner/Dev-s-Calendar). Όρισέ το στο workflow.\n');
  process.exit(1);
}
const config = JSON.stringify({ pagesUrl, repo, devRepo, channel, generatedAt: new Date().toISOString() }, null, 2) + '\n';
for (const target of targets) await (await import('node:fs/promises')).writeFile(join(target,'orbit-config.json'), config);
console.log(pagesUrl ? `✔ update source: ${pagesUrl}` : '⚠ no GITHUB_REPOSITORY/ORBIT_PAGES_URL: native update check disabled');

await mkdir(join(here,'desktop','build'), { recursive: true });
const iconSrc = channel === 'dev' ? join(root,'native','android','resources-dev','icon-512.png') : join(root,'icons','icon-512.png');
await cp(iconSrc, join(here,'desktop','build','icon.png'));
console.log(`✔ native web assets synced (channel=${channel})`);
