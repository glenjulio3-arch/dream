// Pure calculation helpers. No DOM, no storage: unit-tested in tests/calc.test.mjs.

export const KCAL_PER_KG = 7700; // ESTIMATE: common rule of thumb for 1 kg body-weight change
export const MAX_RATE_PCT = 1; // hard cap: 1% of body weight per week

// ---------- dates (local calendar days, stored as 'YYYY-MM-DD') ----------
export function ymd(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
export function parseYmd(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(s, n) {
  const d = parseYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
}
export function daysBetween(a, b) {
  return Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
}

// ---------- energy ----------
// Mifflin-St Jeor resting energy expenditure (Mifflin 1990).
export function mifflin({ sex, age, heightCm }, kg) {
  const base = 10 * kg + 6.25 * heightCm - 5 * age;
  return sex === 'f' ? base - 161 : base + 5;
}

export function formulaTdee(profile, kg) {
  return mifflin(profile, kg) * (profile.activity || 1.375);
}

// Daily targets from maintenance (tdee) and current weight.
export function computeTargets(profile, tdee, kg) {
  const ratePct = Math.min(Math.max(profile.ratePct ?? 0.7, 0), MAX_RATE_PCT);
  const lossKgWk = (kg * ratePct) / 100;
  const deficit = (lossKgWk * KCAL_PER_KG) / 7;
  const floor = Math.round(mifflin(profile, kg)); // never plan below resting energy (ESTIMATE, conservative)
  let kcal = Math.round(tdee - deficit);
  const floored = kcal < floor;
  if (floored) kcal = floor;
  // What the floor leaves of the chosen rate, and the fastest rate it allows at all.
  const realLoss = floored ? (Math.max(0, tdee - floor) * 7) / KCAL_PER_KG : lossKgWk;
  const maxPct = Math.min(MAX_RATE_PCT, ((Math.max(0, tdee - floor) * 7) / KCAL_PER_KG / kg) * 100);
  const goal = profile.goalKg || kg;
  const proteinMin = Math.max(profile.proteinMin ?? 120, 0);
  const proteinMax = Math.max(Math.round(2.2 * goal), proteinMin);
  const fat = Math.max(Math.round((kcal * 0.25) / 9), Math.round(0.6 * goal));
  const carbs = Math.max(Math.round((kcal - proteinMin * 4 - fat * 9) / 4), 0);
  return {
    kcal, tdee: Math.round(tdee), deficit: floored ? Math.max(0, Math.round(tdee) - floor) : Math.round(deficit), ratePct, lossKgWk: +realLoss.toFixed(2),
    realPct: +((realLoss / kg) * 100).toFixed(2), maxPct: +maxPct.toFixed(2), floor,
    protein: proteinMin, proteinMax, fat, carbs, floored,
  };
}

// ---------- weight trend ----------
// Exponentially smoothed trend: 10% of the gap per day (alpha 0.1). Days without a weigh-in keep the trend flat;
// the next weigh-in then counts for the days that passed, so weighing twice a week doesn't make the trend lag.
export const TREND_GAP_CAP = 14; // days one weigh-in can stand for at most
export function trendSeries(entries, endDate = null, alpha = 0.1) {
  const pts = [...entries].filter((e) => e && e.date && isFinite(e.v)).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!pts.length) return [];
  const byDate = new Map(pts.map((p) => [p.date, p.v]));
  const last = endDate && endDate > pts[pts.length - 1].date ? endDate : pts[pts.length - 1].date;
  const out = [];
  let t = pts[0].v;
  let prev = null; // date of the last weigh-in
  for (let d = pts[0].date; d <= last; d = addDays(d, 1)) {
    const raw = byDate.has(d) ? byDate.get(d) : null;
    if (raw != null) {
      const gap = prev ? Math.min(daysBetween(prev, d), TREND_GAP_CAP) : 1;
      t += (1 - (1 - alpha) ** gap) * (raw - t);
      prev = d;
    }
    out.push({ date: d, raw, trend: +t.toFixed(2) });
  }
  return out;
}

// Least-squares slope in units per day over raw points within the last `days` days.
export function slopePerDay(entries, endDate, days = 21) {
  const start = addDays(endDate, -days);
  const pts = entries.filter((e) => e.date > start && e.date <= endDate && isFinite(e.v));
  if (pts.length < 4) return null;
  const xs = pts.map((p) => daysBetween(start, p.date));
  if (Math.max(...xs) - Math.min(...xs) < 6) return null;
  const n = pts.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = pts.reduce((a, p) => a + p.v, 0) / n;
  let num = 0, den = 0;
  pts.forEach((p, i) => { num += (xs[i] - mx) * (p.v - my); den += (xs[i] - mx) ** 2; });
  return den ? num / den : null;
}

// Observed maintenance from intake and weight change over the last `days` days (ending yesterday).
// dailyKcal: fully logged days only (js/daycore.js). Returns {ok: false, reason} when data is too thin to trust.
export function adaptiveTdee({ dailyKcal, weights, today, formula, days = 14 }) {
  const end = addDays(today, -1);
  const start = addDays(end, -(days - 1));
  const logged = Object.entries(dailyKcal).filter(([d, k]) => d >= start && d <= end && k >= 800);
  if (logged.length < 10) return { ok: false, reason: `Need 10+ fully logged days in the last ${days} (have ${logged.length}).` };
  const slope = slopePerDay(weights, end, days);
  if (slope == null) return { ok: false, reason: 'Need 4+ weigh-ins spread over at least a week.' };
  const avgIntake = logged.reduce((a, [, k]) => a + k, 0) / logged.length;
  let tdee = avgIntake - slope * KCAL_PER_KG;
  const lo = formula * 0.75, hi = formula * 1.25;
  const clamped = tdee < lo || tdee > hi;
  tdee = Math.min(Math.max(tdee, lo), hi);
  return { ok: true, tdee: Math.round(tdee), avgIntake: Math.round(avgIntake), kgPerWeek: +(slope * 7).toFixed(2), days: logged.length, clamped };
}

// ---------- food ----------
export function nutrientsFor(food, grams) {
  const f = grams / 100;
  const r = (x) => Math.round(x * 10) / 10;
  return { kcal: Math.round(food.per100.kcal * f), p: r(food.per100.p * f), c: r(food.per100.c * f), f: r(food.per100.f * f) };
}
export function sumEntries(entries) {
  const t = { kcal: 0, p: 0, c: 0, f: 0 };
  for (const e of entries || []) { t.kcal += e.kcal || 0; t.p += e.p || 0; t.c += e.c || 0; t.f += e.f || 0; }
  t.p = Math.round(t.p); t.c = Math.round(t.c); t.f = Math.round(t.f);
  return t;
}

// ---------- training ----------
// Double progression. slot: {sets, lo, hi, inc}. last: [{w, reps}] working sets of the latest session.
export function suggestNext(slot, last) {
  if (!last || !last.length) {
    return { w: slot.stack ? slot.stack[0] : null, reps: slot.lo, note: slot.stack ? `First time: start on the lightest pin (${slot.stack[0]} kg) and go up if it feels too easy.` : 'First time: pick a light weight you could lift 3+ more reps with. Start easy.' };
  }
  const w = Math.max(...last.map((s) => +s.w || 0));
  const top = last.filter((s) => (+s.w || 0) === w);
  const allTop = top.length >= slot.sets && top.every((s) => (+s.reps || 0) >= slot.hi);
  if (allTop) {
    // Pin-stack machines: move to the next pin instead of adding a fixed step.
    const pin = slot.stack?.find((x) => x > w);
    if (pin) return { w: pin, reps: slot.lo, note: `Hit ${slot.hi} reps on every set: move the pin down one, to ${pin} kg.`, up: true };
    return { w: +(w + slot.inc).toFixed(2), reps: slot.lo, note: `Hit ${slot.hi} reps on every set: add ${slot.inc} kg.`, up: true };
  }
  const minReps = Math.min(...top.map((s) => +s.reps || 0));
  return { w, reps: Math.min(minReps + 1, slot.hi), note: `Same weight; aim for ${Math.min(minReps + 1, slot.hi)}+ reps.` };
}

// Timed holds (plank): seconds instead of weight x reps. Add 5 s once every set reaches the top of the range,
// then keep adding 5 s (the range is a starting guide, not a ceiling).
export function suggestTimed(slot, last) {
  if (!last || !last.length) return { w: null, reps: slot.lo, note: `First time: hold about ${slot.lo} s with good form. Stop before your hips sag.` };
  const secs = last.map((s) => +s.reps || 0);
  const min = Math.min(...secs);
  if (last.length >= slot.sets && min >= slot.hi) return { w: null, reps: min + 5, note: `Held ${min}+ s on every set: try ${min + 5} s.`, up: true };
  const goal = Math.min(min + 5, slot.hi);
  return { w: null, reps: goal, note: `Aim for ${goal} s on each set.` };
}

export function epley(w, reps) {
  return reps > 0 ? w * (1 + reps / 30) : 0;
}

// The check-in moves maintenance by at most this much, so a water swing can't jump the target by hundreds of kcal.
export const CHECKIN_STEP = 150;
export const CHECKIN_FIRST_DAYS = 21; // the first weeks of a diet are mostly water, so the first check-in waits
export const CHECKIN_EVERY_DAYS = 14;
export function checkinStep(current, estimate, max = CHECKIN_STEP) {
  const next = Math.round(current + Math.min(Math.max(estimate - current, -max), max));
  return { next, limited: Math.abs(estimate - current) > max };
}
