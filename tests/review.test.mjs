import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekStats, defaultWeek, mondayOf, aiPrompt, trackStartOf, firstReviewDay } from '../js/reviewcore.js';
import { Pdf, wrap, pdfSafe } from '../js/pdf.js';
import { expiredMealIds, fitSize } from '../js/photos.js';

const tg = () => ({ kcal: 2300, protein: 120 });
const e = (meal, kcal, p) => ({ id: Math.random().toString(36), meal, name: 'x', qty: 1, unit: 'plate', grams: 300, kcal, p, c: 10, f: 5 });

test('mondayOf and defaultWeek', () => {
  assert.equal(mondayOf('2026-12-18'), '2026-12-14'); // Friday
  assert.equal(mondayOf('2026-12-14'), '2026-12-14');
  assert.equal(defaultWeek('2026-12-18'), '2026-12-07'); // always the previous full Mon-Sun
  assert.equal(defaultWeek('2026-12-20'), '2026-12-07');
  assert.equal(defaultWeek('2026-12-21'), '2026-12-14'); // Monday morning: last week's report
});

test('tracking start: partial first week is ignored', () => {
  const st = { profile: { startDate: '2026-12-18' } }; // started on a Friday
  assert.equal(trackStartOf(st), '2026-12-21');
  assert.equal(firstReviewDay('2026-12-21'), '2026-12-28');
  assert.equal(defaultWeek('2026-12-21', '2026-12-21'), null);
  assert.equal(defaultWeek('2026-12-27', '2026-12-21'), null);
  assert.equal(defaultWeek('2026-12-28', '2026-12-21'), '2026-12-21');
  assert.equal(trackStartOf({ trackStart: '2026-12-23', profile: { startDate: '2026-12-18' } }), '2026-12-28'); // snaps to a Monday
  assert.equal(trackStartOf({ profile: { startDate: '2026-12-21' } }), '2026-12-21');
});

test('weekStats averages only days with 2+ meals and counts protein days', () => {
  const st = {
    foodLog: {
      '2026-12-07': [e('breakfast', 800, 50), e('lunch', 1500, 80)],
      '2026-12-08': [e('breakfast', 900, 30), e('dinner', 1300, 40)],
      '2026-12-09': [e('snack', 300, 5)], // 1 meal: ignored in averages
    },
    weights: [{ date: '2026-12-01', v: 110 }, { date: '2026-12-07', v: 109.8 }, { date: '2026-12-09', v: 109.5 }, { date: '2026-12-12', v: 109.2 }],
    sessions: [
      { date: '2026-12-01', items: [{ ex: 'leg_press', sets: [{ w: 50, reps: 10, done: true }] }] },
      { date: '2026-12-08', items: [{ ex: 'leg_press', sets: [{ w: 55, reps: 10, done: true }] }, { ex: 'elliptical', cardio: true, done: true, min: 20 }] },
      { date: '2026-12-10', items: [{ ex: 'leg_press', sets: [{ w: 55, reps: 8, done: false }] }] }, // nothing done
    ],
  };
  const w = weekStats(st, '2026-12-07', { today: '2026-12-18', targetFor: tg, workoutGoal: 3 });
  assert.equal(w.logged, 2);
  assert.equal(w.avgKcal, 2250);
  assert.equal(w.proteinDays, 1);
  assert.equal(w.workouts, 1);
  assert.equal(w.cardioMin, 20);
  assert.deepEqual(w.prs, ['leg_press']);
  assert.equal(w.weighIns, 3);
  assert.ok(w.change < 0);
  assert.ok(w.complete);
  assert.ok(w.suggestions.some((s) => /Only 2 days/.test(s.text)));
  assert.ok(w.suggestions.some((s) => /1 of 3 planned workouts/.test(s.text)));
});

test('weekStats flags losing faster than 1%/week', () => {
  const st = { foodLog: {}, sessions: [], weights: [{ date: '2026-11-20', v: 110 }, { date: '2026-11-30', v: 110 }, { date: '2026-12-07', v: 104 }, { date: '2026-12-09', v: 104 }, { date: '2026-12-11', v: 104 }, { date: '2026-12-13', v: 104 }] };
  const w = weekStats(st, '2026-12-07', { today: '2026-12-18', targetFor: tg });
  assert.ok(w.change < -1.1, String(w.change));
  assert.ok(w.suggestions.some((s) => s.tone === 'warn' && /faster than the 1%/.test(s.text)));
});

test('prompt mentions photos and targets', () => {
  assert.match(aiPrompt(), /photos/);
  assert.match(aiPrompt(), /targets/);
});

test('pdfSafe and wrap', () => {
  assert.equal(pdfSafe('Café – 2×3 · ≈5 🍜'), 'Cafe - 2x3 - ~5 ');
  const lines = wrap('word '.repeat(80), 10, 200);
  assert.ok(lines.length > 3);
  assert.ok(lines.every((l) => l.length < 60));
});

test('Pdf.build writes a valid xref', () => {
  const pdf = new Pdf();
  const p = pdf.addPage();
  pdf.text(p, 40, 40, 'Hello (world)', { size: 12, bold: true });
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const id = pdf.addImage({ bytes: jpeg, w: 1, h: 1 });
  pdf.image(p, id, 40, 80, 100, 100);
  pdf.addPage();
  const out = pdf.build();
  const s = Buffer.from(out).toString('latin1');
  assert.ok(s.startsWith('%PDF-1.4'));
  assert.ok(s.trimEnd().endsWith('%%EOF'));
  const startxref = +s.match(/startxref\n(\d+)/)[1];
  assert.equal(s.slice(startxref, startxref + 4), 'xref');
  const offs = [...s.slice(startxref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => +m[1]);
  offs.forEach((o, i) => assert.equal(s.slice(o, o + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`));
  assert.match(s, /\/Count 2/);
  assert.match(s, /Hello \\\(world\\\)/);
});

test('meal photo pruning and fit', () => {
  const list = [{ id: 'a', kind: 'meal', date: '2026-11-20' }, { id: 'b', kind: 'meal', date: '2026-12-10' }, { id: 'c', kind: 'progress', date: '2026-01-01' }];
  assert.deepEqual(expiredMealIds(list, '2026-12-18', 21), ['a']);
  assert.deepEqual(fitSize(4000, 3000, 1024), { w: 1024, h: 768 });
  assert.deepEqual(fitSize(800, 600, 1024), { w: 800, h: 600 });
});
