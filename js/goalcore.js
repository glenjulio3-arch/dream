// Weekly weight target and goal-date projections. Pure (unit-tested in tests/goal.test.mjs).
import { trendSeries, addDays, daysBetween, MAX_RATE_PCT } from './calc.js';
import { weekStart } from './rpgcore.js';

// Weeks to go from `from` kg to `to` kg losing `pct`% of current weight each week (shrinks as you get lighter).
export function weeksAtPct(from, to, pct) {
  if (!(from > to) || !(pct > 0)) return 0;
  return Math.log(to / from) / Math.log(1 - pct / 100);
}

// Fixed kg per week (the recent trend), straight line.
export function weeksAtKg(from, to, kgPerWeek) {
  if (!(from > to)) return 0;
  if (!(kgPerWeek < 0)) return null;
  return (from - to) / -kgPerWeek;
}

// Rate (% of current weight per week) needed to reach `to` by `date`.
export function pctNeeded(from, to, today, date) {
  const w = daysBetween(today, date) / 7;
  if (!(w > 0) || !(from > to)) return null;
  return (1 - (to / from) ** (1 / w)) * 100;
}

const trendOn = (series, d) => {
  let v = null;
  for (const p of series) { if (p.date > d) break; v = p.trend; }
  return v;
};

// weights: [{date, v}], profile: {goalKg, ratePct, startKg}, kgPerWeek: recent slope (or null)
// capPct: the fastest rate the calorie floor allows (0 = none)
export function goalPlan({ weights, profile, today, kgPerWeek = null, capPct = MAX_RATE_PCT }) {
  const goal = profile?.goalKg;
  const series = trendSeries(weights || [], today);
  const now = series.length ? series[series.length - 1].trend : profile?.startKg;
  if (!(goal > 0) || !(now > 0)) return null;
  const pct = Math.min(Math.max(profile.ratePct ?? 0.7, 0), MAX_RATE_PCT);
  const mon = weekStart(today);
  const sun = addDays(mon, 6);
  // Start of this week = trend at the end of last Sunday (or the first weigh-in if newer).
  const startTrend = trendOn(series, addDays(mon, -1)) ?? (series[0]?.trend ?? now);
  const weekLoss = +((startTrend * pct) / 100).toFixed(2);
  const weekTarget = +(startTrend - weekLoss).toFixed(1);
  const weekSoFar = +(now - startTrend).toFixed(2);
  const reached = now <= goal;
  const planWeeks = pct > 0 ? weeksAtPct(now, goal, pct) : null; // rate 0 = maintenance: no plan date
  const planDate = planWeeks == null ? null : addDays(today, Math.round(planWeeks * 7));
  const capWeeks = capPct > 0 ? weeksAtPct(now, goal, capPct) : null;
  const capDate = capWeeks == null ? null : addDays(today, Math.round(capWeeks * 7));
  const paceWeeks = kgPerWeek == null ? null : weeksAtKg(now, goal, kgPerWeek);
  const paceDate = paceWeeks == null ? null : addDays(today, Math.round(paceWeeks * 7));
  // Next round-number checkpoint (every 5 kg) on the planned curve.
  const next5 = Math.floor((now - 0.01) / 5) * 5;
  const nextMilestone = next5 > goal && pct > 0 ? { kg: next5, date: addDays(today, Math.round(weeksAtPct(now, next5, pct) * 7)) } : null;
  return {
    now: +now.toFixed(1), goal, pct, mon, sun, startTrend: +startTrend.toFixed(1), weekLoss, weekTarget, weekSoFar,
    reached, toGo: +(now - goal).toFixed(1),
    planWeeks: planWeeks == null ? null : +planWeeks.toFixed(1), planDate, capPct, capWeeks: capWeeks == null ? null : +capWeeks.toFixed(1), capDate,
    kgPerWeek, paceWeeks: paceWeeks == null ? null : +paceWeeks.toFixed(1), paceDate,
    nextMilestone,
  };
}
