import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { mifflin, formulaTdee, computeTargets, trendSeries, slopePerDay, adaptiveTdee, suggestNext, nutrientsFor, addDays, daysBetween } from '../js/calc.js';
import { PROGRAMS } from '../js/program.js';

const glen = { sex: 'm', age: 27, heightCm: 173, goalKg: 75, activity: 1.55, ratePct: 0.7, proteinMin: 120 };

test('Mifflin-St Jeor matches the research doc (2051.25 kcal)', () => {
  assert.equal(mifflin(glen, 110), 2051.25);
  assert.equal(Math.round(formulaTdee(glen, 110)), 3179);
});

test('default targets: ~2332 kcal, 120 g protein, 0.77 kg/wk', () => {
  const t = computeTargets(glen, formulaTdee(glen, 110), 110);
  assert.equal(t.kcal, 2332);
  assert.equal(t.protein, 120);
  assert.equal(t.proteinMax, 165);
  assert.equal(t.lossKgWk, 0.77);
  assert.ok(t.carbs > 0 && t.fat > 0);
  assert.ok(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - t.kcal) < 6);
});

test('rate is capped at 1% and calories never go below resting energy', () => {
  const t = computeTargets({ ...glen, ratePct: 3 }, 2300, 110);
  assert.equal(t.ratePct, 1);
  assert.equal(t.kcal, Math.round(mifflin(glen, 110)));
  assert.ok(t.floored);
});

test('trend smooths and fills gaps', () => {
  const s = trendSeries([{ date: '2026-01-01', v: 110 }, { date: '2026-01-04', v: 108 }]);
  assert.equal(s.length, 4);
  assert.equal(s[1].trend, 110);
  assert.equal(s[3].trend, 109.8);
});

test('slope needs 4 points over a week', () => {
  const pts = [0, 3, 7, 10, 14].map((d) => ({ date: addDays('2026-01-01', d), v: 110 - d * 0.1 }));
  assert.ok(Math.abs(slopePerDay(pts, '2026-01-15', 21) + 0.1) < 1e-9);
  assert.equal(slopePerDay(pts.slice(0, 2), '2026-01-15', 21), null);
});

test('adaptive TDEE from intake and weight change', () => {
  const today = '2026-02-01';
  const dailyKcal = {}, weights = [];
  for (let i = 1; i <= 14; i++) { dailyKcal[addDays(today, -i)] = 2400; }
  for (let i = 1; i <= 14; i += 2) weights.push({ date: addDays(today, -i), v: 110 + i * 0.1 }); // losing 0.1 kg/day
  const r = adaptiveTdee({ dailyKcal, weights, today, formula: 3179 });
  assert.ok(r.ok);
  assert.equal(r.tdee, 2400 + 770);
  assert.equal(r.kgPerWeek, -0.7);
  const thin = adaptiveTdee({ dailyKcal: {}, weights, today, formula: 3179 });
  assert.equal(thin.ok, false);
});

test('double progression', () => {
  const slot = { sets: 3, lo: 8, hi: 12, inc: 2.5 };
  assert.equal(suggestNext(slot, null).w, null);
  const up = suggestNext(slot, [{ w: 40, reps: 12 }, { w: 40, reps: 12 }, { w: 40, reps: 12 }]);
  assert.equal(up.w, 42.5); assert.equal(up.reps, 8);
  const same = suggestNext(slot, [{ w: 40, reps: 12 }, { w: 40, reps: 10 }, { w: 40, reps: 9 }]);
  assert.equal(same.w, 40); assert.equal(same.reps, 10);
  const pain = suggestNext(slot, [{ w: 40, reps: 12 }], { pain: 5, painLimit: 3 });
  assert.ok(pain.flag); assert.equal(pain.w, 32);
});

test('nutrients scale by grams', () => {
  const nasi = { per100: { kcal: 180, p: 3, c: 39.8, f: 0.3 } };
  assert.deepEqual(nutrientsFor(nasi, 150), { kcal: 270, p: 4.5, c: 59.7, f: 0.5 });
});

test('dates', () => { assert.equal(daysBetween('2026-12-30', '2027-01-02'), 3); });

const foods = JSON.parse(readFileSync(new URL('../data/foods.json', import.meta.url)));
const exercises = JSON.parse(readFileSync(new URL('../data/exercises.json', import.meta.url)));

test('food data is well formed', () => {
  assert.ok(foods.length >= 200);
  const ids = new Set();
  for (const f of foods) {
    assert.ok(!ids.has(f.id), 'duplicate ' + f.id); ids.add(f.id);
    assert.ok(f.units.length && f.units.every((u) => u.g > 0), f.id);
    for (const k of ['kcal', 'p', 'c', 'f']) assert.ok(f.per100[k] >= 0, f.id + k);
    assert.ok(['tkpi', 'est'].includes(f.src.type));
  }
  for (const c of ['ID', 'WEST', 'JP', 'KR', 'CN', 'IN']) assert.ok(foods.some((f) => f.cui === c), c);
});

test('every template exercise exists and has images', () => {
  const ids = new Set(exercises.map((e) => e.id));
  for (const p of Object.values(PROGRAMS)) for (const d of p.days) for (const s of d.slots) assert.ok(ids.has(s.ex), s.ex);
  for (const e of exercises) for (const i of e.imgs) assert.ok(existsSync(new URL('../' + i, import.meta.url)), i);
});

test('service worker precaches every app file', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const js = readdirSync(new URL('../js/', import.meta.url)).map((f) => 'js/' + f);
  const img = readdirSync(new URL('../img/ex/', import.meta.url)).map((f) => 'img/ex/' + f);
  for (const f of [...js, ...img, 'css/app.css', 'data/foods.json', 'data/exercises.json']) assert.ok(sw.includes(`'${f}'`) || sw.includes(`"${f}"`), f);
});
