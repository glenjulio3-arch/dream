import { test } from 'node:test';
import assert from 'node:assert/strict';
import { platesPerSide, e1rmHistory, liftStalled, stalledLifts, weightPlateau } from '../js/gymcore.js';
import { addDays } from '../js/calc.js';

test('platesPerSide: exact loads with fewest plates', () => {
  assert.deepEqual(platesPerSide(100, 20).side, [25, 15]);
  assert.deepEqual(platesPerSide(60, 20).side, [20]);
  assert.deepEqual(platesPerSide(62.5, 20).side, [20, 1.25]);
  const r = platesPerSide(47.5, 20);
  assert.equal(r.total, 47.5); assert.ok(r.exact);
  assert.deepEqual(platesPerSide(80, 0).side, [25, 15]);
});

test('platesPerSide: closest below when not possible', () => {
  const r = platesPerSide(61, 20, [20, 10, 5]);
  assert.equal(r.total, 60); assert.equal(r.exact, false);
  assert.deepEqual(platesPerSide(20, 20).side, []);
  // greedy would fail here (15+... ) but DP finds 10+10
  assert.deepEqual(platesPerSide(60, 20, [15, 10]).side, [10, 10]);
});

const sess = (date, w, reps, extra = {}) => ({ date, ...extra, items: [{ ex: 'leg_press', sets: [{ w, reps, done: true }] }] });

test('e1rm history and stall detection', () => {
  const s = [sess('2026-11-01', 60, 10), sess('2026-11-05', 65, 10), sess('2026-11-09', 65, 9), sess('2026-11-13', 62.5, 10), sess('2026-11-17', 65, 10)];
  const h = e1rmHistory(s, 'leg_press');
  assert.equal(h.length, 5);
  assert.equal(h[0].e1rm, 80);
  assert.ok(liftStalled(h));
  assert.deepEqual(stalledLifts(s, '2026-11-20'), ['leg_press']);
  const up = [...s.slice(0, 4), sess('2026-11-17', 70, 10)];
  assert.equal(liftStalled(e1rmHistory(up, 'leg_press')), false);
  // deload sessions don't count toward a stall
  const dl = [sess('2026-11-01', 60, 10), sess('2026-11-05', 65, 10), sess('2026-11-09', 60, 10, { deload: true }), sess('2026-11-13', 60, 10, { deload: true }), sess('2026-11-17', 66, 10)];
  assert.equal(liftStalled(e1rmHistory(dl, 'leg_press')), false);
  assert.equal(liftStalled(e1rmHistory(s.slice(0, 3), 'leg_press')), false); // too little data
});

test('weightPlateau needs good logging, on-plan intake and a flat trend', () => {
  const today = '2026-12-18';
  const foodLog = {};
  for (let i = 1; i <= 14; i++) foodLog[addDays(today, -i)] = [{ meal: 'lunch', kcal: 1100 }, { meal: 'dinner', kcal: 1100 }];
  const flat = [0, 4, 8, 12, 16, 20].map((d) => ({ date: addDays(today, -d), v: 109 + (d % 8 === 0 ? 0.2 : 0) }));
  const p = weightPlateau({ weights: flat, foodLog, today, targetKcal: 2300 });
  assert.ok(p); assert.equal(p.logged, 14);
  const dropping = [0, 4, 8, 12, 16, 20].map((d) => ({ date: addDays(today, -d), v: 107 + d * 0.1 }));
  assert.equal(weightPlateau({ weights: dropping, foodLog, today, targetKcal: 2300 }), null);
  assert.equal(weightPlateau({ weights: flat, foodLog, today, targetKcal: 1800 }), null); // eating over plan: not a plateau
  assert.equal(weightPlateau({ weights: flat, foodLog: {}, today, targetKcal: 2300 }), null); // not enough logging
});
