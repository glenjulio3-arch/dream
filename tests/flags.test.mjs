import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { foodFlag, swapSaving, flaggedSummary } from '../js/flags.js';
import { suggestions } from '../js/reviewcore.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));
const core = read('foods.json');
const chains = read('foods-chains.json');
const all = [...core, ...chains];
const byId = (id) => all.find((f) => f.id === id);
const lvl = (id) => foodFlag(byId(id))?.level ?? null;

test('obvious low-value foods are flagged low', () => {
  for (const id of ['es_teh_manis', 'soft_drink', 'boba_milk_tea', 'bakwan', 'pisang_goreng', 'martabak_manis', 'kerupuk_udang', 'french_fries', 'donut'])
    if (byId(id)) assert.equal(lvl(id), 'low', id);
});

test('fried mains and santan dishes are watch, not low', () => {
  for (const id of ['ayam_goreng_dada', 'nasi_goreng', 'rendang', 'opor_ayam']) if (byId(id)) assert.equal(lvl(id), 'watch', id);
});

test('lean protein, plain staples, fruit and unsweetened drinks are not flagged', () => {
  for (const id of ['dada_ayam', 'telur_rebus', 'whey', 'nasi', 'teh_tawar', 'kopi_hitam', 'pepaya', 'tempe_bacem', 'ketupat', 'gado_gado', 'soto_ayam', 'ayam_bakar'])
    if (byId(id)) assert.equal(lvl(id), null, id);
});

test('every flag has a reason and a swap', () => {
  for (const f of all) {
    const fl = foodFlag(f);
    if (fl) assert.ok(fl.why && fl.swap?.text, f.id);
  }
});

test('swap saving is estimated from our own data', () => {
  const f = byId('es_teh_manis');
  const sv = swapSaving(f, foodFlag(f), byId);
  assert.ok(sv && sv.kcal > 50 && sv.toName === 'Teh tawar');
});

test('week summary and review suggestion', () => {
  const e = (foodId, kcal) => ({ foodId, kcal });
  const s = flaggedSummary([e('es_teh_manis', 100), e('es_teh_manis', 100), e('pisang_goreng', 150), e('dada_ayam', 300), e('nasi', 350)], byId);
  assert.equal(s.total, 1000); assert.equal(s.low, 350);
  assert.equal(s.top[0].id, 'es_teh_manis'); assert.equal(s.top[0].count, 2);
  const w = { logged: 5, avgKcal: 2000, tgKcal: 2000, proteinDays: 5, weighIns: 4, change: -0.5, endKg: 100, workouts: 3, workoutGoal: 3, prs: [], flagged: s, stalled: [] };
  assert.ok(suggestions(w).some((x) => /Low-value foods were 350 kcal/.test(x.text)));
});
