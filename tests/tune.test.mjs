import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STYLES } from '../js/program.js';
import { MIN_SETS, setsDone, setsPlanned, tuneFor, tuneWeek, tunedSets, tunedMin } from '../js/tunecore.js';
import { migrate, stateProblem } from '../js/store.js';

const raw = JSON.parse(readFileSync(new URL('../data/exercises.json', import.meta.url)));
const byId = Object.fromEntries((Array.isArray(raw) ? raw : raw.exercises).map((e) => [e.id, e]));
const exOf = (id) => byId[id];
const plan = STYLES.machine.programs[4].days;

const week = (over = {}) => ({ ws: '2030-01-14', we: '2030-01-20', workouts: 4, workoutGoal: 3, restDays: 0, cardioMin: 150, cardioGoal: 150, change: -0.5, endKg: 90, logged: 6, avgKcal: 2000, tgKcal: 2050, early: false, ...over });
const done = (reps = 12, drop = 0) => plan.map((d, i) => ({ date: `2030-01-${14 + i}`, style: 'machine', days: 4, dayIdx: i, items: d.slots.map((s, si) => (s.cardio ? { ex: s.ex, slot: si, cardio: true, done: true, min: 20 } : { ex: s.ex, slot: si, goal: s.sets, sets: Array.from({ length: s.sets }, (_, n) => ({ w: 20, reps, done: n < s.sets - drop })) })) }));
const run = (o = {}) => tuneWeek({ days: plan, style: 'machine', daysN: 4, w: week(), wPrev: week(), sessions: done(), exOf, ...o });

test('every plan gives each main muscle the minimum weekly dose', () => {
  for (const [k, s] of Object.entries(STYLES)) for (const n of [3, 4, 5]) {
    const v = setsPlanned(s.programs[n].days, n, exOf);
    for (const m of ['quads', 'hamstrings', 'glutes', 'calves', 'chest', 'back', 'shoulders', 'biceps', 'triceps', 'core']) assert.ok((v[m] || 0) >= MIN_SETS, `${k} ${n} days: ${m} ${v[m]}`);
  }
});

test('two good weeks add one set for the two lowest muscles', () => {
  const r = run();
  assert.equal(Object.keys(r.adj).length, 2);
  assert.ok(Object.values(r.adj).every((x) => x === 1));
  assert.ok(r.added);
  const before = setsPlanned(plan, 4, exOf), after = setsPlanned(plan, 4, exOf, r.adj);
  assert.ok(after.quads > before.quads); // quads are the lowest
});

test('nothing is added without a reason to', () => {
  const same = (o) => assert.deepEqual(run(o).adj, {}, JSON.stringify(o).slice(0, 80));
  same({ wPrev: null });
  same({ w: week({ workouts: 2 }) });
  same({ w: week({ workouts: 0, restDays: 7, workoutGoal: 0 }), sessions: [] });
  same({ w: week({ restDays: 3, workoutGoal: 2 }) });
  same({ w: week({ change: -1.5 }) });
  same({ w: week({ avgKcal: 1500 }) });
  same({ sessions: done(5) }); // under the rep range
  same({ stalled: ['leg_press', 'chest_press', 'seated_row'] });
  assert.ok(run({ w: week({ change: -1.5, early: true }) }).added); // water in the first weeks
});

test('a week with added sets is followed by a week without more', () => {
  const r = run({ prev: { from: '2030-01-14', adj: {}, cardio: 0, added: true } });
  assert.equal(r.added, false);
  assert.ok(run({ prev: { from: '2030-01-07', adj: {}, cardio: 0, added: true } }).added);
});

test('skipped added sets and stalls take sets off, never below the template', () => {
  const s = done(12, 1);
  const r = run({ prev: { from: '2030-01-07', adj: { '0:0': 1 }, cardio: 0 }, sessions: s, wPrev: null });
  assert.deepEqual(r.adj, {});
  const st = run({ prev: { from: '2030-01-07', adj: { '0:0': 1 }, cardio: 0 }, stalled: ['a', 'b', 'c'] });
  assert.deepEqual(st.adj, {});
  assert.equal(tunedSets({ sets: 3 }, -5), 3);
  assert.equal(tunedSets({ sets: 3 }, 9), 4);
  assert.equal(tunedMin({ min: 20 }, 90), 35);
});

test('long run of good weeks stays inside the caps', () => {
  let prev = null;
  for (let i = 0; i < 30; i++) {
    const cur = done();
    for (const s of cur) s.items.forEach((it, si) => { if (!it.cardio) { const n = tunedSets(plan[s.dayIdx].slots[si], prev?.adj[`${s.dayIdx}:${si}`]); it.goal = n; it.sets = Array.from({ length: n }, () => ({ w: 20, reps: 12, done: true })); } });
    prev = { ...run({ prev, sessions: cur, w: week({ cardioMin: 60 }) }), from: '2030-01-07' };
  }
  plan.forEach((d, di) => assert.ok(d.slots.reduce((a, s, si) => a + (s.cardio ? 0 : tunedSets(s, prev.adj[`${di}:${si}`])), 0) <= 20));
  assert.ok(Object.values(setsPlanned(plan, 4, exOf, prev.adj)).every((v) => v <= 12.5));
  assert.equal(prev.cardio, 15); // 20 -> 35 min, then stops
});

test('helpers count half, only done sets count', () => {
  const v = setsDone([{ items: [{ ex: 'chest_press', sets: [{ done: true }, { done: true }, { done: false }] }, { ex: 'elliptical', cardio: true, done: true }] }], exOf);
  assert.deepEqual(v, { chest: 2, triceps: 1, shoulders: 1 });
});

test('tuneFor: newest entry for this plan, skipping switched-off ones', () => {
  const log = [{ from: '2030-01-07', style: 'machine', days: 4, n: 1 }, { from: '2030-01-14', style: 'machine', days: 4, n: 2, off: true }, { from: '2030-01-14', style: 'circuit', days: 4, n: 3 }];
  assert.equal(tuneFor(log, 'machine', 4, '2030-01-15').n, 1);
  assert.equal(tuneFor(log, 'machine', 4, '2030-01-01'), null);
  assert.equal(tuneFor(log, 'machine', 3, '2030-01-15'), null);
});

test('old backups get an empty log and damaged ones are caught', () => {
  assert.deepEqual(migrate({ weights: [] }).tuneLog, []);
  assert.ok(stateProblem({ tuneLog: [{ from: 'x' }] }));
  assert.equal(stateProblem({ tuneLog: [{ from: '2030-01-07', adj: { '0:0': 1 }, cardio: 5, changes: [] }] }), null);
});
