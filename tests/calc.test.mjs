import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { mifflin, formulaTdee, computeTargets, trendSeries, slopePerDay, adaptiveTdee, checkinStep, suggestNext, nutrientsFor, addDays, daysBetween } from '../js/calc.js';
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
  // the plan shown is the real one, not the rate asked for
  const room = 2300 - t.kcal;
  assert.equal(t.deficit, room);
  assert.equal(t.lossKgWk, +((room * 7) / 7700).toFixed(2));
  assert.equal(t.realPct, t.maxPct);
  assert.ok(t.realPct < 0.25);
});

test('trend smooths and fills gaps', () => {
  const s = trendSeries([{ date: '2026-01-01', v: 110 }, { date: '2026-01-04', v: 108 }]);
  assert.equal(s.length, 4);
  assert.equal(s[1].trend, 110);
  assert.equal(s[3].trend, 109.46); // the reading counts for the 3 days it covers: 1 - 0.9^3 of the 2 kg gap
  const daily = trendSeries([{ date: '2026-01-01', v: 110 }, { date: '2026-01-02', v: 108 }]);
  assert.equal(daily[1].trend, 109.8);
  const long = trendSeries([{ date: '2026-01-01', v: 110 }, { date: '2026-03-01', v: 100 }]);
  assert.equal(long.at(-1).trend, +(110 - 10 * (1 - 0.9 ** 14)).toFixed(2)); // capped: one reading never takes over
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

test('check-in moves maintenance by at most 150 kcal', () => {
  assert.deepEqual(checkinStep(2800, 3200), { next: 2950, limited: true });
  assert.deepEqual(checkinStep(2800, 2400), { next: 2650, limited: true });
  assert.deepEqual(checkinStep(2800, 2870), { next: 2870, limited: false });
});

test('double progression', () => {
  const slot = { sets: 3, lo: 8, hi: 12, inc: 2.5 };
  assert.equal(suggestNext(slot, null).w, null);
  const up = suggestNext(slot, [{ w: 40, reps: 12 }, { w: 40, reps: 12 }, { w: 40, reps: 12 }]);
  assert.equal(up.w, 42.5); assert.equal(up.reps, 8);
  const same = suggestNext(slot, [{ w: 40, reps: 12 }, { w: 40, reps: 10 }, { w: 40, reps: 9 }]);
  assert.equal(same.w, 40); assert.equal(same.reps, 10);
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
    assert.ok(['tkpi', 'est', 'usda', 'official', 'lab'].includes(f.src.type));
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
  for (const f of [...js, ...img, 'img/gym/ab_crunch_machine.jpg', 'css/app.css', 'data/foods.json', 'data/exercises.json']) assert.ok(sw.includes(`'${f}'`) || sw.includes(`"${f}"`), f);
});

test('every training style has valid templates; machine styles skip floor and free-weight work', async () => {
  const { STYLES, programFor } = await import('../js/program.js');
  const byId = new Map(exercises.map((e) => [e.id, e]));
  for (const [k, st] of Object.entries(STYLES)) {
    for (const d of [3, 4, 5]) {
      const p = programFor(k, d);
      assert.ok(p.days.length >= 2, `${k} ${d}`);
      for (const day of p.days) for (const s of day.slots) {
        const e = byId.get(s.ex);
        assert.ok(e, s.ex);
        if (k !== 'mixed' && !s.cardio) assert.ok(['machine', 'cable'].includes(e.equipment), `${k}: ${s.ex} is ${e.equipment}`);
      }
    }
  }
  assert.equal(programFor('nonsense', 4), programFor('machine', 4));
});

test('swap lists only point at real exercises', () => {
  const ids = new Set(exercises.map((e) => e.id));
  for (const e of exercises) for (const s of e.swaps) assert.ok(ids.has(s), `${e.id} -> ${s}`);
});

test('timed holds progress in seconds, not kg', async () => {
  const { suggestTimed } = await import('../js/calc.js');
  assert.ok(exercises.find((e) => e.id === 'plank').timed);
  const slot = { sets: 2, lo: 20, hi: 40 };
  assert.equal(suggestTimed(slot, null).reps, 20);
  assert.equal(suggestTimed(slot, [{ w: 0, reps: 25 }, { w: 0, reps: 30 }]).reps, 30);
  const up = suggestTimed(slot, [{ w: 0, reps: 40 }, { w: 0, reps: 45 }]);
  assert.ok(up.up); assert.equal(up.reps, 45); assert.equal(up.w, null);
});

test('pin-stack machines progress to the next pin', () => {
  const slot = { sets: 2, lo: 10, hi: 15, inc: 5, stack: [9, 14, 18, 23] };
  assert.equal(suggestNext(slot, null).w, 9);
  const up = suggestNext(slot, [{ w: 14, reps: 15 }, { w: 14, reps: 15 }]);
  assert.equal(up.w, 18); assert.ok(up.up);
  assert.equal(suggestNext(slot, [{ w: 23, reps: 15 }, { w: 23, reps: 15 }]).w, 28); // past the top pin: fixed step
  for (const e of exercises.filter((x) => x.stack)) assert.deepEqual([...new Set(e.stack)].sort((a, b) => a - b), e.stack, e.id);
  // one machine, three positions: same pins
  const by = (id) => exercises.find((e) => e.id === id);
  for (const id of ['machine_incline_press', 'shoulder_press']) assert.deepEqual(by(id).stack, by('chest_press').stack);
});

test('photos of the gym machines exist and are cached for offline use once', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const pics = exercises.filter((e) => e.gymImg);
  assert.ok(pics.length >= 9);
  for (const e of pics) {
    assert.ok(existsSync(new URL('../' + e.gymImg, import.meta.url)), e.id);
    assert.equal(sw.split(`"${e.gymImg}"`).length - 1, 1, e.gymImg);
  }
});
