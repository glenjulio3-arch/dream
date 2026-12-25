import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filling, fullness, sortByFilling } from '../js/filling.js';
import { foodFlag } from '../js/flags.js';
import { expandPack } from '../js/data.js';

const read = (f) => expandPack(JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url))));
const core = read('foods.json');
const all = [...core, ...read('foods-chains.json'), ...read('foods-tkpi.json'), ...read('foods-usda.json')];
const byId = (id) => { const f = all.find((x) => x.id === id); assert.ok(f, `missing food ${id}`); return f; };
const named = (n) => { const f = all.find((x) => x.name === n); assert.ok(f, `missing food ${n}`); return f; };
const mine = (name, per100, extra = {}) => ({ id: 'my_1', name, aka: '', cui: 'MINE', per100, units: [], src: { type: 'label' }, ...extra });

test('equation follows the published constants', () => {
  assert.ok(Math.abs(fullness({ kcal: 267, p: 9.43, f: 3.45 }) - 1.92) < 0.03); // white bread
  assert.equal(fullness({ kcal: 884, p: 0, f: 100 }), 0.5); // oil hits the floor
});

test('typical foods land in the expected group', () => {
  for (const id of ['dada_ayam', 'soto_ayam', 'sayur_asem', 'apel', 'jeruk', 'kentang_rebus', 'udang_rebus', 'brokoli']) assert.equal(filling(byId(id)), 'high', id);
  for (const id of ['nasi', 'roti_tawar', 'telur_rebus', 'pisang', 'gado_gado']) assert.equal(filling(byId(id)), 'medium', id);
  for (const id of ['kerupuk_udang', 'croissant', 'donut', 'french_fries', 'coklat_susu']) assert.equal(filling(byId(id)), 'low', id);
});

test('foods the equation gets wrong follow the study', () => {
  assert.equal(filling(named('Potato, boiled, NFS')), 'high');
  assert.equal(filling(named('Popcorn, NFS')), 'medium');
  assert.equal(filling(named('Yogurt, low fat milk, fruit')), 'medium');
});

test('no label for drinks, condiments, dry-weight foods and quick adds', () => {
  for (const f of all) if (f.cui === 'DRINK') assert.equal(filling(f), null, f.name);
  for (const id of ['susu_kental_manis', 'sambal', 'kecap', 'santan', 'minyak', 'gula', 'madu', 'mentega', 'whey', 'oat', 'mie_instan_kuah']) assert.equal(filling(byId(id)), null, id);
  assert.equal(filling(mine('Bakso malang', { kcal: 80, p: 6, c: 8, f: 2 }, { aka: 'quick' })), null);
  assert.equal(filling(mine('Teh Pucuk', { kcal: 20, p: 0, c: 5, f: 0 })), null);
  assert.equal(filling(mine('Pocari', { kcal: 25, p: 0, c: 6, f: 0 }, { units: [{ u: 'serving (350 ml)', g: 350 }] })), null);
  assert.equal(filling(mine('Water-free', { kcal: 0, p: 0, c: 0, f: 0 })), null);
  assert.equal(filling(null), null);
});

test('dishes that only mention sambal, sauce or flour still get a label', () => {
  for (const id of ['ayam_geprek', 'ayam_goreng_kfc_dada', 'pancake']) assert.ok(filling(byId(id)), id);
});

test('own solid foods get a label', () => {
  assert.equal(filling(mine('Dada ayam panggang', { kcal: 165, p: 31, c: 0, f: 3.6 })), 'high');
});

test('flagged foods are never called highly filling', () => {
  for (const f of all) if (filling(f) === 'high') assert.ok(!foodFlag(f) || /potato|kentang/i.test(f.name), f.name);
});

test('sorting puts high first, unlabelled last and keeps the search order inside a group', () => {
  const ids = ['nasi', 'minyak', 'dada_ayam', 'donut', 'apel', 'telur_rebus'];
  assert.deepEqual(sortByFilling(ids.map(byId)).map((f) => f.id), ['dada_ayam', 'apel', 'nasi', 'telur_rebus', 'donut', 'minyak']);
});
