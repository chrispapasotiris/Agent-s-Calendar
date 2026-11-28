import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');
const versions = JSON.parse(await read('versions.json'));
const dir = `releases/${versions.latest}/`;

test('category tint follows the theme instead of a hardcoded light pastel', async () => {
  const css = await read(dir + 'styles.css');
  const app = await read(dir + 'app.js');
  assert.match(css, /--cat-tint:\s*14%/);
  assert.match(css, /--cat-tint:\s*30%/);
  assert.match(css, /--cat-soft:\s*color-mix\(in srgb, var\(--cat/);
  assert.doesNotMatch(app, /--cat-soft:\$\{/);
});

test('dark mode fixes native form controls and placeholders', async () => {
  const css = await read(dir + 'styles.css');
  assert.match(css, /\[data-theme="dark"\] input, \[data-theme="dark"\] select, \[data-theme="dark"\] textarea \{ color-scheme: dark; \}/);
  assert.match(css, /\[data-theme="dark"\] select option/);
  assert.match(css, /input::placeholder, textarea::placeholder/);
});

test('sync can transfer through a file when no camera is available', async () => {
  const app = await read(dir + 'app.js');
  assert.match(app, /id="syncSaveFile"/);
  assert.match(app, /id="syncLoadFile"/);
  assert.match(app, /\.orbitsync/);
  assert.match(app, /function ingest\(text\)/);
});

test('clipboard copy has a fallback for desktop wrappers', async () => {
  const app = await read(dir + 'app.js');
  assert.match(app, /async function copyText\(text\)/);
  assert.match(app, /document\.execCommand\('copy'\)/);
  assert.match(app, /await copyText\(pkg\.chunks\.join/);
});

test('file sync still requires the human code and rejects foreign links', async () => {
  const app = await read(dir + 'app.js');
  assert.match(app, /openSyncPackage\(payload, \$\('#syncCodeInput'\)\.value\)/);
  assert.match(app, /Αγνοήθηκε εξωτερικό link QR/);
});
