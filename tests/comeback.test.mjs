import test from 'node:test';
import assert from 'node:assert/strict';
import { nextSet, comebackCut, lighter, performances, lastLiftDate, trainedWeeks, liftStalled } from '../js/gymcore.js';
import { addDays } from '../js/calc.js';
import { computeRpg, planDaysFor, logPlanChange } from '../js/rpgcore.js';

const T = '2026-03-02'; // a Monday
const ses = (date, sets, x = {}) => ({ id: date, date, finished: date + 'T10:00:00Z', items: [{ ex: 'press', sets: sets.map(([w, reps]) => ({ w, reps, done: true })) }], ...x });
const slot = { sets: 3, lo: 8, hi: 12, inc: 2.5 };
const next = (sessions, o = {}) => nextSet(o.slot || slot, { perfs: performances(sessions, 'press'), today: T, lastAny: lastLiftDate(sessions), ...o });

test('time off: lighter start, never heavier', () => {
  assert.equal(comebackCut({ today: T, lastAny: addDays(T, -13), lastEx: addDays(T, -13) }).cut, 0);
  assert.equal(comebackCut({ today: T, lastAny: addDays(T, -14), lastEx: addDays(T, -14) }).cut, 0.1);
  assert.equal(comebackCut({ today: T, lastAny: addDays(T, -28), lastEx: addDays(T, -28) }).cut, 0.2);
  assert.equal(comebackCut({ today: T, lastAny: addDays(T, -2), lastEx: addDays(T, -21) }).cut, 0.1);
  const full = [[40, 12], [40, 12], [40, 12]];
  assert.equal(next([ses(addDays(T, -3), full)]).w, 42.5);
  const back = next([ses(addDays(T, -36), full)]);
  assert.equal(back.w, 30); // 20% off 40 = 32, down to a step below 40 in 2.5s: 32 -> 30
  assert.ok(back.down && !back.up);
});

test('lighter lands on a weight the machine has', () => {
  assert.equal(lighter(43, 0.1, { stack: [29, 36, 43] }), 36);
  assert.equal(lighter(9, 0.2, { stack: [9, 14] }), 9);
  assert.equal(lighter(29, 0.1, { inc: 2.5 }), 24);
  assert.equal(lighter(2, 0.2, { inc: 2.5 }), 2);
});

test('deload keeps the weight; two workouts under the range drop it', () => {
  const full = [[40, 12], [40, 12], [40, 12]];
  assert.equal(next([ses(addDays(T, -3), full)], { deload: true }).w, 40);
  const low = [[40, 6], [40, 5], [40, 5]];
  assert.equal(next([ses(addDays(T, -3), low)]).w, 40);
  const r = next([ses(addDays(T, -6), low), ses(addDays(T, -3), low)]);
  assert.equal(r.w, 35);
  assert.ok(r.down);
  // deload sessions are not used as "last time"
  assert.equal(performances([ses(addDays(T, -6), full), ses(addDays(T, -3), low, { deload: true })], 'press')[0].date, addDays(T, -6));
});

test('performances for a past date ignore later workouts, in any list order', () => {
  const l = [ses('2026-02-20', [[50, 8]]), ses('2026-02-10', [[40, 8]])];
  assert.equal(performances(l, 'press')[0].date, '2026-02-20');
  assert.equal(performances(l, 'press', { before: '2026-02-15' })[0].date, '2026-02-10');
});

test('lighter week is due after 5 trained weeks, not after 5 calendar weeks', () => {
  const wk = (n) => ses(addDays(T, -7 * n + 1), [[40, 8]]);
  const p = { blockStart: '2026-01-01' };
  assert.equal(trainedWeeks([5, 4, 3, 2, 1].map(wk), p, T), 5);
  assert.equal(trainedWeeks([], p, T), 0);
  assert.equal(trainedWeeks([8, 7, 6, 5, 4].map(wk), p, T), 0); // a long break is rest already
  assert.equal(trainedWeeks([9, 8, 7, 3, 2, 1].map(wk), p, T), 3); // counts again after the break
  assert.equal(trainedWeeks([5, 4, 3, 2, 1].map(wk), { blockStart: '2026-01-01', deloadUntil: addDays(T, -10) }, T), 1); // block restarts when a deload ends
  assert.equal(trainedWeeks([5, 4, 3, 2, 1].map((n) => ({ ...wk(n), kind: 'cardio' })), p, T), 0);
});

test('returning after a break is not a stall', () => {
  const h = (g) => [0, 3, 6, 6 + g, 9 + g, 12 + g].map((d, i) => ({ date: addDays('2026-01-01', d), e1rm: i < 3 ? 50 : 45 }));
  assert.equal(liftStalled(h(3)), true);
  assert.equal(liftStalled(h(30)), false);
});

test('changing training days never rewrites past weeks', () => {
  const now = '2026-02-26';
  let log = logPlanChange([], 4, 5, now); // more days: from next Monday
  assert.equal(planDaysFor({ planLog: log }, '2026-02-23'), 4);
  assert.equal(planDaysFor({ planLog: log }, '2026-03-02'), 5);
  log = logPlanChange(log, 5, 3, now); // fewer days: from this week
  assert.equal(planDaysFor({ planLog: log }, '2026-02-16'), 4);
  assert.equal(planDaysFor({ planLog: log }, '2026-02-23'), 3);
  assert.equal(planDaysFor({ planLog: log }, '2026-03-02'), 3);
  assert.equal(planDaysFor({ planLog: [], program: { days: 4 } }, '2026-02-16'), 4);

  const foodLog = {}, sessions = [];
  for (let i = 0; i < 28; i++) foodLog[addDays('2026-01-26', i)] = [{ meal: 'lunch', kcal: 900, p: 60 }, { meal: 'dinner', kcal: 900, p: 60 }];
  for (let w = 0; w < 4; w++) for (const d of [0, 2]) sessions.push(ses(addDays('2026-01-26', w * 7 + d), [[40 + w, 8]]));
  const st = { profile: { startDate: '2026-01-26', goalKg: 75 }, foodLog, sessions, weights: [], program: { days: 3 }, rpg: {} };
  const o = { today: '2026-02-23', targetFor: () => ({ kcal: 1800, protein: 120 }) };
  const before = computeRpg(st, o);
  const after = computeRpg({ ...st, program: { days: 5 }, planLog: logPlanChange([], 3, 5, o.today) }, o);
  assert.equal(after.total, before.total);
  assert.equal(after.streak, before.streak);
  assert.ok(computeRpg({ ...st, program: { days: 5 } }, o).total < before.total); // what used to happen
});

test('a paused week you complete anyway still counts', () => {
  const foodLog = {};
  for (let i = 0; i < 14; i++) foodLog[addDays('2026-02-02', i)] = [{ meal: 'lunch', kcal: 900, p: 60 }, { meal: 'dinner', kcal: 900, p: 60 }];
  const sessions = [7, 9].map((d) => ses(addDays('2026-02-02', d), [[40, 8]]));
  const r = computeRpg({ profile: { startDate: '2026-02-02', goalKg: 75 }, foodLog, sessions, weights: [], program: { days: 3 }, rpg: { pausedWeeks: ['2026-02-09'] } }, { today: '2026-02-17', targetFor: () => null });
  assert.equal(r.weeks[1].status, 'held');
});
