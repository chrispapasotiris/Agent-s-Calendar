#!/usr/bin/env node
/** Give every CI build the SAME signing key.
 *
 * Why this matters: Android refuses to install an update whose signature differs
 * from the installed app. GitHub runners generate a fresh debug keystore on every
 * run, so in-app updates would always fail with "App not installed".
 *
 * The key MUST come from GitHub Secrets. It used to fall back to a keystore
 * committed in this repo with a hardcoded password — and the Pages deploy
 * published the whole repo, so both the key and its password were public.
 * Anyone could then sign a fake "update" that Android would accept as genuine.
 * There is deliberately no fallback now: no secrets, no build.
 */
import { readFile, writeFile, copyFile, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const appDir = join(here, 'android', 'app');
const gradlePath = join(appDir, 'build.gradle');

const source = process.env.ORBIT_KEYSTORE_FILE || '';
const storePassword = process.env.ORBIT_KEYSTORE_PASSWORD || '';
const keyAlias = process.env.ORBIT_KEY_ALIAS || '';
const keyPassword = process.env.ORBIT_KEY_PASSWORD || storePassword;

// Fail loudly rather than silently shipping a publicly-known signing key.
if (!source || !storePassword || !keyAlias) {
  console.error(
    '\n✖ Δεν βρέθηκε κλειδί υπογραφής.\n\n' +
    'Το Android build απαιτεί τα δικά σου secrets:\n' +
    '  ORBIT_KEYSTORE_BASE64, ORBIT_KEYSTORE_PASSWORD, ORBIT_KEY_ALIAS\n\n' +
    'Δες το NATIVE.md για το πώς φτιάχνεις ένα δικό σου keystore.\n' +
    'Δεν υπάρχει πλέον fallback κλειδί μέσα στο repo — ήταν δημόσιο.\n'
  );
  process.exit(1);
}
try { await access(source); } catch {
  console.error(`✖ Το keystore δεν βρέθηκε: ${source}`);
  process.exit(1);
}

try { await access(gradlePath); } catch {
  console.error('Android platform not found. Run "npx cap add android" first.');
  process.exit(1);
}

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
