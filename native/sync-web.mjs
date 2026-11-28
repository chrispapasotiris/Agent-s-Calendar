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
await mkdir(join(here,'desktop','build'), { recursive: true });
await cp(join(root,'icons','icon-512.png'), join(here,'desktop','build','icon.png'));
console.log('✔ native web assets synced');
