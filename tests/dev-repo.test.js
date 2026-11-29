import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');
const versions = JSON.parse(await read('versions.json'));
const dir = `releases/${versions.latest}/`;
const {
  normalizeRepo, isValidToken, maskToken, getDevToken, setDevToken, clearDevToken,
  hasDevToken, usesPrivateDevRepo, apiUrl, authHeaders, hashForAsset,
} = await import(`../releases/${versions.latest}/dev-repo.js`);

// Minimal localStorage so the module can be exercised outside a browser.
const mem = new Map();
globalThis.localStorage = {
  getItem: k => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: k => mem.delete(k),
};

test('repo names are validated so nothing can be injected into the API path', () => {
  assert.equal(normalizeRepo('owner/Dev-s-Calendar'), 'owner/Dev-s-Calendar');
  assert.equal(normalizeRepo('  owner/Dev-s-Calendar  '), 'owner/Dev-s-Calendar');
  assert.equal(normalizeRepo('/owner/repo/'), 'owner/repo');
  for (const bad of ['', 'owner', 'owner/repo/extra', 'owner/../etc', 'a b/c', 'owner/repo?x=1', 'owner/repo#frag', 'https://github.com/a/b']) {
    assert.equal(normalizeRepo(bad), '', `${bad} must be rejected`);
  }
});

test('only real GitHub token shapes are accepted', () => {
  assert.ok(isValidToken('github_pat_' + 'a'.repeat(30)));
  assert.ok(isValidToken('ghp_' + 'b'.repeat(36)));
  assert.ok(isValidToken('c'.repeat(40)));
  for (const bad of ['', '   ', 'hello', 'ghp_short', 'ghp_' + 'x'.repeat(30) + ' tail', 'Bearer ghp_' + 'y'.repeat(30)]) {
    assert.ok(!isValidToken(bad), `${bad} must be rejected`);
  }
});

test('the token is never shown in full', () => {
  const secret = 'github_pat_' + 'S'.repeat(40);
  const masked = maskToken(secret);
  assert.ok(!masked.includes('S'.repeat(10)), 'masked output must not contain the bulk of the secret');
  assert.ok(masked.includes('…'));
  assert.equal(maskToken(''), '');
  assert.equal(maskToken('abc'), '••••');
});

test('token storage is local-only, validated, and clearable', () => {
  clearDevToken();
  assert.equal(hasDevToken(), false);
  const secret = 'github_pat_' + 'd'.repeat(30);
  assert.equal(setDevToken(secret), true);
  assert.equal(getDevToken(), secret);
  assert.equal(hasDevToken(), true);
  assert.throws(() => setDevToken('not a token'));
  clearDevToken();
  assert.equal(hasDevToken(), false);
  assert.equal(getDevToken(), '');
});

test('only a dev build with a configured devRepo uses the private feed', () => {
  assert.equal(usesPrivateDevRepo({ channel: 'dev', devRepo: 'o/Dev-s-Calendar' }), true);
  assert.equal(usesPrivateDevRepo({ channel: 'stable', devRepo: 'o/Dev-s-Calendar' }), false);
  assert.equal(usesPrivateDevRepo({ channel: 'dev' }), false);
  assert.equal(usesPrivateDevRepo({ channel: 'dev', devRepo: 'garbage' }), false);
  assert.equal(usesPrivateDevRepo(null), false);
});

test('API URLs are pinned to api.github.com and the configured repo', () => {
  assert.equal(apiUrl('o/Dev-s-Calendar', '/releases/tags/dev-channel'),
    'https://api.github.com/repos/o/Dev-s-Calendar/releases/tags/dev-channel');
  assert.throws(() => apiUrl('bad repo', '/x'));
  assert.throws(() => apiUrl('', '/x'));
});

test('auth headers require a token and ask for binary bytes explicitly', () => {
  const h = authHeaders('ghp_' + 'e'.repeat(30), 'application/octet-stream');
  assert.equal(h.Accept, 'application/octet-stream');
  assert.match(h.Authorization, /^Bearer ghp_/);
  assert.throws(() => authHeaders(''), /Λείπει το token/);
});

test('checksums are matched by exact asset name', () => {
  const hash = 'a'.repeat(64);
  const text = `${hash}  Orbit-Dev-1.2.6-android.apk\n${'b'.repeat(64)}  Orbit-Dev-1.2.6-linux-amd64.deb\n`;
  assert.equal(hashForAsset(text, 'Orbit-Dev-1.2.6-android.apk'), hash);
  assert.equal(hashForAsset(text, 'Orbit-Dev-1.2.6-linux-amd64.deb'), 'b'.repeat(64));
  assert.equal(hashForAsset(text, 'Orbit-Dev-1.2.6-win-x64.exe'), '');
  assert.equal(hashForAsset('', 'x'), '');
});

test('REGRESSION: the dev token never reaches backups or diagnostics', async () => {
  const backup = await read(dir + 'backup.js');
  const feedback = await read(dir + 'feedback.js');
  assert.doesNotMatch(backup, /token/i, 'backup must not touch the token');
  assert.doesNotMatch(feedback, /token/i, 'diagnostics must not touch the token');
  // The token lives in localStorage, never in the store that gets exported.
  const dev = await read(dir + 'dev-repo.js');
  assert.match(dev, /localStorage/);
  assert.doesNotMatch(dev, /store\.saveSettings|saveSettings\(/);
});

test('REGRESSION: the token is only sent to api.github.com, never to a redirect host', async () => {
  const main = await read('native/desktop/main.cjs');
  assert.match(main, /nextToken = isDevApiAssetUrl\(next\) \? token : ''/);
  assert.match(main, /if \(token && isDevApiAssetUrl\(url\)\)/);
  const plugin = await read('native/android/plugin/OrbitUpdaterPlugin.java');
  assert.match(plugin, /isDevApiAssetUrl\(current\)/);
  // The CDN hosts must never be treated as API hosts.
  assert.match(main, /function isAssetCdnUrl/);
});

test('a stable build can never reach the private dev feed', async () => {
  const main = await read('native/desktop/main.cjs');
  assert.match(main, /CHANNEL !== 'dev' \|\| !devRepo/);
  const plugin = await read('native/android/plugin/OrbitUpdaterPlugin.java');
  assert.match(plugin, /!"dev"\.equals\(configValue\("channel"\)\)/);
  const sync = await read('native/sync-web.mjs');
  assert.match(sync, /channel === 'dev' \? \(process\.env\.ORBIT_DEV_REPO/);
});

test('dev CI publishes only to a private repo and only for the owner', async () => {
  const yml = await read('.github/workflows/dev.yml');
  assert.match(yml, /secrets\.ORBIT_DEV_REPO_TOKEN/);
  // Ο έλεγχος private/access έγινε σε script, ώστε να φαίνεται το πραγματικό API error.
  assert.match(yml, /resolve-dev-repo\.mjs/);
  const resolver = await read('scripts/resolve-dev-repo.mjs');
  assert.match(resolver, /ΔΕΝ είναι private/);
  assert.match(resolver, /body\.private/);
  assert.doesNotMatch(yml, /softprops\/action-gh-release/, 'dev must not publish to the public repo');
  assert.ok((yml.match(/github\.actor == github\.repository_owner/g) || []).length >= 2);
  assert.match(yml, /permissions:\s*\n\s*contents: read/);
});

test('the app explains the read-only permission and keeps the token on device', async () => {
  const app = await read(dir + 'app.js');
  assert.match(app, /Contents: Read-only/);
  assert.match(app, /Μόνο στη συσκευή σου/);
  assert.match(app, /function openDevToken/);
  assert.match(app, /type="password" id="devTokenInput"/);
  // Token UI must not exist for stable users.
  assert.match(app, /usesPrivateDevRepo\(state\.config\) \?/);
});

test('dev publishing config is verified before any build runs', async () => {
  const { readFile } = await import('node:fs/promises');
  const y = await readFile('.github/workflows/dev.yml', 'utf8');
  const verify = y.slice(y.indexOf('\n  verify:'), y.indexOf('\n  desktop:'));
  assert.match(verify, /Check dev publishing config before building/);
  assert.match(verify, /ORBIT_DEV_REPO_TOKEN/);
  assert.match(verify, /ORBIT_DEV_REPO/);
  assert.match(verify, /run: node scripts\/resolve-dev-repo\.mjs/);
  const resolver = await readFile('scripts/resolve-dev-repo.mjs', 'utf8');
  assert.match(resolver, /ΔΕΝ είναι private/);
  assert.match(resolver, /READ-ONLY/);
  assert.match(resolver, /body\.message/);
  // the guard must live in verify, so builds never start without it
  assert.ok(y.indexOf('Check dev publishing config') < y.indexOf('\n  desktop:'));
});

test('the dev token diagnostic never prints or stores the token', async () => {
  const { readFile } = await import('node:fs/promises');
  const s = await readFile('private/scripts/check-dev-token.mjs', 'utf8').catch(() => null);
  if (s === null) return; // owner-only tool, not present in public CI
  assert.match(s, /_writeToOutput/);            // hidden input
  assert.match(s, /401/);
  assert.match(s, /404/);
  assert.match(s, /private/);
  assert.match(s, /READ-ONLY|Read and write/);
  assert.match(s, /api\.github\.com/);
  // must not log the token itself, nor write it anywhere
  // Το token επιτρέπεται ΜΟΝΟ στο Authorization header, ποτέ σε εκτύπωση.
  const prints = s.match(/console\.(log|error)\([^\n]*/g) || [];
  for (const line of prints) {
    assert.ok(!/\$\{token\}|\(\s*token\s*[,)]|\+\s*token\b/.test(line), 'leaks token: ' + line);
  }
  assert.match(s, /Authorization: `Bearer \$\{token\}`/);
  assert.doesNotMatch(s, /writeFile|appendFile|localStorage/);
  const pkg = JSON.parse(await readFile('package.json', 'utf8'));
  assert.equal(pkg.scripts['check-dev-token'], 'node private/scripts/check-dev-token.mjs');
});

test('the token diagnostic asks the user for the repo and never guesses a name', async () => {
  const { readFile } = await import('node:fs/promises');
  const s = await readFile('private/scripts/check-dev-token.mjs', 'utf8').catch(() => null);
  if (s === null) return; // owner-only tool, not present in public CI
  // repo comes only from argv / env / an explicit prompt
  assert.match(s, /process\.argv\[2\] \|\| process\.env\.ORBIT_DEV_REPO/);
  assert.match(s, /Ποιο ιδιωτικό repo να ελέγξω/);
  assert.match(s, /δεν είναι της μορφής owner\/repo/);
  // it never invents an owner or a repo name
  assert.doesNotMatch(s, /Dev-s-Calendar/);
  assert.doesNotMatch(s, /Agent-s-Calendar/);
  assert.doesNotMatch(s, /repo = `\$\{me\.body\.login\}/);
  // on 404 it shows what the token CAN see, and lets the user choose
  assert.match(s, /\/user\/repos\?per_page=100/);
  assert.match(s, /full_name/);
  assert.match(s, /Διάλεξε από τη λίστα/);
});

test('dev repo accepts a bare repo name and never hides the API error', async () => {
  const { readFile } = await import('node:fs/promises');
  const s = await readFile('scripts/resolve-dev-repo.mjs', 'utf8');
  assert.match(s, /if \(!raw\.includes\('\/'\)\)/);
  assert.match(s, /currentRepo\.split\('\/'\)\[0\]/);
  assert.match(s, /body\.message/);              // real API message, not a guess
  assert.match(s, /res\.status/);
  assert.match(s, /user\/repos\?per_page=100/);   // shows what the token can see
  assert.match(s, /private/);
  assert.match(s, /READ-ONLY/);
  const y = await readFile('.github/workflows/dev.yml', 'utf8');
  assert.match(y, /run: node scripts\/resolve-dev-repo\.mjs/);
  assert.match(y, /DEV_REPO=\$\(node scripts\/resolve-dev-repo\.mjs\)/);
  // the old stderr-swallowing check must be gone
  assert.doesNotMatch(y, /--jq \.private 2>\/dev\/null/);
});

test('an empty private repo is initialised so releases are allowed', async () => {
  const { readFile } = await import('node:fs/promises');
  const s = await readFile('scripts/ensure-dev-repo.mjs', 'utf8');
  assert.match(s, /commits\?per_page=1/);
  assert.match(s, /409/);                       // "Git Repository is empty"
  assert.match(s, /contents\/README\.md/);
  assert.match(s, /method: 'PUT'/);
  assert.match(s, /body\?\.message/);           // real API error, never hidden
  // verifies a commit really exists afterwards, and is a no-op when non-empty
  assert.match(s, /έχει ήδη commits/);
  assert.match(s, /after\.status === 200/);
  const y = await readFile('.github/workflows/dev.yml', 'utf8');
  assert.match(y, /node scripts\/ensure-dev-repo\.mjs "\$DEV_REPO"/);
  // create-or-update must not mask the create error with "|| upload"
  assert.match(y, /if gh release view "\$TAG" --repo "\$DEV_REPO"/);
  assert.doesNotMatch(y, /\|\| gh release upload/);
});
