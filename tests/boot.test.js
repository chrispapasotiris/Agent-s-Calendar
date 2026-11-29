import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import vm from 'node:vm';

const root = process.cwd();
const bootSrc = await readFile(join(root, 'boot.js'), 'utf8');
const versions = JSON.parse(await readFile(join(root, 'versions.json'), 'utf8'));
const DEFAULT = versions.latest;

/** Run boot.js in a fake DOM and report which release it decided to load. */
function boot({ protocol = 'file:', capacitor = false, stored = null }) {
  const store = new Map();
  if (stored) store.set('orbit.release.v1', JSON.stringify(stored));
  const loaded = [];
  const el = () => ({ set innerHTML(v) {}, set rel(v) {}, set href(v) { loaded.push(v); }, set type(v) {}, set src(v) { loaded.push(v); }, set onerror(v) {}, remove() {} });
  const sandbox = {
    window: { addEventListener() {}, Capacitor: capacitor ? { getPlatform: () => 'android' } : undefined },
    location: { protocol, reload() {} },
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, v),
      removeItem: k => store.delete(k),
    },
    document: { getElementById: () => el(), createElement: () => el(), head: { appendChild() {} }, body: { appendChild() {} } },
    navigator: {},
    setTimeout: () => 0, clearTimeout: () => {},
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(bootSrc, sandbox);
  const state = JSON.parse(store.get('orbit.release.v1'));
  return { rel: sandbox.window.OrbitRelease, state, loaded };
}

test('REGRESSION: a new native bundle boots its own release, not the stored old one', () => {
  // This is the bug the user hit: installed 1.2.1 but the app kept running 1.0.8.
  const { rel, state } = boot({ stored: { active: '1.0.8', previous: '1.0.7', history: ['1.0.7'] } });
  assert.equal(rel.version, DEFAULT);
  assert.equal(state.active, DEFAULT);
});

test('the replaced native version becomes the rollback target', () => {
  const { rel, state } = boot({ stored: { active: '1.0.8', history: [] } });
  assert.equal(rel.previous, '1.0.8');
  assert.equal(state.previous, '1.0.8');
  assert.ok(state.history.includes('1.0.8'));
});

test('it loads the CSS and JS of the new release, not the old one', () => {
  const { loaded } = boot({ stored: { active: '1.0.8' } });
  assert.ok(loaded.some(u => u.includes(`/releases/${DEFAULT}/app.js`)), loaded.join(','));
  assert.ok(!loaded.some(u => u.includes('/releases/1.0.8/')), loaded.join(','));
});

test('Capacitor (Android) counts as native even over https', () => {
  const { rel } = boot({ protocol: 'https:', capacitor: true, stored: { active: '1.0.8' } });
  assert.equal(rel.version, DEFAULT);
});

test('CONSENT: the web/PWA never silently switches releases', () => {
  // On the web, changing the active release must stay behind the update dialog.
  const { rel, state } = boot({ protocol: 'https:', capacitor: false, stored: { active: '1.0.8' } });
  assert.equal(rel.version, '1.0.8');
  assert.equal(state.active, '1.0.8');
});

test('a fresh install boots the bundled default', () => {
  const { rel } = boot({ stored: null });
  assert.equal(rel.version, DEFAULT);
});

test('reopening the same native bundle does not churn state', () => {
  const first = boot({ stored: { active: '1.0.8' } });
  const second = boot({ stored: first.state });
  assert.equal(second.rel.version, DEFAULT);
  assert.equal(second.state.previous, '1.0.8', 'previous must not be overwritten on the second boot');
});

test('an explicit rollback survives a restart of the same bundle', () => {
  const first = boot({ stored: { active: '1.0.8' } });
  // User rolls back to 1.0.8 via the UI, then restarts the app.
  const rolledBack = { ...first.state, active: '1.0.8', previous: DEFAULT };
  const second = boot({ stored: rolledBack });
  assert.equal(second.rel.version, '1.0.8', 'rollback must not be undone on next launch');
});

test('activate() preserves the bundled marker so restarts stay stable', () => {
  const { rel } = boot({ stored: { active: '1.0.8' } });
  rel.activate('1.1.0');
  assert.equal(rel.getState().bundledDefault, DEFAULT);
  assert.equal(rel.getState().active, '1.1.0');
});

test('corrupt stored state falls back to the bundled default', () => {
  const { rel } = boot({ stored: { active: 'χαλασμένο', history: 'όχι πίνακας' } });
  assert.equal(rel.version, DEFAULT);
});

test('history stays bounded', () => {
  const { state } = boot({ stored: { active: '1.0.0', history: ['1.0.1','1.0.2','1.0.3','1.0.4','1.0.5','1.0.6','1.0.7','1.0.8','1.0.9'] } });
  assert.ok(state.history.length <= 8);
});
