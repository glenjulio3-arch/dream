// Gym tools, pure (unit-tested): plate maths, estimated 1RM history, plateau detection.
import { epley, slopePerDay, sumEntries, addDays, daysBetween, suggestNext, suggestTimed } from './calc.js';
import { isCardioOnly } from './cardiocore.js';

export const PLATE_SETS = [25, 20, 15, 10, 5, 2.5, 1.25];
// Barbell / plate-loaded exercises in the templates. base = default bar or sled kg (0 = count plates only).
export const PLATE_LOADED = {
  leg_press: 0, leg_press_calf: 0, hip_thrust: 20, glute_trainer: 0, rdl: 20, standing_calf: 0,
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
  // Lighter sessions after time off are planned, not a stall.
  const r = h.slice(-n - 1);
  if (r.some((p, i) => i && p.date && r[i - 1].date && daysBetween(r[i - 1].date, p.date) >= 21)) return false;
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
export function weightPlateau({ weights, foodLog, today, targetKcal, days = 21, isFull = null }) {
  const slope = slopePerDay(weights || [], today, days);
  if (slope == null) return null;
  const perWeek = slope * 7;
  const end = addDays(today, -1);
  let logged = 0, kcal = 0;
  for (let i = 0; i < 14; i++) {
    const d = addDays(end, -i);
    const es = (foodLog || {})[d] || [];
    if (isFull ? isFull(d) : new Set(es.map((e) => e.meal)).size >= 2) { logged++; kcal += sumEntries(es).kcal; }
  }
  if (logged < 10) return null;
  const avg = kcal / logged;
  const onPlan = avg <= targetKcal * 1.05;
  if (perWeek > -0.1 && onPlan) return { perWeek: +perWeek.toFixed(2), avg: Math.round(avg), logged };
  return null;
}

// ---------- what to lift next ----------
const liftDone = (s) => !isCardioOnly(s) && (s.items || []).some((it) => !it.cardio && doneSets(it).length);

// Your last `n` workouts with this exercise, newest first: [{date, sets, deload}]. before: only sessions up to this date.
export function performances(sessions, exId, { n = 2, skipId = null, before = null, deloads = false } = {}) {
  const out = [];
  for (const s of [...(sessions || [])].sort((a, b) => (a.date === b.date ? ((a.finished || '') < (b.finished || '') ? 1 : -1) : a.date < b.date ? 1 : -1))) {
    if (s.id === skipId || (s.deload && !deloads) || (before && s.date > before)) continue;
    const sets = (s.items || []).filter((x) => x.ex === exId && !x.cardio).flatMap(doneSets);
    if (sets.length) out.push({ date: s.date, sets, deload: !!s.deload });
    if (out.length === n) break;
  }
  return out;
}
export function lastLiftDate(sessions, { skipId = null, before = null } = {}) {
  return (sessions || []).filter((s) => s.id !== skipId && (!before || s.date <= before) && liftDone(s)).reduce((m, s) => (s.date > m ? s.date : m), '') || null;
}

// Time off. A rule of thumb, not a study result (UNCERTAIN): strength holds for a few weeks, but joints and
// soreness say start lighter. Whole gym break: 2 weeks -> 10%, 4 weeks -> 20%. One exercise: 3 and 5 weeks.
export function comebackCut({ today, lastAny, lastEx }) {
  const any = lastAny ? daysBetween(lastAny, today) : 0;
  const ex = lastEx ? daysBetween(lastEx, today) : 0;
  const cut = any >= 28 || ex >= 35 ? 0.2 : any >= 14 || ex >= 21 ? 0.1 : 0;
  return { cut, days: any >= 14 ? any : ex };
}

// Weight after a cut, on a weight the machine really has: the pin at or below it, else a whole step.
export function lighter(w, cut, slot) {
  const want = w * (1 - cut);
  if (slot.stack?.length) return [...slot.stack].reverse().find((x) => x <= want + 1e-9) ?? slot.stack[0];
  const inc = slot.inc || 2.5;
  // Steps counted down from the last weight, so odd machine numbers (29, 36) stay on their own grid.
  return Math.max(+(w - Math.ceil((w - want) / inc - 1e-9) * inc).toFixed(2), Math.min(inc, w));
}

const topSets = (sets) => { const w = Math.max(...sets.map((s) => +s.w || 0)); return { w, reps: sets.filter((s) => (+s.w || 0) === w).map((s) => +s.reps || 0) }; };

/**
 * Next weight and reps for one exercise.
 * slot: {sets, lo, hi, inc, stack}. perfs: performances(), newest first. -> {w, reps, note, up?, down?}
 */
export function nextSet(slot, { perfs = [], timed = false, deload = false, today, lastAny = null } = {}) {
  const last = perfs[0];
  if (!last) return timed ? suggestTimed(slot, null) : suggestNext(slot, null);
  const { cut, days } = comebackCut({ today, lastAny, lastEx: last.date });
  const top = topSets(last.sets);
  if (cut) {
    const pct = Math.round(cut * 100);
    if (timed) return { w: null, reps: Math.max(5, Math.round((Math.min(...last.sets.map((s) => +s.reps || 0)) * (1 - cut)) / 5) * 5), note: `${days} days since your last one: hold a bit shorter and build back up.`, down: true };
    const w = lighter(top.w, cut, slot);
    if (top.w > 0) return { w, reps: slot.lo, note: `${days} days since your last one: start with ${w} kg instead of ${top.w} and build back up (rule of thumb: about ${pct}% less).`, down: true };
  }
  if (deload) {
    if (timed) return { w: null, reps: Math.min(...last.sets.map((s) => +s.reps || 0)), note: 'Lighter week: same hold, half the sets.' };
    return { w: top.w, reps: slot.lo, note: 'Lighter week: same weight, half the sets, stop well before it gets hard.' };
  }
  if (timed) return suggestTimed(slot, last.sets);
  const prev = perfs[1] && topSets(perfs[1].sets);
  if (top.w > 0 && prev && prev.w === top.w && [...top.reps, ...prev.reps].every((r) => r < slot.lo)) {
    const w = lighter(top.w, 0.1, slot);
    if (w < top.w) return { w, reps: slot.lo, note: `Under ${slot.lo} reps two workouts in a row at ${top.w} kg: drop to ${w} kg and build back up.`, down: true };
  }
  return suggestNext(slot, last.sets);
}

// ---------- lighter (deload) weeks ----------
export const BREAK_DAYS = 14; // a gap this long is rest already: the block starts over
const monday = (d) => addDays(d, -((new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7));

// Finished weeks with at least one lifting workout since the block started. 0 after a long break.
export function trainedWeeks(sessions, program, today) {
  const p = program || {};
  const from = p.deloadUntil && p.deloadUntil < today ? addDays(p.deloadUntil, 1) : p.blockStart || '';
  const dates = (sessions || []).filter((s) => s.date >= from && s.date <= today && !s.deload && liftDone(s)).map((s) => s.date).sort();
  if (!dates.length || daysBetween(dates[dates.length - 1], today) >= BREAK_DAYS) return 0;
  let start = 0;
  for (let i = 1; i < dates.length; i++) if (daysBetween(dates[i - 1], dates[i]) >= BREAK_DAYS) start = i;
  const now = monday(today);
  return new Set(dates.slice(start).map(monday).filter((m) => m < now)).size;
}
