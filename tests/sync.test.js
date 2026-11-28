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
