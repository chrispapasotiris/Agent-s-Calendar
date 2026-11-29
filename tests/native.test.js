import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');
const versions = JSON.parse(await read('versions.json'));

test('desktop package has metadata required by electron-builder/deb', async () => {
  const pkg = JSON.parse(await read('native/desktop/package.json'));
  assert.equal(pkg.version, versions.latest);
  assert.match(pkg.homepage, /^https:\/\/github\.com\//);
  assert.match(pkg.repository?.url || '', /github\.com/);
  assert.match(pkg.author?.email || '', /@/);
});

test('electron-builder disables inferred publishing and sets Linux maintainer', async () => {
  const yml = await read('native/desktop/electron-builder.yml');
  assert.match(yml, /publish:\s*null/);
  assert.match(yml, /maintainer:\s*"Orbit Calendar <[^>]+@[^>]+>"/);
  assert.match(yml, /target:\s*AppImage/);
  assert.match(yml, /target:\s*deb/);
});

test('native workflow gates builds on tests and audit', async () => {
  const yml = await read('.github/workflows/native.yml');
  assert.match(yml, /needs:\s*verify/);
  assert.match(yml, /tests\/native\.test\.js/);
  assert.match(yml, /node scripts\/audit\.mjs/);
});

test('Android workflow avoids obsolete SDK tools package and installs Capacitor 6 SDK pieces', async () => {
  const yml = await read('.github/workflows/native.yml');
  // Η αρχική απαγόρευση του setup-android ήταν επειδή οι ΠΑΛΙΕΣ εκδόσεις του
  // ζητούσαν το obsolete 'tools' package που η Google δεν σερβίρει πια. Το v4 δεν
  // το ζητά και το αγνοεί με προειδοποίηση, οπότε επιτρέπεται — αλλά το 'tools'
  // παραμένει απαγορευμένο και τα hardcoded runner paths επίσης.
  assert.match(yml, /android-actions\/setup-android@v4/);
  assert.doesNotMatch(yml, /sdkmanager[^\n]*\stools(?:\s|$)/);
  assert.doesNotMatch(yml, /packages:[^\n]*\stools(?:\s|'|$)/);
  assert.match(yml, /accept-android-sdk-licenses: true/);
  assert.match(yml, /platforms;android-34/);
  assert.match(yml, /build-tools;34\.0\.0/);
  // Τα μονοπάτια του runner image αλλάζουν μεταξύ εκδόσεων του ubuntu-latest.
  assert.doesNotMatch(yml, /usr\/local\/lib\/android\/sdk/);
});

test('Android workflow builds debug APK and uploads it with a versioned name', async () => {
  const yml = await read('.github/workflows/native.yml');
  assert.match(yml, /npx cap add android/);
  assert.match(yml, /npx cap sync android/);
  assert.match(yml, /assembleDebug/);
  assert.match(yml, /app-debug\.apk/);
  assert.match(yml, /Orbit-Calendar-\$\{VERSION\}-android\.apk/);
  assert.match(yml, /path: native\/android\/Orbit-Calendar-\*-android\.apk/);
});

test('Android manifest patch keeps QR camera and consent-gated updates possible', async () => {
  const js = await read('native/android/patch-manifest.mjs');
  assert.match(js, /android\.permission\.INTERNET/);
  assert.match(js, /android\.permission\.CAMERA/);
  assert.match(js, /android\.hardware\.camera/);
  assert.match(js, /android:required="false"/);
});

test('native wrapper versions match the latest web release', async () => {
  const desktop = JSON.parse(await read('native/desktop/package.json'));
  const android = JSON.parse(await read('native/android/package.json'));
  assert.equal(desktop.version, versions.latest);
  assert.equal(android.version, versions.latest);
});

test('native sync copies the release selector, service worker and integrity manifest', async () => {
  const js = await read('native/sync-web.mjs');
  for (const f of ['index.html', 'boot.js', 'sw.js', 'versions.json', 'releases', 'icons']) {
    assert.ok(js.includes(`'${f}'`), `sync-web.mjs should include ${f}`);
  }
});

test('Android build applies Orbit branding instead of the Capacitor default', async () => {
  const yml = await read('.github/workflows/native.yml');
  assert.match(yml, /node brand-android\.mjs/);
  const js = await read('native/android/brand-android.mjs');
  assert.match(js, /ic_launcher\.png|densities/);
  assert.match(js, /mipmap-anydpi/);
  assert.match(js, /versionName/);
  assert.match(js, /versionCode/);
});

test('generated Android launcher icons exist for every density', async () => {
  const { readdir } = await import('node:fs/promises');
  const base = new URL('../native/android/resources/', import.meta.url);
  const dirs = (await readdir(base)).filter(d => d.startsWith('mipmap-')).sort();
  assert.deepEqual(dirs, ['mipmap-hdpi', 'mipmap-mdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi']);
  for (const d of dirs) {
    const files = await readdir(new URL(d + '/', base));
    assert.ok(files.includes('ic_launcher.png'), d);
    assert.ok(files.includes('ic_launcher_round.png'), d);
  }
});

test('REGRESSION: Android raw sound names are prefixed and never Java keywords', async () => {
  const brand = await read('native/android/brand-android.mjs');
  assert.match(brand, /orbit_sound_\$\{f\}/);
  assert.match(brand, /Unsafe Android resource name/);
  const { SOUND_IDS } = await import('../releases/' + versions.latest + '/core.js');
  const javaKeywords = new Set(['abstract','assert','boolean','break','byte','case','catch','char','class','const','continue','default','do','double','else','enum','extends','final','finally','float','for','goto','if','implements','import','instanceof','int','interface','long','native','new','package','private','protected','public','return','short','static','strictfp','super','switch','synchronized','this','throw','throws','transient','try','void','volatile','while','true','false','null']);
  for (const id of SOUND_IDS) {
    const name = `orbit_sound_${id}`;
    assert.match(name, /^[a-z][a-z0-9_]*$/);
    assert.ok(!javaKeywords.has(name), name);
    assert.ok(!javaKeywords.has(id) || name !== id, `${id} must not be used raw`);
  }
  const app = await read('releases/' + versions.latest + '/app.js');
  assert.match(app, /orbit_sound_\$\{builtIn\}\.wav/);
  assert.doesNotMatch(app, /const file = SOUND_IDS\.includes\(sound\) \? `\$\{sound\}\.wav`/);
});

test('Android reminder engine does not require the missing Web Notification API', async () => {
  const app = await read('releases/' + versions.latest + '/app.js');
  assert.match(app, /const nativeNotif = window\.Capacitor\?\.Plugins\?\.LocalNotifications/);
  assert.match(app, /if \(!nativeNotif && \(typeof Notification === 'undefined' \|\| Notification\.permission !== 'granted'\)\) return/);
});

test('desktop wrapper is offline-first and downloads installers through a scoped IPC bridge', async () => {
  const main = await read('native/desktop/main.cjs');
  const preload = await read('native/desktop/preload.cjs');
  const yml = await read('native/desktop/electron-builder.yml');
  assert.match(main, /win\.loadFile\(localIndex\)/);
  assert.doesNotMatch(main, /win\.loadURL\(remoteUrl\)/);
  assert.match(main, /isReleaseAssetUrl/);
  assert.match(main, /safeFilename/);
  assert.match(main, /orbit:download-installer/);
  assert.match(preload, /contextBridge\.exposeInMainWorld\('orbitDesktop'/);
  assert.match(preload, /contextIsolation|ipcRenderer/);
  assert.match(yml, /- preload\.cjs/);
  const app = await read('releases/' + versions.latest + '/app.js');
  assert.match(app, /window\.orbitDesktop\?\.downloadInstaller/);
});

test('a signing key can be created without Java, outside the repo, and never overwritten', async () => {
  const s = await read('scripts/make-signing-key.mjs');
  assert.match(s, /openssl/);
  assert.doesNotMatch(s, /execFileSync\('keytool'/);
  assert.match(s, /homedir\(\), 'orbit-keys'/);
  assert.match(s, /'rsa:4096'/);
  assert.match(s, /'-storetype'|pkcs12/);
  assert.match(s, /'-name', 'orbit'/);
  // refuses to clobber an existing key
  assert.match(s, /await access\(p12\)/);
  assert.match(s, /process\.exit\(1\)/);
  // validates the result and cleans up the plaintext key
  assert.match(s, /'-info'/);
  assert.match(s, /rm\(keyPem, \{ force: true \}\)/);
  assert.match(s, /chmod\(p12, 0o600\)/);
  assert.match(await read('package.json'), /"make-key"/);
  const doc = await read('NATIVE.md');
  assert.match(doc, /make-signing-key\.mjs/);
  assert.match(doc, /openjdk-17-jre-headless/);
});
