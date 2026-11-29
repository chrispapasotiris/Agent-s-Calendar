#!/usr/bin/env node
/** Ensure the generated Capacitor Android manifest allows consent-gated updates and QR camera scanning. */
import { readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const manifestPath = join(here, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

let xml;
try {
  xml = await readFile(manifestPath, 'utf8');
} catch {
  console.error('Android platform not found. Run "npx cap add android" first.');
  process.exit(1);
}

const insert = [];
for (const permission of [
  'android.permission.INTERNET',
  'android.permission.CAMERA',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.VIBRATE',
  'android.permission.WAKE_LOCK',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.SCHEDULE_EXACT_ALARM',
]) {
  if (!xml.includes(`android:name="${permission}"`)) {
    insert.push(`    <uses-permission android:name="${permission}" />`);
  }
}
// Ο αμφίδρομος συγχρονισμός μιλάει σε http://192.168.x.x (τοπικό δίκτυο).
// Το περιεχόμενο είναι ΟΥΤΩΣ ΑΛΛΩΣ κρυπτογραφημένο AES-256-GCM με τον κωδικό.
if (!/android:usesCleartextTraffic=/.test(xml)) {
  xml = xml.replace(/<application\b/, '<application android:usesCleartextTraffic="true"');
}
if (!/android:name="android\.hardware\.camera"/.test(xml)) {
  insert.push('    <uses-feature android:name="android.hardware.camera" android:required="false" />');
}

if (insert.length > 0) {
  xml = xml.replace(/(<manifest\b[^>]*>)/, `$1\n${insert.join('\n')}`);
  await writeFile(manifestPath, xml);
  console.log('✔ Android manifest permissions ensured (INTERNET, CAMERA, optional camera feature)');
} else {
  console.log('✔ Android manifest permissions already present');
}
