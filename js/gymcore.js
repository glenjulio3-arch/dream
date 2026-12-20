// Gym tools, pure (unit-tested): plate maths, estimated 1RM history, plateau detection.
import { epley, slopePerDay, sumEntries, addDays } from './calc.js';

export const PLATE_SETS = [25, 20, 15, 10, 5, 2.5, 1.25];
// Barbell / plate-loaded exercises in the templates. base = default bar or sled kg (0 = count plates only).
export const PLATE_LOADED = {
  leg_press: 0, leg_press_calf: 0, hip_thrust: 20, rdl: 20, standing_calf: 0,
  // plate-loaded machines: 0 = log plates only; Smith bars vary, so set yours in the plate calculator
  lever_incline_press: 0, iso_row: 0, high_row: 0, lever_shoulder_press: 0, smith_incline: 0, smith_rdl: 0,
};

// Plates for ONE side to load `total` kg on a bar/sled weighing `base`. Unlimited pairs of each plate.
// Returns the closest load at or below the target, using the fewest plates.
export function platesPerSide(total, base, plates = PLATE_SETS) {
  const U = 4; // work in 0.25 kg units
  const want = Math.max(0, Math.floor(((total - base) / 2) * U + 1e-6));
  const ps = [...new Set(plates)].filter((p) => p > 0).map((p) => Math.round(p * U)).sort((a, b) => b - a);
  const best = new Array(want + 1).fill(Infinity), from = new Array(want + 1).fill(0);
  best[0] = 0;
  for (let v = 1; v <= want; v++) for (const p of ps) if (p <= v && best[v - p] + 1 < best[v]) { best[v] = best[v - p] + 1; from[v] = p; }
  let v = want;
  while (v > 0 && best[v] === Infinity) v--;
  const side = [];
  for (let x = v; x > 0; x -= from[x]) side.push(from[x] / U);
  side.sort((a, b) => b - a);
  return { side, perSide: v / U, total: base + (2 * v) / U, exact: Math.abs(base + (2 * v) / U - total) < 1e-6 };
}

const doneSets = (it) => (it.sets || []).filter((x) => x.done && +x.reps > 0);
const top1rm = (it) => Math.max(0, ...doneSets(it).map((x) => epley(+x.w || 0, +x.reps || 0)));

// [{date, e1rm, deload}] for one exercise, oldest first (one point per session).
export function e1rmHistory(sessions, exId) {
  const out = [];
  for (const s of [...(sessions || [])].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    const v = Math.max(0, ...(s.items || []).filter((it) => it.ex === exId && !it.cardio).map(top1rm));
    if (v > 0) out.push({ date: s.date, e1rm: +v.toFixed(1), deload: !!s.deload });
  }
  return out;
}

// A lift is stalled when its last `n` non-deload sessions never beat the best from before them.
export function liftStalled(hist, n = 3) {
  const h = hist.filter((p) => !p.deload);
  if (h.length < n + 1) return false;
  const before = Math.max(...h.slice(0, -n).map((p) => p.e1rm));
  const recent = Math.max(...h.slice(-n).map((p) => p.e1rm));
  return recent <= before * 1.005;
}

export function stalledLifts(sessions, today, { windowDays = 42 } = {}) {
  const since = addDays(today, -windowDays);
  const ids = new Set();
  for (const s of sessions || []) if (s.date >= since) for (const it of s.items || []) if (!it.cardio) ids.add(it.ex);
  return [...ids].filter((id) => liftStalled(e1rmHistory(sessions, id).filter((p) => p.date >= addDays(today, -120))));
}

// 3+ stalled lifts: recovery is the likely limit -> take the deload now.
export const EARLY_DELOAD_AT = 3;

// Weight plateau: well-logged weeks with on-plan intake but a flat trend.
export function weightPlateau({ weights, foodLog, today, targetKcal, days = 21 }) {
  const slope = slopePerDay(weights || [], today, days);
  if (slope == null) return null;
  const perWeek = slope * 7;
  const end = addDays(today, -1);
  let logged = 0, kcal = 0;
  for (let i = 0; i < 14; i++) {
    const es = (foodLog || {})[addDays(end, -i)] || [];
    if (new Set(es.map((e) => e.meal)).size >= 2) { logged++; kcal += sumEntries(es).kcal; }
  }
  if (logged < 10) return null;
  const avg = kcal / logged;
  const onPlan = avg <= targetKcal * 1.05;
  if (perWeek > -0.1 && onPlan) return { perWeek: +perWeek.toFixed(2), avg: Math.round(avg), logged };
  return null;
}
