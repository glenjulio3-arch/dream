import { get, update } from './store.js';
import { computeTargets, formulaTdee, trendSeries, slopePerDay, adaptiveTdee, sumEntries, ymd, daysBetween } from './calc.js';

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

export function dailyKcalMap() {
  const out = {};
  for (const [d, entries] of Object.entries(get().foodLog)) out[d] = sumEntries(entries).kcal;
  return out;
}

// Every 2 weeks: suggest replacing the formula with what the trend shows.
export function recalcStatus(today = ymd()) {
  const st = get();
  if (!st.profile) return null;
  const since = st.tdee?.date ?? st.profile.startDate;
  const due = daysBetween(since, today) >= 14;
  const kg = currentKg() ?? st.profile.startKg;
  const res = adaptiveTdee({ dailyKcal: dailyKcalMap(), weights: st.weights, today, formula: formulaTdee(st.profile, kg) });
  return { due, ...res };
}

export function applyRecalc(value, source) {
  update((s) => { s.tdee = { value, source, date: ymd() }; });
}
