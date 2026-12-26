import { get, update } from './store.js';
import { computeTargets, formulaTdee, trendSeries, slopePerDay, adaptiveTdee, checkinStep, CHECKIN_FIRST_DAYS, CHECKIN_EVERY_DAYS, sumEntries, ymd, addDays } from './calc.js';
import { dayDelta, maintOn, maintNear, maintEnd } from './plancore.js';
import { isFullDay, fullDayKcal } from './daycore.js';
import { trackStartOf } from './reviewcore.js';

export function weightTrend(endDate = ymd()) {
  return trendSeries(get().weights, endDate);
}

export function currentKg() {
  const t = weightTrend();
  return t.length ? t[t.length - 1].trend : null;
}

export function weeklyRateKg() {
  const s = slopePerDay(get().weights, ymd(), 21);
  return s == null ? null : s * 7;
}

// The diet plan's targets, as if no maintenance week were running.
export const dietTargets = () => targets(null);

// Targets for a date: eating at maintenance during planned maintenance weeks. date null = the plain diet plan.
export function targets(date = ymd()) {
  const st = get();
  if (!st.profile) return null;
  const maint = date ? maintOn(st.maint, date) : null;
  const profile = maint ? { ...st.profile, ratePct: 0 } : st.profile;
  const kg = currentKg() ?? st.profile.startKg;
  const formula = formulaTdee(st.profile, kg);
  const tdee = st.tdee?.value ?? formula;
  return { ...computeTargets(profile, tdee, kg), maint, kg, formula: Math.round(formula), source: st.tdee?.source || 'formula' };
}

// What to eat on one day: the targets plus a planned bigger day, or its share of paying for one.
// Never below resting energy.
export function dayTargets(date = ymd()) {
  const t = targets(date);
  if (!t) return null;
  const want = dayDelta(get().plans, date);
  const kcal = want < 0 ? Math.max(Math.min(t.floor, t.kcal), t.kcal + want) : t.kcal + want;
  const delta = kcal - t.kcal;
  return delta ? { ...t, kcal, carbs: Math.max(0, Math.round(t.carbs + delta / 4)), delta } : { ...t, delta: 0 };
}

// A day counts as fully logged when you tick "Done logging", or log 2+ meals and a believable amount of food.
export function dayFull(date) {
  const st = get();
  return isFullDay(st.foodLog[date], { done: !!st.dayDone[date], minKcal: minFullKcal() });
}
export function minFullKcal() {
  const p = get().profile;
  return p ? fullDayKcal(formulaTdee(p, currentKg() ?? p.startKg)) : 0;
}

export function dailyKcalMap() {
  const out = {};
  for (const [d, entries] of Object.entries(get().foodLog)) if (dayFull(d)) out[d] = sumEntries(entries).kcal;
  return out;
}

// First day the trend can be trusted: before it, fast loss is mostly water and glycogen.
export function firstCheckin() {
  const st = get();
  return addDays([st.profile.startDate, trackStartOf(st)].filter(Boolean).sort().pop(), CHECKIN_FIRST_DAYS);
}

// Check-in every 2 weeks (first one after 3): move maintenance towards what your own trend shows.
export function recalcStatus(today = ymd()) {
  const st = get();
  if (!st.profile) return null;
  const first = firstCheckin();
  const next = st.tdee?.date ? addDays(st.tdee.date, CHECKIN_EVERY_DAYS) : first;
  let nextOn = next > first ? next : first;
  // Weight shifts by water and food volume around a maintenance week, so wait until 2 clean weeks have passed.
  for (const m of maintNear(st.maint, addDays(nextOn > today ? nextOn : today, -CHECKIN_EVERY_DAYS), nextOn > today ? nextOn : today)) {
    const after = addDays(maintEnd(m), CHECKIN_EVERY_DAYS + 1);
    if (after > nextOn) nextOn = after;
  }
  if (today < nextOn) return { due: false, nextOn };
  const kg = currentKg() ?? st.profile.startKg;
  const formula = formulaTdee(st.profile, kg);
  const res = adaptiveTdee({ dailyKcal: dailyKcalMap(), weights: st.weights, today, formula });
  if (!res.ok) return { due: true, nextOn, ...res };
  const current = Math.round(st.tdee?.value ?? formula);
  return { due: true, nextOn, ...res, current, ...checkinStep(current, res.tdee) };
}

export function applyRecalc(value, source) {
  update((s) => { s.tdee = { value, source, date: ymd() }; });
}
