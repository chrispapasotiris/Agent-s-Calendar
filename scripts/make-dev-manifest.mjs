#!/usr/bin/env node
/** Build the rolling dev-channel manifest.
 *
 * The dev app cannot read GitHub Pages (that is the stable feed). It reads a
 * single stable URL — releases/download/dev-channel/versions-dev.json — which
 * CI overwrites on every dev build. Only prereleases ever appear here.
 *
 * Usage: node scripts/make-dev-manifest.mjs [version]
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.cwd();
const manifest = JSON.parse(await readFile(join(root, 'versions.json'), 'utf8'));
const version = process.argv[2] || manifest.latest;
const release = manifest.releases.find(r => r.version === version);
if (!release) { console.error(`Release ${version} not found in versions.json`); process.exit(1); }

const dev = {
  channel: 'dev',
  latest: version,
  generatedAt: new Date().toISOString(),
  releases: [{
    version,
    date: release.date,
    notes: `[DEV] ${release.notes}`,
    files: release.files,
    integrity: release.integrity,
  }],
};
await writeFile(join(root, 'versions-dev.json'), JSON.stringify(dev, null, 2) + '\n');
console.log(`✔ versions-dev.json written for dev ${version}`);
