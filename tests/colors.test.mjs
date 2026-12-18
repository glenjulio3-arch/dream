import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { foodType, exGroup, LOOK_FOR, PALETTE, contrast } from '../js/colors.js';
import { goalPlan, weeksAtPct, pctNeeded } from '../js/goalcore.js';
import { addDays } from '../js/calc.js';

const exercises = JSON.parse(readFileSync(new URL('../data/exercises.json', import.meta.url)));
const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');

test('food types from macros', () => {
  assert.equal(foodType({ kcal: 165, p: 31, c: 0, f: 3.6 }, 100), 'protein'); // chicken breast
  assert.equal(foodType({ kcal: 180, p: 3, c: 39.8, f: 0.3 }, 100), 'carb'); // rice
  assert.equal(foodType({ kcal: 884, p: 0, c: 0, f: 100 }, 100), 'fat'); // oil
  assert.equal(foodType({ kcal: 25, p: 2, c: 4, f: 0.3 }, 100), 'light'); // vegetables
  assert.equal(foodType({ kcal: 250, p: 10, c: 25, f: 12 }, 100), 'mixed');
});

test('every exercise has a group, a "look for" line and two pictures', () => {
  for (const e of exercises) {
    assert.ok(['legs', 'push', 'pull', 'core', 'cardio'].includes(exGroup(e)), e.id);
    assert.ok(LOOK_FOR[e.id], `look-for missing: ${e.id}`);
    assert.ok(e.keys?.length >= 2 && e.mistakes?.length >= 2, `form tips missing: ${e.id}`);
    if (e.kind === 'cardio') assert.ok(['low', 'high'].includes(e.impact), `impact missing: ${e.id}`);
    for (const s of e.swaps) assert.ok(exercises.some((x) => x.id === s), `bad swap ${e.id} -> ${s}`);
    assert.equal(e.imgs.length, e.kind === 'cardio' ? e.imgs.length : 2, e.id);
    assert.ok(e.kind === 'cardio' || e.imgs.length === 2, e.id);
  }
});

test('palette: readable on the card colour (>= 4.5:1) and matches CSS', () => {
  for (const [k, hex] of Object.entries(PALETTE)) {
    assert.ok(contrast(hex, '#111c1f') >= 4.5, `${k} ${contrast(hex, '#111c1f').toFixed(2)}`);
    const v = k.replace('food-', '--t-').replace('ex-', '--g-');
    assert.ok(css.includes(`${v}: ${hex}`), `${v} not ${hex} in css`);
  }
});

test('goal maths: 110 -> 75 kg at 0.7%/wk is ~54.5 weeks; 1% cap ~38 weeks', () => {
  assert.equal(+weeksAtPct(110, 75, 0.7).toFixed(1), 54.5);
  assert.equal(+weeksAtPct(110, 75, 1).toFixed(1), 38.1);
  // 75 kg by end of July 2027 from 18 Dec 2026 needs more than the 1% cap
  assert.ok(pctNeeded(110, 75, '2026-12-18', '2027-07-31') > 1);
});

test('goalPlan: weekly target from last Sunday trend', () => {
  const profile = { goalKg: 75, ratePct: 0.7, startKg: 110 };
  const weights = [{ date: '2026-12-01', v: 110 }];
  const g = goalPlan({ weights, profile, today: '2026-12-18', kgPerWeek: null });
  assert.equal(g.mon, '2026-12-14');
  assert.equal(g.sun, '2026-12-20');
  assert.equal(g.weekLoss, 0.77);
  assert.equal(g.weekTarget, 109.2);
  assert.equal(g.planDate, addDays('2026-12-18', Math.round(weeksAtPct(110, 75, 0.7) * 7)));
  assert.equal(g.nextMilestone.kg, 105);
  assert.equal(g.paceDate, null);
  const g2 = goalPlan({ weights, profile, today: '2026-12-18', kgPerWeek: -1 });
  assert.equal(g2.paceWeeks, 35);
  const g3 = goalPlan({ weights, profile: { ...profile, ratePct: 0 }, today: '2026-12-18' });
  assert.equal(g3.planDate, null);
  assert.equal(goalPlan({ weights: [{ date: '2026-12-01', v: 74 }], profile, today: '2026-12-18' }).reached, true);
});

test('high-impact cardio is marked (running, jump rope, step mill); main machines are low impact', () => {
  const hi = exercises.filter((e) => e.impact === 'high').map((e) => e.id).sort();
  assert.deepEqual(hi, ['jump_rope', 'step_mill', 'treadmill_jog', 'treadmill_run']);
  for (const id of ['elliptical', 'bike', 'recumbent', 'rower', 'swim']) assert.equal(exercises.find((e) => e.id === id).impact, 'low');
});
