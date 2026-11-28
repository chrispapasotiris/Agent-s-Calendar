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
  assert.doesNotMatch(yml, /android-actions\/setup-android/);
  assert.doesNotMatch(yml, /sdkmanager[^\n]*\stools(?:\s|$)/);
  assert.match(yml, /sdkmanager/);
  assert.match(yml, /--licenses/);
  assert.match(yml, /platforms;android-34/);
  assert.match(yml, /build-tools;34\.0\.0/);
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
