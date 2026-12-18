import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dayFeedback, weekFeedback, proteinPicks, isSweetDrink, PROTEIN_PICKS } from '../js/feedback.js';

const target = { kcal: 2332, protein: 120, carbs: 260, fat: 65 };
const foods = JSON.parse(readFileSync(new URL('../data/foods.json', import.meta.url)));
const byId = (id) => foods.find((f) => f.id === id);
const e = (meal, kcal, p, c = 0, f = 0, foodId = 'x') => ({ meal, kcal, p, c, f, foodId });
const tones = (arr) => arr.map((x) => x.tone);

test('empty day', () => {
  assert.match(dayFeedback({ entries: [], target, isToday: true })[0].text, /Nothing logged/);
});

test('protein short in the afternoon gives a tip with picks; at night a warning', () => {
  const entries = [e('breakfast', 500, 20), e('lunch', 700, 30)];
  const a = dayFeedback({ entries, target, isToday: true, hour: 14 });
  assert.equal(a[0].tone, 'tip'); assert.ok(a[0].picks); assert.match(a[0].text, /70 g protein to go/);
  const b = dayFeedback({ entries, target, isToday: true, hour: 21, floor: 2051 });
  assert.equal(b[0].tone, 'warn');
});

test('below resting energy on a closed day warns, never praises', () => {
  const out = dayFeedback({ entries: [e('breakfast', 600, 60), e('lunch', 700, 70)], target, floor: 2051, isToday: false });
  assert.ok(out.some((x) => x.tone === 'warn' && /resting energy/.test(x.text)));
  assert.ok(!out.some((x) => x.tone === 'good' && /Calories/.test(x.text)));
});

test('over target warns and says not to compensate', () => {
  const out = dayFeedback({ entries: [e('lunch', 1500, 70), e('dinner', 1400, 60)], target, isToday: false, floor: 2051 });
  assert.ok(out.some((x) => x.tone === 'warn' && /over target/.test(x.text) && /Don't eat below target/.test(x.text)));
});

test('on target with protein is all good', () => {
  const out = dayFeedback({ entries: [e('lunch', 1200, 65, 130, 35), e('dinner', 1150, 60, 120, 30)], target, isToday: false, floor: 2051 });
  assert.deepEqual(tones(out), ['good', 'good']);
});

test('high fat share, low-protein big meal and sweet drinks are flagged', () => {
  const entries = [e('lunch', 1000, 12, 60, 80), e('dinner', 1000, 90, 50, 20), { meal: 'snack', kcal: 225, p: 3, c: 40, f: 6, foodId: 'boba_milk_tea' }];
  const out = dayFeedback({ entries, target, isToday: false, floor: 2051, foodById: byId });
  const t = out.map((x) => x.text).join(' | ');
  assert.match(t, /Fat is/);
  assert.match(t, /Lunch: 1000 kcal but only 12 g protein/);
  assert.match(t, /Sweet drinks: 225 kcal/);
});

test('sweet drink detection', () => {
  assert.equal(isSweetDrink(byId('boba_milk_tea')), true);
  assert.equal(isSweetDrink(byId('kopi_hitam')), false);
  assert.equal(isSweetDrink(byId('susu_sapi')), false);
});

test('protein picks all exist in the food list', () => {
  const picks = proteinPicks(byId);
  assert.equal(picks.length, PROTEIN_PICKS.length);
  assert.ok(picks.every((p) => p.p >= 4));
});

test('weekly average', () => {
  const days = Array.from({ length: 7 }, (_, i) => ({ date: String(i), kcal: 2300, p: i < 5 ? 125 : 90, meals: 3 }));
  const w = weekFeedback(days, { kcal: 2332, protein: 120 });
  assert.equal(w.tone, 'good'); assert.match(w.protein, /5 of 7/);
  assert.equal(weekFeedback(days.map((d) => ({ ...d, kcal: 1600 })), { kcal: 2332, protein: 120 }).tone, 'tip');
  assert.equal(weekFeedback(days.slice(0, 2), { kcal: 2332, protein: 120 }), null);
});
