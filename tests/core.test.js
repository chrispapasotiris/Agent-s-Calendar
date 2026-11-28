import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseLocal, toDateTime, toDateKey, addDays, startOfWeek, monthGrid, expandEvent,
  normalizeEvent, exportICS, importICS, validateBackup, compareVersions, addMonthsClamped,
} from '../releases/1.0.0/core.js';

test('local date parsing rejects overflow', () => {
  assert.equal(toDateKey(parseLocal('2026-02-28')), '2026-02-28');
  assert.ok(Number.isNaN(parseLocal('2026-02-31').getTime()));
  assert.equal(toDateTime(parseLocal('2026-11-28T09:05')), '2026-11-28T09:05');
});
test('week start and month grid', () => {
  const d = parseLocal('2026-11-28');
  assert.equal(toDateKey(startOfWeek(d, true)), '2026-11-23');
  assert.equal(toDateKey(startOfWeek(d, false)), '2026-11-22');
  const grid = monthGrid(parseLocal('2026-11-01'), true);
  assert.equal(grid.length, 42); assert.equal(toDateKey(grid[0]), '2026-10-26');
});
test('daily recurrence and exceptions', () => {
  const e = normalizeEvent({ title: 'Daily', start: '2026-11-01T09:00', end: '2026-11-01T10:00', recurrence: { freq: 'daily', until: '2026-11-05' }, exceptions: ['2026-11-03T09:00'] });
  const occ = expandEvent(e, parseLocal('2026-11-01'), parseLocal('2026-11-10'));
  assert.deepEqual(occ.map(o => o.occurrenceStart), ['2026-11-01T09:00','2026-11-02T09:00','2026-11-04T09:00','2026-11-05T09:00']);
});
test('monthly recurrence skips impossible dates', () => {
  const e = normalizeEvent({ title: 'Pay', start: '2026-01-31T00:00', end: '2026-01-31T23:59', allDay: true, recurrence: { freq: 'monthly', until: '2026-05-31' } });
  const occ = expandEvent(e, parseLocal('2026-01-01'), parseLocal('2026-06-01'));
  assert.deepEqual(occ.map(o => toDateKey(o.startDate)), ['2026-01-31','2026-03-31','2026-05-31']);
});
test('yearly leap-day recurrence', () => {
  const e = normalizeEvent({ title: 'Leap', start: '2024-02-29T12:00', end: '2024-02-29T13:00', recurrence: { freq: 'yearly', until: '2032-12-31' } });
  const occ = expandEvent(e, parseLocal('2024-01-01'), parseLocal('2033-01-01'));
  assert.deepEqual(occ.map(o => toDateKey(o.startDate)), ['2024-02-29','2028-02-29','2032-02-29']);
});
test('normalize validates end before start', () => {
  assert.throws(() => normalizeEvent({ title: 'x', start: '2026-11-28T10:00', end: '2026-11-28T09:00' }), /λήξη/);
});
test('ICS roundtrip preserves core fields and alarm', () => {
  const e = normalizeEvent({ title: 'Δοκιμή; με, κόμμα', start: '2026-11-28T10:00', end: '2026-11-28T11:00', location: 'Αθήνα', notes: 'γραμμή1\nγραμμή2', reminder: 15, recurrence: { freq: 'weekly', until: '2026-12-31' } });
  const ics = exportICS([e]);
  assert.match(ics, /BEGIN:VALARM/); assert.match(ics, /TRIGGER:-PT15M/); assert.match(ics, /RRULE:FREQ=WEEKLY;UNTIL=20261231T235959/);
  const back = importICS(ics);
  assert.equal(back.length, 1); assert.equal(back[0].title, e.title); assert.equal(back[0].start, e.start); assert.equal(back[0].reminder, 15); assert.equal(back[0].recurrence.freq, 'weekly'); assert.equal(back[0].notes, e.notes);
});
test('ICS all-day end is exclusive next day', () => {
  const e = normalizeEvent({ title: 'Holiday', start: '2026-12-25T00:00', end: '2026-12-25T23:59', allDay: true });
  const ics = exportICS([e]); assert.match(ics, /DTSTART;VALUE=DATE:20261225/); assert.match(ics, /DTEND;VALUE=DATE:20261226/);
  const back = importICS(ics); assert.equal(back[0].allDay, true); assert.equal(toDateKey(parseLocal(back[0].end)), '2026-12-25');
});
test('backup validation and version compare', () => {
  const data = validateBackup({ schemaVersion: 1, events: [{ title: 'x', start: '2026-11-28T10:00', end: '2026-11-28T11:00' }] });
  assert.equal(data.events.length, 1);
  assert.throws(() => validateBackup({ schemaVersion: 99, events: [] }), /νεότερη/);
  assert.equal(compareVersions('1.2.0', '1.10.0'), -1); assert.equal(compareVersions('2.0.0', '1.9.9'), 1);
});
test('addMonthsClamped returns null for impossible day', () => {
  assert.equal(addMonthsClamped(parseLocal('2026-01-31T09:00'), 1), null);
  assert.equal(toDateKey(addMonthsClamped(parseLocal('2026-01-31T09:00'), 2)), '2026-03-31');
});
