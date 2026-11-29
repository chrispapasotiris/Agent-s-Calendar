#!/usr/bin/env node
/** Apply a release channel to the native wrappers.
 *
 *   node native/apply-channel.mjs dev      → "Orbit Dev", app.orbit.calendar.dev
 *   node native/apply-channel.mjs stable   → "Orbit Calendar", app.orbit.calendar
 *
 * The dev channel is a SEPARATE app: different Android applicationId, different
 * Electron appId/productName and a different userData directory. It installs
 * alongside stable and can never read or overwrite the stable app's events.
 * That is the whole point — you test on dev, your real calendar stays on stable.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const channel = (process.argv[2] || process.env.ORBIT_CHANNEL || 'stable').toLowerCase();
if (!['stable', 'dev'].includes(channel)) { console.error('Channel must be "stable" or "dev".'); process.exit(1); }

const isDev = channel === 'dev';
const appId = isDev ? 'app.orbit.calendar.dev' : 'app.orbit.calendar';
const appName = isDev ? 'Orbit Dev' : 'Orbit Calendar';
const artifactBase = isDev ? 'Orbit-Dev' : 'Orbit-Calendar';

// 1. Capacitor (Android applicationId + launcher label).
const capPath = join(here, 'android', 'capacitor.config.json');
const cap = JSON.parse(await readFile(capPath, 'utf8'));
cap.appId = appId;
cap.appName = appName;
await writeFile(capPath, JSON.stringify(cap, null, 2) + '\n');

// 2. Electron identity. productName drives the userData folder on Windows/Linux,
//    and appId drives the Windows installer's upgrade code — both must differ,
//    otherwise a dev build would silently upgrade/replace the stable install.
const builderPath = join(here, 'desktop', 'electron-builder.yml');
let yml = await readFile(builderPath, 'utf8');
yml = yml.replace(/^appId:.*$/m, `appId: ${appId}`);
yml = yml.replace(/^productName:.*$/m, `productName: ${appName}`);
yml = yml.replace(/^artifactName:.*$/m, `artifactName: ${artifactBase}-\${version}-\${os}-\${arch}.\${ext}`);
yml = yml.replace(/^\s*StartupWMClass:.*$/m, `    StartupWMClass: ${appName}`);
await writeFile(builderPath, yml);

// 3. Window title + userData isolation in the Electron main process.
const mainPath = join(here, 'desktop', 'main.cjs');
let main = await readFile(mainPath, 'utf8');
// Anchor on the BrowserWindow option, not the first `title:` in the file
// (the save dialog also has one, which must keep its own Greek label).
main = main.replace(/(new BrowserWindow\(\{[\s\S]*?\n\s*title: )'[^']*'/, `$1'${appName}'`);
await writeFile(mainPath, main);

// 4. Desktop config carries the channel so the app knows which feed to read.
const cfgPath = join(here, 'desktop', 'config.json');
let cfg = {};
try { cfg = JSON.parse(await readFile(cfgPath, 'utf8')); } catch {}
cfg.channel = channel;
await writeFile(cfgPath, JSON.stringify(cfg, null, 2) + '\n');

// 5. Android package directories must match the applicationId, otherwise the
//    generated MainActivity/plugin land in the wrong package and the build fails.
const javaRoot = join(here, 'android', 'android', 'app', 'src', 'main', 'java');
try {
  const { readdir, mkdir, cp, rm } = await import('node:fs/promises');
  await readdir(javaRoot);
  const from = join(javaRoot, ...'app.orbit.calendar'.split('.'));
  const to = join(javaRoot, ...appId.split('.'));
  if (isDev) {
    await mkdir(join(javaRoot, 'app', 'orbit', 'calendar'), { recursive: true });
    await cp(from, to, { recursive: true });
  }
  const gradlePath = join(here, 'android', 'android', 'app', 'build.gradle');
  let gradle = await readFile(gradlePath, 'utf8');
  gradle = gradle.replace(/namespace\s+"[^"]*"/, `namespace "${appId}"`);
  gradle = gradle.replace(/applicationId\s+"[^"]*"/, `applicationId "${appId}"`);
  await writeFile(gradlePath, gradle);
  const stringsPath = join(here, 'android', 'android', 'app', 'src', 'main', 'res', 'values', 'strings.xml');
  let strings = await readFile(stringsPath, 'utf8');
  strings = strings.replace(/<string name="app_name">[^<]*<\/string>/, `<string name="app_name">${appName}</string>`);
  strings = strings.replace(/<string name="title_activity_main">[^<]*<\/string>/, `<string name="title_activity_main">${appName}</string>`);
  await writeFile(stringsPath, strings);
} catch { /* Android platform not generated yet — cap add will use capacitor.config.json */ }

console.log(`✔ channel=${channel} · appId=${appId} · name="${appName}" · artifacts=${artifactBase}-*`);
if (isDev) console.log('  Dev installs alongside stable and uses its own data directory.');
