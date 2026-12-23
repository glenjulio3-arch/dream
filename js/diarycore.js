// Daily diary: pure helpers (tests/diary.test.mjs). An entry can carry rest days ("no exercise for N days").
// entry: {id, date, type, text, rest: {from: 'YYYY-MM-DD', days: n} | null, created}
import { addDays } from './calc.js';

export const DIARY_TYPES = [
  ['medical', '🩺', 'Medical'], ['pain', '🩹', 'Pain / injury'], ['sick', '🤒', 'Sick'], ['sleep', '😴', 'Sleep / stress'],
  ['travel', '✈️', 'Travel'], ['food', '🍽', 'Eating out / event'], ['win', '⭐', 'Win'], ['other', '📝', 'Other'],
];
export const diaryType = (k) => DIARY_TYPES.find((t) => t[0] === k) || DIARY_TYPES[DIARY_TYPES.length - 1];
export const REST_MAX = 60;

export const restEnd = (r) => addDays(r.from, r.days - 1);
const byDate = (a, b) => (a.date === b.date ? (a.created || '') < (b.created || '') : a.date < b.date) ? -1 : 1;

// Entries to show for from..to: written in it, or with rest days that reach into it.
export function entriesBetween(diary, from, to) {
  return (diary || []).filter((e) => (e.date >= from && e.date <= to) || (e.rest && e.rest.from <= to && restEnd(e.rest) >= from)).sort(byDate);
}

// Distinct rest dates in from..to (overlapping entries count once).
export function restDates(diary, from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) if ((diary || []).some((e) => e.rest && d >= e.rest.from && d <= restEnd(e.rest))) out.push(d);
  return out;
}

// First day without rest on/after `date`; null when `date` itself is not a rest day.
export function backOn(diary, date) {
  let d = date;
  while (restDates(diary, d, d).length) d = addDays(d, 1);
  return d === date ? null : d;
}

// Weekly goals scaled to the days that were left for training.
export function restAdjusted(goal, restDays) {
  if (!goal || !restDays) return goal;
  const free = Math.max(0, 7 - restDays);
  return Math.min(free, Math.round((goal * free) / 7));
}
export function restAdjustedMinutes(min, restDays) {
  if (!min || !restDays) return min;
  return Math.round((min * Math.max(0, 7 - restDays)) / 7 / 5) * 5;
}
