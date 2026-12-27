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
const retired = read('retired.json');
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
  assert.equal(data.foodCount(), all.length - Object.keys(retired).length);
});

test('every food is well formed', () => {
  const ids = new Set();
  for (const f of all) {
    assert.ok(!ids.has(f.id), `duplicate id ${f.id}`); ids.add(f.id);
    assert.ok(f.name && f.cui in data.CUISINES, `${f.id} name/cui`);
    for (const k of ['kcal', 'p', 'f', 'c']) assert.ok(Number.isFinite(f.per100[k]) && f.per100[k] >= 0, `${f.id} ${k}`);
    assert.ok(f.per100.kcal <= 950, `${f.id} kcal/100 g too high`);
    assert.ok(f.units.length && f.units.every((u) => u.u && u.g > 0), `${f.id} units`);
    assert.ok(['tkpi', 'usda', 'official', 'est', 'lab', 'off'].includes(f.src.type) && f.src.label, `${f.id} src`);
    if (f.src.type === 'official') assert.ok(f.src.url && f.src.country && /may differ/.test(f.src.label), `${f.id} official src`);
    if (f.src.type === 'est') assert.match(f.src.label, /[Ee]stimate/);
  }
});

test('official chain items give back the published numbers for one serving', () => {
  const one = (id) => { const f = all.find((x) => x.id === id); const g = f.units[0].g; return Object.fromEntries(Object.entries(f.per100).map(([k, v]) => [k, Math.round(v * g) / 100])); };
  assert.deepEqual(one('mcd_big_mac'), { kcal: 491, p: 26, f: 23.4, c: 45 });
  assert.deepEqual(one('kfc_original_recipe_chicken'), { kcal: 218, p: 16.5, f: 12.8, c: 9.1 });
});

test('Chateraise, Paris Baguette, Tous les Jours and Starbucks items give back the published numbers', () => {
  const one = (id) => { const f = all.find((x) => x.id === id); const g = f.units[0].g; return Object.fromEntries(Object.entries(f.per100).map(([k, v]) => [k, Math.round(v * g / 10) / 10])); };
  assert.deepEqual(one('mn_chateraise_strawberry_shortcake'), { kcal: 285, p: 2.8, f: 22.1, c: 18.7 });
  assert.deepEqual(one('mn_paris_baguette_croissant'), { kcal: 230, p: 4, f: 14, c: 23 });
  assert.deepEqual(one('mn_tous_les_jours_salt_and_butter_roll_salt_bread'), { kcal: 210, p: 4, f: 11, c: 23 });
  assert.deepEqual(one('mn_starbucks_almond_croissant'), { kcal: 422, p: 8.5, f: 21, c: 49.9 });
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

test('duplicates are hidden from search but old diary entries still open', () => {
  const ids = new Set(all.map((f) => f.id));
  for (const [a, b] of Object.entries(retired)) {
    assert.ok(ids.has(a) && ids.has(b) && !retired[b], `${a} -> ${b}`);
    assert.equal(data.foodById(a)?.id, a);
  }
  assert.ok(!data.searchFoods('soto bandung').some((f) => f.id === 'est_soto_bandung'));
});

test('no two visible foods share a name', () => {
  const seen = new Map();
  for (const f of all) {
    if (retired[f.id]) continue;
    const k = `${f.brand || ''}|${f.name.toLowerCase().replace(/[^a-z0-9%/]+/g, ' ').trim()}`;
    // TKPI "Ham" is a fatty cured ham (384 kcal), USDA "Ham" is lean sliced ham (117 kcal): different foods.
    if (seen.has(k) && k !== '|ham') assert.fail(`"${f.name}" twice: ${seen.get(k)}, ${f.id}`);
    seen.set(k, f.id);
  }
});

test('menu packs are findable and add up', () => {
  const list = ['pork-kbbq-sushi.txt', 'seafood-shihlin-coffee-pastry.txt'].flatMap((f) => readFileSync(new URL(`./${f}`, import.meta.url), 'utf8').split('\n').map((x) => x.trim()).filter((x) => x && !x.startsWith('#')));
  // Partial matches do not count here: every word of the query has to match.
  const missing = list.filter((l) => { const [q, want] = l.split(' > '); return !data.searchFoods(q).slice(0, 5).some((f) => f.name.toLowerCase().includes((want || q).toLowerCase())); });
  assert.deepEqual(missing, []);
  for (const f of packs[0]) {
    if (f.cui === 'DRINK' || f.per100.kcal < 25) continue; // alcohol has calories outside the macros
    const m = f.per100, e = 4 * m.p + 9 * m.f + 4 * m.c;
    assert.ok(Math.abs(e - m.kcal) / m.kcal < 0.2, `${f.name}: ${m.kcal} kcal vs ${Math.round(e)} from macros`);
  }
});

test('misprinted TKPI foods are corrected and none still disagree with their macros', async () => {
  const { kcalMismatch } = await import('../js/flags.js');
  const flagged = all.filter((f) => !retired[f.id] && kcalMismatch(f));
  assert.deepEqual(flagged.map((f) => f.name), []);
  const boar = all.find((f) => f.id === 'tkpi_fp035');
  assert.equal(boar.per100.kcal, 246);
  assert.match(boar.src.label, /corrected from 491/);
  assert.deepEqual(kcalMismatch({ ...boar, per100: { ...boar.per100, kcal: 491 } }), { kcal: 491, macros: 246 }); // the check still works
  // every line of the corrections file is in the shipped data
  const fixes = readFileSync(new URL('../tools/src/tkpi_fixes.txt', import.meta.url), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(';'));
  for (const [code, kcal, p, f, c, note] of fixes) {
    const x = all.find((y) => y.id === `tkpi_${code.toLowerCase()}`);
    assert.deepEqual(x.per100, { kcal: +kcal, p: +p, f: +f, c: +c }, code);
    assert.ok(x.src.label.endsWith(note), code);
    const m = 4 * p + 9 * f + 4 * c;
    assert.ok(Math.abs(m - kcal) / kcal < 0.1, `${code}: ${kcal} kcal vs ${Math.round(m)}`);
  }
  for (const x of all.filter((y) => y.src.type === 'tkpi')) assert.ok(x.per100.p + x.per100.f + x.per100.c <= 101, `${x.name}: more than 100 g of macros per 100 g`);
  assert.equal(kcalMismatch(all.find((f) => f.id === 'usda_93505000')), null); // vodka: alcohol, not an error
});
