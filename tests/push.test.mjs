import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dueReminders, localParts, payloadFor } from '../push/schedule.mjs';

const cfg = { tz: 'Asia/Jakarta', r: [{ k: 'lunch', t: '12:30', d: [0, 1, 2, 3, 4, 5, 6] }, { k: 'train', t: '17:00', d: [0, 3] }, { k: 'review', t: '19:00', d: [6] }] };

test('localParts uses the configured time zone', () => {
  const p = localParts(new Date('2026-12-18T05:45:00Z'), 'Asia/Jakarta'); // Fri 12:45 WIB
  assert.equal(p.dow, 4); assert.equal(p.minutes, 12 * 60 + 45);
});

test('a run anywhere in the half-hour slot sends that slot', () => {
  assert.deepEqual(dueReminders(cfg, new Date('2026-12-18T05:30:00Z')).map((r) => r.k), ['lunch']); // 12:30 on time
  assert.deepEqual(dueReminders(cfg, new Date('2026-12-18T05:52:00Z')).map((r) => r.k), ['lunch']); // 22 min late
  assert.deepEqual(dueReminders(cfg, new Date('2026-12-18T06:01:00Z')).map((r) => r.k), []); // next slot
});

test('weekday filter and off switch', () => {
  assert.deepEqual(dueReminders(cfg, new Date('2026-12-14T10:05:00Z')).map((r) => r.k), ['train']); // Mon 17:05
  assert.deepEqual(dueReminders(cfg, new Date('2026-12-15T10:05:00Z')).map((r) => r.k), []); // Tue
  assert.deepEqual(dueReminders(cfg, new Date('2026-12-20T12:10:00Z')).map((r) => r.k), ['review']); // Sun 19:10
  const off = { ...cfg, r: [{ ...cfg.r[0], on: false }] };
  assert.deepEqual(dueReminders(off, new Date('2026-12-18T05:30:00Z')), []);
});

test('payload links into the app', () => {
  assert.equal(payloadFor({ k: 'lunch' }, 'https://x.github.io/dream/').url, 'https://x.github.io/dream/?s=log');
  assert.equal(payloadFor({ k: 'review' }, 'https://x.github.io/dream/').url, 'https://x.github.io/dream/#/review');
});

test('review reminder waits for its first Monday', () => {
  const c = { tz: 'Asia/Jakarta', r: [{ k: 'review', t: '08:00', d: [0], from: '2026-12-28' }] };
  assert.deepEqual(dueReminders(c, new Date('2026-12-21T01:10:00Z')), []); // Mon 21 Dec 08:10 WIB: too early
  assert.deepEqual(dueReminders(c, new Date('2026-12-28T01:10:00Z')).map((r) => r.k), ['review']); // Mon 28 Dec
});
