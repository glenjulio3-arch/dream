import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// data.js reads state through store.js, which needs localStorage.
const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
const data = await import('../js/data.js');

const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));
const core = read('foods.json');
const packs = data.PACKS.map((p) => data.expandPack(read(p.replace('data/', ''))));
const all = [...core, ...packs.flat()];

await (async () => {
  // Load core then packs without the network.
  const core2 = core;
  globalThis.fetch = async (u) => ({ json: async () => (u.includes('exercises') ? [] : read(u.replace('data/', ''))) });
  await data.loadData();
  await data.loadPacks();
  void core2;
})();

test('food count is at least 10x the original 232', () => {
  assert.ok(all.length >= 2320, `only ${all.length}`);
  assert.equal(data.foodCount(), all.length);
});

test('every food is well formed', () => {
  const ids = new Set();
  for (const f of all) {
    assert.ok(!ids.has(f.id), `duplicate id ${f.id}`); ids.add(f.id);
    assert.ok(f.name && f.cui in data.CUISINES, `${f.id} name/cui`);
    for (const k of ['kcal', 'p', 'f', 'c']) assert.ok(Number.isFinite(f.per100[k]) && f.per100[k] >= 0, `${f.id} ${k}`);
    assert.ok(f.per100.kcal <= 950, `${f.id} kcal/100 g too high`);
    assert.ok(f.units.length && f.units.every((u) => u.u && u.g > 0), `${f.id} units`);
    assert.ok(['tkpi', 'usda', 'official', 'est'].includes(f.src.type) && f.src.label, `${f.id} src`);
    if (f.src.type === 'official') assert.ok(f.src.url && f.src.country && /may differ/.test(f.src.label), `${f.id} official src`);
    if (f.src.type === 'est') assert.match(f.src.label, /[Ee]stimate/);
  }
});

test('official chain items give back the published numbers for one serving', () => {
  const one = (id) => { const f = all.find((x) => x.id === id); const g = f.units[0].g; return Object.fromEntries(Object.entries(f.per100).map(([k, v]) => [k, Math.round(v * g) / 100])); };
  assert.deepEqual(one('mcd_big_mac'), { kcal: 491, p: 26, f: 23.4, c: 45 });
  assert.deepEqual(one('kfc_original_recipe_chicken'), { kcal: 218, p: 16.5, f: 12.8, c: 9.1 });
});

test('search finds chains, Indonesian dishes and misspellings', () => {
  const names = (q, c) => data.searchFoods(q, c).map((f) => f.name);
  assert.match(names('kfc')[0], /KFC/);
  assert.ok(names('big mac').some((n) => /Big Mac/.test(n)));
  assert.ok(names('pho').some((n) => /pho/i.test(n)));
  assert.match(names('bookenpoetjes')[0], /Bokkenpootjes/);
  assert.match(names('kastangel')[0], /Kaastengels/);
  assert.ok(names('', 'CHAIN').length > 0 && data.searchFoods('', 'CHAIN').every((f) => f.brand));
  assert.equal(names('zzqqxx').length, 0);
});

test('search stays fast with the full list', () => {
  const t = performance.now();
  for (const q of ['nasi goreng', 'ayam', 'chicken rice', 'teh manis', 'bokenpotjes', 'starbucks latte']) data.searchFoods(q);
  const ms = (performance.now() - t) / 6;
  assert.ok(ms < 60, `avg ${ms.toFixed(1)} ms per search`);
});

test('fuzzy helpers', () => {
  assert.equal(data.editDistance('kitten', 'sitting'), 3);
  assert.equal(data.soundKey('bookenpoetjes'), data.soundKey('bokkenpoetjes'));
});

test('every common Jakarta dish in the coverage list is findable', () => {
  const dishes = readFileSync(new URL('./jakarta-dishes.txt', import.meta.url), 'utf8').split('\n').map((x) => x.trim()).filter((x) => x && !x.startsWith('#'));
  const missing = dishes.filter((q) => !data.searchFoods(q).length);
  assert.deepEqual(missing, []);
});

test('synonyms and partial matches', () => {
  const top = (q) => data.searchFoods(q)[0]?.name || '';
  assert.match(top('nasi mandhi'), /Nasi mandi/);
  assert.match(top('nasi rawon'), /rawon/i);
  assert.match(top('nasi briyani ayam'), /biryani/i);
  assert.match(top('egg'), /Telur/);
  assert.match(top('sop ayam'), /ayam/i);
});
