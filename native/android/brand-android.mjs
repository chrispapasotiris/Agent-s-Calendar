#!/usr/bin/env node
/** Apply Orbit branding + version to the generated Capacitor Android project.
 *  Capacitor's template ships its own default launcher icon and versionName "1.0",
 *  which is why the installed app looked like a generic Capacitor app.
 *  Run after `npx cap add android`:  node brand-android.mjs
 */
import { readFile, writeFile, readdir, copyFile, mkdir, rm, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const resDir = join(here, 'android', 'app', 'src', 'main', 'res');
// The dev channel ships amber "DEV" icons so the two apps are never confused.
const channel = (process.env.ORBIT_CHANNEL || 'stable').toLowerCase();
const srcDir = join(here, channel === 'dev' ? 'resources-dev' : 'resources');
const pkg = JSON.parse(await readFile(join(here, 'package.json'), 'utf8'));

try { await access(resDir); } catch {
  console.error('Android platform not found. Run "npx cap add android" first.');
  process.exit(1);
}

// 1. Launcher icons for every density.
const densities = (await readdir(srcDir)).filter(d => d.startsWith('mipmap-'));
for (const d of densities) {
  const from = join(srcDir, d);
  const to = join(resDir, d);
  await mkdir(to, { recursive: true });
  for (const f of await readdir(from)) await copyFile(join(from, f), join(to, f));
}
console.log(`✔ Orbit launcher icons applied (${densities.length} densities, channel=${channel})`);

// 2. Drop the template adaptive-icon XML, otherwise Android keeps showing
//    the Capacitor foreground drawable on top of our PNG.
for (const entry of await readdir(resDir)) {
  if (!entry.startsWith('mipmap-anydpi')) continue;
  for (const f of await readdir(join(resDir, entry))) {
    if (f.startsWith('ic_launcher') && f.endsWith('.xml')) {
      await rm(join(resDir, entry, f));
      console.log(`  removed template adaptive icon ${entry}/${f}`);
    }
  }
}

// 3. Notification sounds must live in res/raw for Android channels.
// Android resource names may not be Java keywords ("double" broke CI), so every
// raw sound is prefixed. The app uses the same orbit_sound_<id>.wav mapping.
const soundsDir = join(here, '..', '..', 'releases', JSON.parse(await readFile(join(here,'..','..','versions.json'),'utf8')).latest, 'sounds');
try {
  const rawDir = join(here, 'android', 'app', 'src', 'main', 'res', 'raw');
  await rm(rawDir, { recursive: true, force: true });
  await mkdir(rawDir, { recursive: true });
  const files = (await readdir(soundsDir)).filter(f => f.endsWith('.wav'));
  for (const f of files) {
    const target = `orbit_sound_${f}`;
    if (!/^[a-z][a-z0-9_]*\.wav$/.test(target)) throw new Error(`Unsafe Android resource name: ${target}`);
    await copyFile(join(soundsDir, f), join(rawDir, target));
  }
  console.log(`✔ ${files.length} notification sounds copied to res/raw as orbit_sound_*.wav`);
} catch (err) { console.warn(`⚠ notification sounds not copied (${err.message}); system default will be used`); }

// 4. Real version instead of the template's 1.0.
const gradlePath = join(here, 'android', 'app', 'build.gradle');
let gradle = await readFile(gradlePath, 'utf8');
const parts = String(pkg.version).split('.').map(n => parseInt(n, 10) || 0);
const versionCode = (parts[0] || 0) * 10000 + (parts[1] || 0) * 100 + (parts[2] || 0);
gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${pkg.version}"`);
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
await writeFile(gradlePath, gradle);
console.log(`✔ versionName ${pkg.version} / versionCode ${versionCode}`);
