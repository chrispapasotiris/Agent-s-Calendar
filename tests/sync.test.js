import test from 'node:test';
import assert from 'node:assert/strict';
import { createSyncPackage, openSyncPackage, chunkPayload, parseSyncChunk, ChunkCollector, planMerge, normalizeSyncCode } from '../releases/1.0.3/sync.js';
import { normalizeEvent } from '../releases/1.0.3/core.js';

const ev = () => normalizeEvent({ title: 'Sync', start: '2026-11-28T10:00', end: '2026-11-28T11:00', category: 'work' });

test('sync package encrypts/decrypts with code and expires', async () => {
  const pkg = await createSyncPackage([ev()], { ttlMs: 60000 });
  assert.match(pkg.payload, /^ORBIT1\./);
  assert.ok(!pkg.payload.includes('Sync'));
  const opened = await openSyncPackage(pkg.payload, pkg.code);
  assert.equal(opened.count, 1); assert.equal(opened.events[0].title, 'Sync');
  await assert.rejects(() => openSyncPackage(pkg.payload, 'WRONG-CODE'), /Λάθος κωδικός/);
  const expired = await createSyncPackage([ev()], { ttlMs: -1 });
  await assert.rejects(() => openSyncPackage(expired.payload, expired.code), /λήξει/);
});
test('chunk collector reassembles out-of-order chunks', () => {
  const chunks = chunkPayload('ORBIT1.' + 'x'.repeat(2500), 900);
  assert.ok(chunks.length >= 3);
  const c = new ChunkCollector();
  let done = null;
  for (const i of [2,0,1,3].filter(i=>i<chunks.length)) { const r = c.add(chunks[i]); if (r?.complete) done = r; }
  if (!done) for (let i=0;i<chunks.length;i++){const r=c.add(chunks[i]); if(r?.complete) done=r;}
  assert.ok(done); assert.equal(done.payload, 'ORBIT1.' + 'x'.repeat(2500));
  assert.equal(parseSyncChunk('https://evil.example'), null);
});
test('merge plan newer wins', () => {
  const old = { ...ev(), id: 'a', updatedAt: '2026-01-01T00:00:00.000Z' };
  const newer = { ...old, title: 'New', updatedAt: '2026-02-01T00:00:00.000Z' };
  const plan = planMerge([old], [newer, normalizeEvent({ title:'B', start:'2026-11-29T10:00', end:'2026-11-29T11:00' })]);
  assert.equal(plan.updated, 1); assert.equal(plan.added, 1); assert.equal(plan.toSave.length, 2);
});
test('code normalization', () => {
  assert.equal(normalizeSyncCode('abcd-2345'), 'ABCD2345');
});

// --- 1.0.9 sync UX / safety regressions (source-level) ---
import { readFile } from 'node:fs/promises';
const app109 = await readFile(new URL('../releases/1.0.9/app.js', import.meta.url), 'utf8');
const recv = app109.split('async function openSyncReceive()')[1].split('// ---------- Search')[0];
const send = app109.split('async function openSyncSend()')[1].split('async function openSyncReceive()')[0];

test('REGRESSION: receive dialog binds ALL close/cancel buttons (Άκυρο was dead)', () => {
  assert.match(recv, /\$\$\('\[data-close\]', dialogEl\)\.forEach\(b => b\.onclick = closeDialog\)/);
  assert.match(recv, /data-close>Άκυρο</);
});

test('receive dialog states the receiving role and local event count', () => {
  assert.match(recv, /Αυτή η συσκευή λαμβάνει/);
  assert.match(recv, /sync-role receive/);
  assert.match(recv, /localCount/);
});

test('send dialog states the sending role and warns when local is empty', () => {
  assert.match(send, /Αυτή η συσκευή στέλνει/);
  assert.match(send, /sync-role send/);
  assert.match(send, /localCount===0/);
});

test('empty incoming package cannot silently wipe local data via replace', () => {
  assert.match(recv, /emptyIncoming && state\.store\.events\.length>0/);
  assert.match(recv, /function confirmReplace/);
  assert.match(recv, /syncReplaceYes/);
  assert.match(recv, /syncReplaceBack/);
});

test('merge offers a two-way send-back step', () => {
  assert.match(recv, /syncBack/);
  assert.match(recv, /openSyncSend\(\)/);
  assert.match(recv, /Στείλε πίσω/);
});

test('merge logic still adds new events and never deletes on merge', () => {
  const a = normalizeEvent({ title: 'A', start: '2026-11-28T10:00', end: '2026-11-28T11:00' });
  const b = normalizeEvent({ title: 'B', start: '2026-11-29T10:00', end: '2026-11-29T11:00' });
  const plan = planMerge([a], [b]);
  assert.equal(plan.added, 1);
  assert.equal(plan.toSave.length, 1);
  const empty = planMerge([a], []);
  assert.equal(empty.added, 0);
  assert.equal(empty.toSave.length, 0); // merge with empty incoming keeps local intact
});

// --- 1.2.7: όρια εισαγωγής στο sync (decompression bomb + πλήθος γεγονότων) ---
const v127 = await readFile(new URL('../versions.json', import.meta.url), 'utf8');
const latest127 = JSON.parse(v127).latest;
const syncNew = await import(`../releases/${latest127}/sync.js`);

test('sync refuses a gzip bomb instead of exhausting memory', async () => {
  const { openSyncPackage, b64uEncode, codeCheck, MAX_SYNC_PLAIN_BYTES } = syncNew;
  assert.ok(MAX_SYNC_PLAIN_BYTES > 0 && MAX_SYNC_PLAIN_BYTES <= 64 * 1024 * 1024);
  const enc = new TextEncoder(), s = crypto.subtle;
  const rand = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return a; };
  // ~200 MB of zeros compresses to ~200 KB — far above the cap.
  const huge = new Uint8Array(200 * 1024 * 1024);
  const packed = new Uint8Array(await new Response(
    new Blob([huge]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  assert.ok(packed.length < 1024 * 1024, 'the bomb must be small compressed');
  const code = 'ABCD-EFGH', salt = rand(16), iv = rand(12);
  const base = await s.importKey('raw', enc.encode('ABCDEFGH'), 'PBKDF2', false, ['deriveKey']);
  const key = await s.deriveKey({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const ct = new Uint8Array(await s.encrypt({ name: 'AES-GCM', iv }, key, packed));
  const now = Date.now();
  const env = { v: 1, alg: 'A256GCM', enc: 'gzip', iat: now, exp: now + 600000,
    salt: b64uEncode(salt), iv: b64uEncode(iv), ct: b64uEncode(ct), count: 1,
    check: await codeCheck(code, salt) };
  const payload = 'ORBIT1.' + b64uEncode(enc.encode(JSON.stringify(env)));
  await assert.rejects(() => openSyncPackage(payload, code), /υπερβολικά μεγάλο/);
});

test('sync caps the event count just like backup does', async () => {
  const { createSyncPackage, openSyncPackage, MAX_SYNC_EVENTS } = syncNew;
  assert.equal(MAX_SYNC_EVENTS, 20000);
  const many = Array.from({ length: MAX_SYNC_EVENTS + 1 }, (_, i) => ({
    title: 'e' + i, start: '2026-01-01T10:00', end: '2026-01-01T11:00' }));
  const pkg = await createSyncPackage(many);
  await assert.rejects(() => openSyncPackage(pkg.payload, pkg.code), /υπερβολικά πολλά γεγονότα/);
});

test('sync rejects an oversized payload before decrypting it', async () => {
  const { openSyncPackage, MAX_SYNC_PAYLOAD_CHARS } = syncNew;
  assert.ok(MAX_SYNC_PAYLOAD_CHARS > 0);
  const payload = 'ORBIT1.' + 'A'.repeat(MAX_SYNC_PAYLOAD_CHARS + 1);
  await assert.rejects(() => openSyncPackage(payload, 'ABCD-EFGH'), /υπερβολικά μεγάλο/);
});

test('normal sync still round-trips after the 1.2.7 limits', async () => {
  const { createSyncPackage, openSyncPackage } = syncNew;
  const pkg = await createSyncPackage([ev()], { ttlMs: 60000 });
  const opened = await openSyncPackage(pkg.payload, pkg.code);
  assert.equal(opened.events.length, 1);
  assert.equal(opened.events[0].title, 'Sync');
});
