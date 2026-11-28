#!/usr/bin/env node
/** Give every CI build the SAME signing key.
 *
 * Why this matters: Android refuses to install an update whose signature differs
 * from the installed app. GitHub runners generate a fresh debug keystore on every
 * run, so in-app updates would always fail with "App not installed".
 *
 * By default we use the repository's sideloading key (native/android/signing/
 * orbit-update.p12). For stronger security, provide your own key through the
 * GitHub secrets documented in NATIVE.md — the script picks it up automatically.
 */
import { readFile, writeFile, copyFile, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const appDir = join(here, 'android', 'app');
const gradlePath = join(appDir, 'build.gradle');

try { await access(gradlePath); } catch {
  console.error('Android platform not found. Run "npx cap add android" first.');
  process.exit(1);
}

const source = process.env.ORBIT_KEYSTORE_FILE || join(here, 'signing', 'orbit-update.p12');
const storePassword = process.env.ORBIT_KEYSTORE_PASSWORD || 'orbit-calendar';
const keyAlias = process.env.ORBIT_KEY_ALIAS || 'orbit';
const keyPassword = process.env.ORBIT_KEY_PASSWORD || storePassword;

await copyFile(source, join(appDir, 'orbit-update.p12'));

let gradle = await readFile(gradlePath, 'utf8');
if (!gradle.includes('signingConfigs.orbit')) {
  const q = s => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const block = `
    signingConfigs {
        orbit {
            storeFile file("orbit-update.p12")
            storePassword "${q(storePassword)}"
            keyAlias "${q(keyAlias)}"
            keyPassword "${q(keyPassword)}"
            storeType "PKCS12"
        }
    }
`;
  gradle = gradle.replace(/android\s*\{/, 'android {' + block);
  gradle += `
// Stable signature so in-app updates install over the previous version.
android.buildTypes.debug.signingConfig = android.signingConfigs.orbit
android.buildTypes.release.signingConfig = android.signingConfigs.orbit
`;
  await writeFile(gradlePath, gradle);
  console.log(`✔ Stable signing config applied (${process.env.ORBIT_KEYSTORE_FILE ? 'custom key from secrets' : 'repository sideloading key'})`);
} else {
  console.log('✔ Signing config already present');
}
