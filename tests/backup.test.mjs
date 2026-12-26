import test from 'node:test';
import assert from 'node:assert/strict';
import { backupParts, cleanPhoto, keepDates, sizeText } from '../js/backupcore.js';

const ok = { id: 'abc123', kind: 'meal', date: '2026-03-01', meal: 'lunch', w: 10, h: 10, created: '2026-03-01T10:00:00Z', jpeg: '/9j/AAAA' };
test('backup file holds the data and every photo, and is valid JSON', async () => {
  for (const photos of [[], [ok], [ok, { ...ok, id: 'def456', kind: 'progress', pose: 'front' }]]) {
    const obj = JSON.parse(await new Blob(backupParts({ data: { a: '"]}' }, themeImages: {}, photos, exportedAt: 'x' })).text());
    assert.equal(obj.app, 'dream-fitness');
    assert.equal(obj.data.a, '"]}');
    assert.deepEqual(obj.photos, photos);
  }
});
test('photo records from a file are checked', () => {
  assert.deepEqual(cleanPhoto(ok), ok);
  assert.equal(cleanPhoto({ ...ok, extra: 1 }).extra, undefined);
  for (const bad of [null, {}, { ...ok, id: '"><img>' }, { ...ok, date: 'x' }, { ...ok, jpeg: 'PHN2Zz4=' }, { ...ok, jpeg: '/9j/"onerror' }, { ...ok, meal: 'x' }, { ...ok, kind: 'progress' }]) assert.equal(cleanPhoto(bad), null);
});
test('daily copies: the newest seven stay', () => {
  const d = Array.from({ length: 10 }, (_, i) => `2026-03-${String(i + 1).padStart(2, '0')}`);
  assert.deepEqual(keepDates([...d].reverse()), d.slice(3));
  assert.equal(sizeText(2.5e6), '2.5 MB');
});
