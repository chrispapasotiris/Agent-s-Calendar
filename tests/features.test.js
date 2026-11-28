import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  monthGrid, expandEvents, normalizeEvent, normalizeSettings, normalizeProgram,
  buildWeeklyEvents, isHexColor, setLocale, formatMonth, PALETTE, validateBackup,
} from '../releases/1.0.6/core.js';
import { planMerge } from '../releases/1.0.6/sync.js';

const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');

test('REGRESSION: a 4-week February must not read past the sliced month grid', () => {
  // Feb 2027 starts on Monday -> exactly 4 weeks -> the old code used days[41].
  const anchor = new Date(2027, 1, 1);
  const weeks = Math.ceil(((anchor.getDay() + 6) % 7 + 28) / 7);
  assert.equal(weeks, 4);
  const days = monthGrid(anchor, true).slice(0, weeks * 7);
  assert.equal(days.length, 28);
  const ev = normalizeEvent({ title: 'Test', start: '2027-02-10T09:00', end: '2027-02-10T10:00' });
  const occ = expandEvents([ev], days[0], days[days.length - 1]);
  assert.equal(occ.length, 1);
});

test('the month view no longer indexes days[41] after slicing', async () => {
  const app = await read('releases/1.0.6/app.js');
  const monthFn = app.split('function renderMonth')[1].split('function renderTimeGrid')[0];
  assert.doesNotMatch(monthFn, /days\[41\]/);
  assert.match(monthFn, /days\[days\.length - 1\]/);
});

test('updatedAt survives normalization so cross-device merge means newer wins', () => {
  const old = normalizeEvent({ title: 'A', start: '2026-11-01T09:00', end: '2026-11-01T10:00', updatedAt: '2020-01-01T00:00:00.000Z' });
  assert.equal(old.updatedAt, '2020-01-01T00:00:00.000Z');
  const newer = { ...old, updatedAt: '2030-01-01T00:00:00.000Z' };
  assert.equal(planMerge([newer], [old]).updated, 0);
  assert.equal(planMerge([old], [newer]).updated, 1);
});

test('invalid timestamps fall back to now instead of poisoning merges', () => {
  const e = normalizeEvent({ title: 'A', start: '2026-11-01T09:00', end: '2026-11-01T10:00', updatedAt: 'not-a-date' });
  assert.ok(!isNaN(new Date(e.updatedAt).getTime()));
});

test('event highlight colour accepts only 6-digit hex', () => {
  assert.ok(isHexColor('#a1b2c3'));
  assert.ok(!isHexColor('red'));
  assert.ok(!isHexColor('#fff'));
  assert.ok(!isHexColor('javascript:alert(1)'));
  const e = normalizeEvent({ title: 'A', start: '2026-11-01T09:00', end: '2026-11-01T10:00', color: 'url(x)' });
  assert.equal(e.color, '');
  const ok = normalizeEvent({ title: 'A', start: '2026-11-01T09:00', end: '2026-11-01T10:00', color: '#2F80ED' });
  assert.equal(ok.color, '#2f80ed');
  assert.ok(PALETTE.every(isHexColor));
});

test('weekly programme drops malformed blocks instead of throwing', () => {
  const bad = [
    { title: '', day: 1, start: '09:00', end: '10:00' },
    { title: 'x', day: 9, start: '09:00', end: '10:00' },
    { title: 'x', day: 1, start: '25:00', end: '10:00' },
    { title: 'x', day: 1, start: '10:00', end: '09:00' },
    null, 42,
  ];
  assert.deepEqual(normalizeProgram(bad), []);
  assert.deepEqual(normalizeProgram('nope'), []);
});

test('weekly programme builds weekly events on the right weekday and horizon', () => {
  const prog = [{ title: 'Maths', day: 1, start: '09:00', end: '10:30', category: 'work', color: '#2f80ed' }];
  const from = new Date(2026, 10, 28); // Saturday
  const [ev] = buildWeeklyEvents(prog, from, 4);
  assert.equal(ev.start, '2026-11-30T09:00'); // next Monday
  assert.equal(ev.end, '2026-11-30T10:30');
  assert.equal(ev.recurrence.freq, 'weekly');
  assert.equal(ev.recurrence.until, '2026-12-21'); // 4 occurrences
  assert.equal(ev.color, '#2f80ed');
  assert.equal(new Date(ev.start).getDay(), 1);
});

test('weekly programme clamps the number of weeks', () => {
  const prog = [{ title: 'X', day: 3, start: '08:00', end: '09:00' }];
  const a = buildWeeklyEvents(prog, new Date(2026, 10, 28), 0);
  const b = buildWeeklyEvents(prog, new Date(2026, 10, 28), 9999);
  const span = r => (new Date(r[0].recurrence.until) - new Date(r[0].start.slice(0, 10))) / 86400000;
  assert.equal(span(a), 0);      // 1 week
  assert.equal(span(b), 7 * 103); // 104 weeks
});

test('settings validate language and programme', () => {
  assert.equal(normalizeSettings({ language: 'en' }).language, 'en');
  assert.equal(normalizeSettings({ language: 'de' }).language, 'el');
  assert.deepEqual(normalizeSettings({ weeklyProgram: 'x' }).weeklyProgram, []);
  assert.equal(normalizeSettings({}).language, 'el');
});

test('locale switches month names between Greek and English', () => {
  const d = new Date(2026, 10, 1);
  setLocale('el'); assert.match(formatMonth(d), /Νοέμβριος/);
  setLocale('en'); assert.match(formatMonth(d), /November/);
  setLocale('el');
});

test('oversized backups are rejected', () => {
  const events = Array.from({ length: 20001 }, (_, i) => ({ title: 'x' + i, start: '2026-11-01T09:00', end: '2026-11-01T10:00' }));
  assert.throws(() => validateBackup({ schemaVersion: 1, events }), /υπερβολικά|πολλά/);
});

test('language selector and weekly programme are reachable from the UI', async () => {
  const app = await read('releases/1.0.6/app.js');
  assert.match(app, /id="setLang"/);
  assert.match(app, /id="weeklyBtn"/);
  assert.match(app, /function openWeeklyProgram/);
  assert.match(app, /function openBlockEditor/);
  assert.match(app, /id="searchBtn"/);
});

test('overlapping events get side-by-side columns', async () => {
  const app = await read('releases/1.0.6/app.js');
  assert.match(app, /function layoutOverlaps/);
  assert.match(app, /layoutOverlaps\(dayOcc\)/);
});
