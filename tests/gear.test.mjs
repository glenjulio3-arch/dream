import test from 'node:test';
import assert from 'node:assert/strict';
import { computeRpg } from '../js/rpgcore.js';
import { addDays } from '../js/calc.js';
import { OPS, opsForWeek, dropRarity, pickDrop, ITEMS, sectorPlan, statLevel, OP_XP, OPS_ALL_XP, SECTOR_XP, SECTORS } from '../js/gear.js';

const tg = () => ({ kcal: 2332, protein: 120 });
const base = (over = {}) => ({ profile: { startDate: '2027-01-04', goalKg: 75 }, foodLog: {}, weights: [], sessions: [], program: { days: 4 }, rpg: { pausedWeeks: [] }, ...over });
const meals = (kcal, p) => [{ meal: 'breakfast', kcal: kcal / 2, p: p / 2 }, { meal: 'lunch', kcal: kcal / 2, p: p / 2 }];
const session = (date, ex, w, reps) => ({ id: date + ex, date, name: 'A', finished: date + 'T10:00', items: [{ ex, sets: [{ w, reps, done: true }] }] });
const items = (r) => Object.values(r.days).flatMap((d) => d.items);

test('three ops a week: one training, one food, one other; fixed by the week; swap changes only that slot', () => {
  const a = opsForWeek('2027-01-04'), b = opsForWeek('2027-01-04');
  assert.deepEqual(a.map((o) => o.id), b.map((o) => o.id));
  assert.equal(new Set(a.map((o) => o.id)).size, 3);
  assert.equal(a[0].cat, 'train'); assert.equal(a[1].cat, 'food');
  const s = opsForWeek('2027-01-04', 1);
  assert.equal(s[0].id, a[0].id); assert.equal(s[2].id, a[2].id);
  assert.notEqual(s[1].id, a[1].id); assert.equal(s[1].cat, 'food');
  const seen = new Set();
  for (let i = 0; i < 60; i++) opsForWeek(addDays('2027-01-04', 7 * i)).forEach((o) => seen.add(o.id));
  assert.equal(seen.size, OPS.length, 'every op shows up over time');
});

test('no op asks for more workouts than the plan or rewards eating less', () => {
  const goal = { workouts: 3 };
  for (const op of OPS) {
    if (op.key === 'workouts') assert.ok(op.need(goal) <= 3);
    assert.ok(!/under|less|skip|fast/i.test(op.text(goal)), op.id);
  }
});

test('a fully done week completes all three ops: XP, drops, all-three bonus', () => {
  const st = base();
  const ws = '2027-01-04';
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    st.foodLog[d] = meals(2300, 130);
    st.weights.push({ date: d, v: 110 });
  }
  for (let i = 0; i < 3; i++) st.sessions.push(session(addDays(ws, i), 'press', 20 + i * 5, 10));
  st.sessions.push({ id: 'c', date: addDays(ws, 3), name: 'cardio', items: [{ ex: 'elliptical', cardio: true, done: true, min: 70 }] });
  const r = computeRpg(st, { today: addDays(ws, 6), targetFor: tg });
  assert.equal(r.opsWeek.done, 3, JSON.stringify(r.opsWeek.ops));
  assert.equal(items(r).filter((x) => x[0] === 'op').length, 3);
  assert.equal(items(r).filter((x) => x[0] === 'op').reduce((a, x) => a + x[1], 0), 3 * OP_XP);
  assert.equal(items(r).filter((x) => x[0] === 'opsAll')[0][1], OPS_ALL_XP);
  assert.equal(r.loot.filter((l) => l.src === 'op').length, 3);
  assert.ok(r.owned.length >= 1);
});

test('ops in an empty week give nothing and take nothing', () => {
  const r = computeRpg(base(), { today: '2027-01-10', targetFor: tg });
  assert.equal(r.total, 0);
  assert.equal(r.opsWeek.done, 0);
  assert.equal(r.loot.length, 0);
});

test('drops: rarity odds roughly as designed, bonus is one tier up, unowned first, salvage when complete', () => {
  const n = { common: 0, fine: 0, master: 0, artefact: 0 };
  for (let i = 0; i < 4000; i++) n[dropRarity('s' + i)]++;
  assert.ok(n.common > 2300 && n.common < 2650, JSON.stringify(n));
  assert.ok(n.artefact > 40 && n.artefact < 130, JSON.stringify(n));
  const order = ['common', 'fine', 'master', 'artefact'];
  for (let i = 0; i < 50; i++) { const a = order.indexOf(dropRarity('b' + i)), b = order.indexOf(dropRarity('b' + i, true)); assert.equal(b, Math.max(1, a)); }
  const owned = new Set();
  const commons = ITEMS.filter((x) => x.rarity === 'common' && !x.sector);
  for (let i = 0; i < commons.length; i++) { const it = pickDrop('p' + i, 'common', owned); assert.ok(it && !owned.has(it.id)); owned.add(it.id); }
  assert.equal(pickDrop('again', 'common', owned), null);
  assert.ok(!ITEMS.filter((x) => x.sector).some((x) => pickDrop('r', 'artefact', new Set()).id === x.id), 'relics never drop from ops');
});

test('sectors: one per 5 kg on the trend, 110 -> 75 kg is 7, never taken back', () => {
  const tr = [110, 108, 104.9, 103, 106, 99.9, 74].map((v, i) => ({ date: addDays('2027-01-01', i * 30), trend: v }));
  const s = sectorPlan(tr, 75);
  assert.equal(s.count, 7);
  assert.deepEqual(s.freed, [tr[2].date, tr[5].date, ...Array(5).fill(tr[6].date)]);
  const bump = sectorPlan(tr.slice(0, 5), 75);
  assert.equal(bump.freed.length, 1, 'bump back up keeps sector 1');
  assert.deepEqual(sectorPlan([], 75).freed, []);
});

test('sector in the app: needs the smoothed trend, gives a relic and XP', () => {
  const weights = [];
  for (let i = 0; i < 200; i++) weights.push({ date: addDays('2027-01-04', i), v: 110 - i * 0.05 });
  const r = computeRpg(base({ weights }), { today: addDays('2027-01-04', 199), targetFor: tg });
  assert.ok(r.sectors.freed.length >= 1);
  assert.equal(r.loot.find((l) => l.src === 'sector').item, SECTORS[0][1]);
  assert.equal(items(r).find((x) => x[0] === 'sector')[1], SECTOR_XP);
  assert.equal(r.equip.relic, SECTORS[0][1]);
});

test('stats: fast start then slower; cardio counted up to 60 min a day; never under-eating', () => {
  assert.deepEqual(statLevel(0), { level: 1, into: 0, need: 5 });
  assert.equal(statLevel(5).level, 2);
  assert.ok(statLevel(260).level >= 9 && statLevel(260).level <= 11);
  const st = base({ sessions: [{ id: 'c', date: '2027-01-04', name: 'c', items: [{ ex: 'bike', cardio: true, done: true, min: 180 }] }] });
  const r = computeRpg(st, { today: '2027-01-04', targetFor: tg });
  assert.equal(r.stats.find((s) => s.id === 'end').points, 12);
  const under = computeRpg(base({ foodLog: { '2027-01-04': meals(1000, 50) } }), { today: '2027-01-04', targetFor: tg });
  assert.equal(under.stats.find((s) => s.id === 'cun').points, 0);
});

test('equip: picked item is kept only if owned, otherwise the best owned', () => {
  const st = base();
  for (let i = 0; i < 7; i++) { const d = addDays('2027-01-04', i); st.foodLog[d] = meals(2300, 130); st.weights.push({ date: d, v: 110 }); }
  st.rpg.equip = { helm: 'h_eyes' }; // not owned
  const r = computeRpg(st, { today: '2027-01-10', targetFor: tg });
  assert.notEqual(r.equip.helm, 'h_eyes');
  for (const id of Object.values(r.equip)) assert.ok(r.owned.includes(id));
});
