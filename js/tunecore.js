// Weekly plan tuning, pure (tests/tune.test.mjs): last week's log -> small changes to next week's sets and cardio.
// What the studies support is listed in js/evidence.js. The exact steps here (two good weeks first, +1 set,
// two muscles at a time, the caps) are this app's cautious rules of thumb, not study results.
import { addDays } from './calc.js';

export const AIM_SETS = 10; // weekly sets per muscle where added sets stop (ACSM 2026: 10+ sets a week helped growth)
export const MIN_SETS = 4; // smallest useful weekly dose (Iversen 2021; Pelland 2026 preprint)
export const MAX_SLOT_SETS = 4;
export const MAX_DAY_SETS = 20;
export const MAX_CARDIO_MIN = 35;
export const MUSCLES = ['quads', 'hamstrings', 'glutes', 'calves', 'chest', 'back', 'shoulders', 'rear delts', 'biceps', 'triceps', 'core'];
const TUNED = ['quads', 'hamstrings', 'glutes', 'calves', 'chest', 'back', 'shoulders']; // arms already get half sets from presses and rows

// Muscles that also work hard in an exercise count as half a set (Pelland 2026, "fractional" sets).
// Which muscles those are is this app's own call.
const ISOLATION = new Set(['pec_deck', 'cable_fly', 'lateral_raise', 'cable_lateral', 'face_pull', 'reverse_pec_deck', 'hip_abduction', 'hip_adduction', 'cable_kickback', 'leg_extension', 'seated_leg_curl', 'lying_leg_curl']);
const HELPERS = { chest: ['triceps', 'shoulders'], back: ['biceps', 'rear delts'], shoulders: ['triceps'] };
const HELPERS_EX = { leg_press: ['glutes'], goblet_squat: ['glutes'], split_squat: ['glutes'], walking_lunge: ['quads'], hip_thrust: ['hamstrings'], glute_trainer: ['hamstrings'], glute_bridge: ['hamstrings'], pull_through: ['hamstrings'], rdl: ['glutes'], smith_rdl: ['glutes'], dip_machine: ['chest'], back_extension: ['glutes'] };
export const helpersOf = (ex) => HELPERS_EX[ex.id] || (ISOLATION.has(ex.id) ? [] : HELPERS[ex.muscle] || []);

const addSets = (out, ex, n) => {
  if (!ex || !(n > 0) || ex.kind === 'cardio') return;
  out[ex.muscle] = (out[ex.muscle] || 0) + n;
  for (const m of helpersOf(ex)) out[m] = (out[m] || 0) + n / 2;
};
const r1 = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 10) / 10]));

// Sets really done per muscle in a list of workouts.
export function setsDone(sessions, exOf) {
  const out = {};
  for (const s of sessions) for (const it of s.items || []) if (!it.cardio) addSets(out, exOf(it.ex), (it.sets || []).filter((x) => x.done).length);
  return r1(out);
}

export const slotKey = (d, s) => `${d}:${s}`;
// Sets for one slot after tuning. adj only ever adds to the template, up to the cap.
export const tunedSets = (slot, add = 0) => Math.max(slot.sets, Math.min(MAX_SLOT_SETS, slot.sets + add));
export const tunedMin = (slot, add = 0) => Math.max(slot.min, Math.min(MAX_CARDIO_MIN, slot.min + add));

// Weekly sets per muscle when the plan's days are rotated over `perWeek` workouts.
export function setsPlanned(days, perWeek, exOf, adj = {}) {
  const out = {};
  days.forEach((d, di) => d.slots.forEach((s, si) => { if (!s.cardio) addSets(out, exOf(s.ex), (tunedSets(s, adj[slotKey(di, si)]) * perWeek) / days.length); }));
  return r1(out);
}

// The tuning that applies on `date`: the newest one for this plan that was not switched off.
export function tuneFor(log, style, daysN, date) {
  let out = null;
  for (const t of log || []) if (t.style === style && t.days === daysN && t.from <= date && !t.off && (!out || t.from >= out.from)) out = t;
  return out;
}

/**
 * days: plan days with swaps applied ({name, slots}). prev: the tuning in force so far. w, wPrev: weekStats() for
 * last week and the week before (null = before tracking). sessions: all workouts. stalled: exercise ids.
 * -> {adj, cardio, changes: [{kind, text}], added}
 */
export function tuneWeek({ days, style, daysN, prev = null, w, wPrev = null, sessions = [], stalled = [], exOf }) {
  const adj = { ...(prev?.adj || {}) };
  let cardio = prev?.cardio || 0;
  const changes = [];
  const say = (kind, text) => changes.push({ kind, text });
  const name = (id) => exOf(id)?.name || id;
  const goalMet = (x) => !!x && x.workouts > 0 && x.workouts >= x.workoutGoal && !x.restDays;
  let added = false;

  // What happened in each spot of the plan over the last two weeks.
  const seen = {};
  const from = addDays(w.ws, -7);
  for (const s of sessions) {
    if (s.date < from || s.date > w.we || s.deload || s.dayIdx == null || (s.style || 'mixed') !== style || s.days !== daysN) continue;
    for (const it of s.items || []) if (it.slot != null && !it.cardio) (seen[slotKey(s.dayIdx, it.slot)] ||= []).push({ ex: it.ex, date: s.date, goal: it.goal || null, sets: (it.sets || []).filter((x) => x.done) });
  }
  const latest = (k) => (seen[k] || []).reduce((a, b) => (!a || b.date >= a.date ? b : a), null);

  // 1. Added sets that were skipped last week come off again.
  for (const k of Object.keys(adj)) {
    const [d, i] = k.split(':').map(Number);
    const slot = days[d]?.slots[i];
    if (!slot || slot.cardio) { delete adj[k]; continue; }
    const last = latest(k);
    if (last && last.date >= w.ws && last.goal && last.sets.length && last.sets.length < last.goal) {
      adj[k]--; if (!adj[k]) delete adj[k];
      say('down', `${name(slot.ex)} (${days[d].name}): back to ${tunedSets(slot, adj[k])} sets, because you stopped before the added set.`);
    }
  }

  const perWeek = daysN;
  const kgPct = w.change != null && w.endKg ? (-w.change / w.endKg) * 100 : 0;
  if (w.restDays) say('hold', 'Sets stay the same: last week had rest days. Start easy and build back up.');
  else if (!w.workouts) say('hold', 'Sets stay the same: no weight workouts were logged last week.');
  else if (stalled.length >= 3) {
    for (const k of Object.keys(adj)) { adj[k]--; if (!adj[k]) delete adj[k]; }
    say('down', `${stalled.length} lifts have stalled, so no sets are added and earlier added sets come off. Consider a lighter week (Train screen).`);
  } else if (!goalMet(w)) say('hold', `Sets stay the same: ${w.workouts} of ${w.workoutGoal} workouts. Getting the sessions in comes before adding more.`);
  else if (kgPct > 1 && !w.early) say('hold', 'Sets stay the same: you are losing weight faster than 1% a week, which makes recovery harder.');
  else if (w.logged >= 4 && w.avgKcal < w.tgKcal * 0.85) say('hold', 'Sets stay the same: you ate well under your target, which makes recovery harder.');
  else if (!goalMet(wPrev)) say('hold', 'Sets stay the same: one good week so far. Extra sets start after two in a row.');
  else if (prev?.added && prev.from === w.ws) say('hold', 'Sets stay the same: last week already had extra sets, so this week is for getting used to them.');
  else {
    const vol = setsPlanned(days, perWeek, exOf, adj);
    const low = TUNED.filter((m) => (vol[m] || 0) < AIM_SETS).sort((a, b) => (vol[a] || 0) - (vol[b] || 0));
    let n = 0;
    for (const m of low) {
      if (n >= 2) break;
      const opts = [];
      days.forEach((d, di) => {
        const total = d.slots.reduce((a, s, si) => a + (s.cardio ? 0 : tunedSets(s, adj[slotKey(di, si)])), 0);
        if (total >= MAX_DAY_SETS) return;
        d.slots.forEach((s, si) => {
          const k = slotKey(di, si), last = latest(k);
          if (s.cardio || exOf(s.ex)?.muscle !== m || tunedSets(s, adj[k]) >= MAX_SLOT_SETS || stalled.includes(s.ex)) return;
          // Only where the planned work was finished with good reps, on the exercise that is in the plan now.
          if (!last || last.ex !== s.ex || last.sets.length < tunedSets(s, adj[k]) || last.sets.some((x) => (+x.reps || 0) < s.lo)) return;
          opts.push({ k, s, d, total });
        });
      });
      const o = opts.sort((a, b) => a.total - b.total)[0];
      if (!o) continue;
      adj[o.k] = (adj[o.k] || 0) + 1; n++; added = true;
      say('up', `${name(o.s.ex)} (${o.d.name}): ${tunedSets(o.s, adj[o.k])} sets instead of ${tunedSets(o.s, adj[o.k] - 1)}. Your plan has ${vol[m]} ${m} sets a week; 10 or more is better for growth.`);
    }
    if (!n) say('hold', low.length ? 'Sets stay the same: finish every planned set at the low end of its rep range first.' : 'Sets stay the same: every main muscle already gets about 10 sets a week.');
  }

  // 2. Cardio: lengthen the sessions in the plan only when the workouts happened but the minutes fell short.
  if (w.cardioGoal && goalMet(w) && w.cardioMin < w.cardioGoal && days.some((d) => d.slots.some((s) => s.cardio && tunedMin(s, cardio) < MAX_CARDIO_MIN))) {
    cardio += 5;
    say('up', `Cardio after weights: 5 minutes longer (${w.cardioMin} of ${w.cardioGoal} min last week). The rest can be separate sessions.`);
  }
  return { adj, cardio, changes, added };
}
