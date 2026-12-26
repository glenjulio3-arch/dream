import test from 'node:test';
import assert from 'node:assert/strict';
import { isFullDay, fullDayKcal } from '../js/daycore.js';
import { checkPer100 } from '../js/foodcheck.js';
import { dayRange, entryError, usualFoods, isQuick } from '../js/accuracy.js';
import { foodFlag } from '../js/flags.js';
import { goalPlan } from '../js/goalcore.js';

const e = (meal, kcal, foodId = 'a', unit = 'porsi') => ({ meal, kcal, foodId, unit });

test('a full day needs a tick, or 2+ meals and enough food', () => {
  const minKcal = fullDayKcal(2500);
  assert.equal(minKcal, 1500);
  assert.equal(isFullDay([], { done: true }), false);
  assert.equal(isFullDay([e('lunch', 700)], { minKcal }), false);
  assert.equal(isFullDay([e('lunch', 700), e('dinner', 500)], { minKcal }), false);
  assert.equal(isFullDay([e('lunch', 700), e('dinner', 500)], { minKcal, done: true }), true);
  assert.equal(isFullDay([e('lunch', 900), e('dinner', 700)], { minKcal }), true);
});

test('food numbers: impossible ones are refused, odd ones ask', () => {
  assert.ok(checkPer100({ kcal: NaN, p: 1, c: 1, f: 1 }).error);
  assert.ok(checkPer100({ kcal: 2100, p: 5, c: 60, f: 20 }).error); // kJ typed as kcal
  assert.ok(checkPer100({ kcal: 400, p: 50, c: 50, f: 20 }).error);
  assert.ok(checkPer100({ kcal: 100, p: -1, c: 5, f: 1 }).error);
  assert.match(checkPer100({ kcal: 450, p: NaN, c: 60, f: 18 }).warn, /protein/);
  assert.ok(checkPer100({ kcal: 300, p: 5, c: 20, f: 4 }).warn); // macros say 136
  assert.deepEqual(checkPer100({ kcal: 500, p: 7, c: 60, f: 26 }), {});
  assert.deepEqual(checkPer100({ kcal: 0, p: NaN, c: NaN, f: NaN }), {});
  assert.deepEqual(checkPer100({ kcal: 900, p: 0, c: 0, f: 100 }), {});
});

test('calorie range: weighed portions and labels are tighter than guesses', () => {
  const est = { id: 'a', src: { type: 'est' }, per100: { kcal: 200, p: 10, c: 20, f: 9 } };
  const label = { id: 'b', src: { type: 'label' }, per100: est.per100 };
  const quick = { id: 'my_1', aka: 'quick', src: { type: 'est' }, per100: est.per100 };
  const byId = (id) => ({ a: est, b: label, my_1: quick })[id];
  assert.ok(isQuick(quick) && !isQuick(est));
  assert.ok(entryError(e('lunch', 1), est) > entryError(e('lunch', 1), est, { a: { unit: 'porsi' } }));
  assert.ok(entryError(e('lunch', 1, 'b', 'g'), label) < 0.08);
  assert.equal(dayRange([], byId), null);
  const r = dayRange([e('lunch', 1000), e('dinner', 1000, 'b')], byId);
  assert.ok(r.lo < 2000 && r.hi > 2000 && r.lo > 1500);
  assert.equal(r.estShare, 50);
  // many items: the errors partly cancel
  const many = dayRange(Array.from({ length: 10 }, () => e('lunch', 200)), byId);
  assert.ok(many.pct < dayRange([e('lunch', 2000)], byId).pct);
  const u = usualFoods({ d1: [e('lunch', 300, 'b'), e('lunch', 900)], d2: [e('dinner', 900)] }, byId);
  assert.deepEqual(u.map((x) => [x.food.id, x.count, x.unit]), [['a', 2, 'porsi'], ['b', 1, 'porsi']]);
});

test('flags: chocolate is not cola, padang is not aren', () => {
  const f = (name, kcal = 400, p = 5) => foodFlag({ name, cui: 'SNACK', per100: { kcal, p, c: 50, f: 15 } });
  assert.match(f('Cookie, chocolate').why, /bakery|dessert/);
  assert.match(f('Coca-Cola', 42, 0).why, /soft drink/);
  assert.match(f('Cola, regular', 42, 0).why, /soft drink/);
  assert.equal(foodFlag({ name: 'Telur dadar padang', cui: 'ID', per100: { kcal: 180, p: 11, c: 3, f: 14 } })?.why?.includes('coffee') ?? false, false);
  assert.match(f('Es kopi susu gula aren', 80, 2).why, /coffee/);
});

test('fastest goal date follows the calorie floor', () => {
  const base = { weights: [{ date: '2026-01-01', v: 110 }], profile: { goalKg: 75, ratePct: 0.5, startKg: 110 }, today: '2026-01-01' };
  const free = goalPlan(base), held = goalPlan({ ...base, capPct: 0.6 }), none = goalPlan({ ...base, capPct: 0 });
  assert.ok(held.capDate > free.capDate);
  assert.equal(none.capDate, null);
});
