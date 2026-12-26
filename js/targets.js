import { get, update } from './store.js';
import { computeTargets, formulaTdee, trendSeries, slopePerDay, adaptiveTdee, checkinStep, CHECKIN_FIRST_DAYS, CHECKIN_EVERY_DAYS, sumEntries, ymd, addDays } from './calc.js';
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

export function targets() {
  const st = get();
  if (!st.profile) return null;
  const kg = currentKg() ?? st.profile.startKg;
  const formula = formulaTdee(st.profile, kg);
  const tdee = st.tdee?.value ?? formula;
  return { ...computeTargets(st.profile, tdee, kg), kg, formula: Math.round(formula), source: st.tdee?.source || 'formula' };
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
  const nextOn = next > first ? next : first;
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
