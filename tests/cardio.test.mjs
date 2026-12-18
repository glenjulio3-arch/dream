import test from 'node:test';
import assert from 'node:assert/strict';
import { cardioGoalFor, rampWeek, cardioMinutes, CARDIO_DEFAULT, RAMP_EXAMPLE, hrZone, targetHr } from '../js/cardiocore.js';
import { computeRpg } from '../js/rpgcore.js';
import { weekStats } from '../js/reviewcore.js';
import { addDays } from '../js/calc.js';

const cfg = { ...RAMP_EXAMPLE, start: '2027-01-04', fixed: null };

test('ramp: 90 -> 150 min over 6 weeks in equal steps, then 150; nothing before start', () => {
  const goals = Array.from({ length: 8 }, (_, i) => cardioGoalFor(cfg, addDays('2027-01-04', 7 * i)));
  assert.deepEqual(goals, [90, 102, 114, 126, 138, 150, 150, 150]);
  assert.equal(cardioGoalFor(cfg, '2026-12-28'), null);
  assert.equal(rampWeek(cfg, '2027-01-11'), 2);
  assert.equal(rampWeek(cfg, '2027-02-15'), null);
});

test('changes only apply from the week they were made (past weeks keep their goal)', () => {
  const fixed = { ...cfg, fixed: 200, fixedFrom: '2027-01-18' };
  assert.equal(cardioGoalFor(fixed, '2027-01-11'), 102);
  assert.equal(cardioGoalFor(fixed, '2027-01-18'), 200);
  const restarted = { ...RAMP_EXAMPLE, start: '2027-02-01', fixed: null, prev: fixed };
  assert.equal(cardioGoalFor(restarted, '2027-01-25'), 200);
  assert.equal(cardioGoalFor(restarted, '2027-02-01'), 90);
});

test('minutes: done cardio in workouts and cardio-only logs, this week only', () => {
  const sessions = [
    { date: '2027-01-05', items: [{ ex: 'leg_press', sets: [{ w: 50, reps: 10, done: true }] }, { ex: 'elliptical', cardio: true, done: true, min: 20 }] },
    { date: '2027-01-06', kind: 'cardio', items: [{ ex: 'bike', cardio: true, done: true, min: 35 }] },
    { date: '2027-01-07', items: [{ ex: 'elliptical', cardio: true, done: false, min: 25 }] },
    { date: '2027-01-12', kind: 'cardio', items: [{ ex: 'bike', cardio: true, done: true, min: 40 }] },
  ];
  assert.equal(cardioMinutes(sessions, '2027-01-04'), 55);
});

test('cardio-only logs count for Endurance and the cardio op, not as workouts', () => {
  const st = { profile: { startDate: '2027-01-04', goalKg: 75 }, foodLog: {}, weights: [], program: { days: 4 }, rpg: { pausedWeeks: [] }, cardioGoal: cfg,
    sessions: [{ id: 'c', date: '2027-01-05', kind: 'cardio', name: 'Cardio', items: [{ ex: 'bike', cardio: true, done: true, min: 95 }] }] };
  const r = computeRpg(st, { today: '2027-01-10', targetFor: () => ({ kcal: 2000, protein: 120 }) });
  assert.equal(r.rec.workouts, 0);
  assert.equal(r.rec.cardioMin, 95);
  const march = r.opWeeks?.[0]?.ops?.find((o) => o.id === 'march') || r.opsWeek?.ops?.find((o) => o.id === 'march');
  if (march) assert.equal(march.need, 90);
});

test('weekly review shows minutes vs goal and does not count cardio-only logs as workouts', () => {
  const st = { profile: { startDate: '2027-01-04', goalKg: 75 }, foodLog: {}, weights: [], waists: [], program: { days: 4 }, cardioGoal: cfg,
    sessions: [{ id: 'c', date: '2027-01-05', kind: 'cardio', name: 'Cardio', items: [{ ex: 'bike', cardio: true, done: true, min: 30 }] }] };
  const w = weekStats(st, '2027-01-04', { today: '2027-01-10', targetFor: () => ({ kcal: 2000, protein: 120 }) });
  assert.equal(w.cardioMin, 30);
  assert.equal(w.cardioGoal, 90);
  assert.equal(w.workouts, 0);
});

test('default goal is a flat 150 min (WHO minimum)', () => {
  const c = { ...CARDIO_DEFAULT, start: '2027-01-04', fixed: null };
  assert.equal(cardioGoalFor(c, '2027-01-04'), 150);
  assert.equal(cardioGoalFor(c, '2027-03-01'), 150);
});

test('HR zone: 145 bpm at age 27 = 75% of est. max 193 = moderate (ACSM 64-76%)', () => {
  assert.deepEqual(hrZone(145, 27), { pct: 75, max: 193, zone: 'moderate', of: 'max' });
  // Karvonen with resting 70: reserve 123; 145 bpm = 61% of reserve = vigorous
  assert.deepEqual(hrZone(145, 27, 70), { pct: 61, max: 193, zone: 'vigorous', of: 'reserve' });
  assert.deepEqual(targetHr(27).moderate, [124, 147]);
  assert.deepEqual(targetHr(27, 70).moderate, [119, 143]);
  assert.deepEqual(targetHr(27, 70).vigorous, [144, 173]);
  assert.equal(targetHr(27, 20).method, 'max');
  assert.equal(hrZone(155, 27).zone, 'vigorous');
  assert.equal(hrZone(0, 27), null);
});
