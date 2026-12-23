import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entriesBetween, restDates, backOn, restAdjusted, restAdjustedMinutes } from '../js/diarycore.js';
import { weekStats } from '../js/reviewcore.js';

const tg = () => ({ kcal: 2300, protein: 120 });
const rest = (from, days, date = from) => ({ id: from + days, date, type: 'sick', text: 'flu', rest: { from, days } });
const run = (diary, extra = {}, today = '2026-12-18') => weekStats({ foodLog: {}, weights: [], sessions: [], diary, cardioGoal: { from: 150, to: 150, weeks: 1, start: '2026-11-30' }, ...extra }, '2026-12-07', { today, targetFor: tg, workoutGoal: 3 });
const texts = (w) => w.suggestions.map((s) => s.text).join('\n');

test('rest days: overlaps count once, week edges respected', () => {
  const d = [rest('2026-12-12', 4), rest('2026-12-13', 1)];
  assert.deepEqual(restDates(d, '2026-12-07', '2026-12-13'), ['2026-12-12', '2026-12-13']);
  assert.equal(restDates(d, '2026-12-14', '2026-12-20').length, 2);
  assert.equal(entriesBetween(d, '2026-12-14', '2026-12-20').length, 1); // carries over from last week
  assert.equal(backOn(d, '2026-12-12'), '2026-12-16');
  assert.equal(backOn(d, '2026-12-16'), null);
});

test('goal scaling', () => {
  assert.equal(restAdjusted(3, 0), 3);
  assert.equal(restAdjusted(3, 3), 2);
  assert.equal(restAdjusted(4, 7), 0);
  assert.equal(restAdjustedMinutes(150, 3), 85);
  assert.equal(restAdjustedMinutes(null, 3), null);
});

test('review explains rest days instead of counting them as misses', () => {
  const s = (date) => ({ date, items: [{ ex: 'leg_press', sets: [{ w: 50, reps: 10, done: true }] }] });
  const w = run([rest('2026-12-09', 3)], { sessions: [s('2026-12-07'), s('2026-12-13')] });
  assert.equal(w.restDays, 3);
  assert.equal(w.workoutGoal, 2);
  assert.equal(w.cardioGoal, 85);
  assert.match(texts(w), /3 rest days in your diary, so this week's goal was 2 workouts instead of 3/);
  assert.doesNotMatch(texts(w), /planned workouts/);
});

test('full rest week expects nothing; note without rest changes nothing', () => {
  const w = run([rest('2026-12-07', 9)], {}, '2026-12-14');
  assert.equal(w.workoutGoal, 0);
  assert.match(texts(w), /no workouts were expected/);
  assert.match(texts(w), /Back to training on Wed,? 16 Dec/);
  assert.doesNotMatch(texts(w), /planned workouts|0 workouts done|Cardio 0/);
  const n = run([{ id: 'a', date: '2026-12-08', type: 'travel', text: 'trip', rest: null }]);
  assert.equal(n.workoutGoal, 3);
  assert.equal(n.diary.length, 1);
  assert.match(texts(n), /0 of 3 planned workouts/);
});
