// Planned bigger days and maintenance weeks. Pure (tests/plan.test.mjs).
import { addDays, daysBetween, KCAL_PER_KG } from './calc.js';

// ---------- a bigger day, paid for by the other days of its week ----------
/**
 * extra: kcal on top of the target on `date`. days: other dates that may give something back.
 * room(date): how far that day can go below its target without passing resting energy.
 * -> {cuts: {date: kcal}, covered, uncovered}. What can't be covered only slows the loss a little.
 */
export function spreadCuts({ extra, days, room }) {
  const left = Object.fromEntries(days.map((d) => [d, Math.max(0, Math.floor(room(d)))]));
  const cuts = {};
  let need = Math.round(extra);
  while (need > 0) {
    const open = days.filter((d) => left[d] > 0);
    if (!open.length) break;
    const share = Math.max(1, Math.floor(need / open.length));
    for (const d of open) {
      const c = Math.min(share, left[d], need);
      cuts[d] = (cuts[d] || 0) + c; left[d] -= c; need -= c;
    }
  }
  return { cuts, covered: Math.round(extra) - need, uncovered: need };
}

// plans: [{id, date, extra, cuts}]. Planned change for one day in kcal.
export function dayDelta(plans, date) {
  let d = 0;
  for (const p of plans || []) d += (p.date === date ? p.extra : 0) - (p.cuts?.[date] || 0);
  return d;
}

export const slowdownKg = (kcal) => kcal / KCAL_PER_KG;

/**
 * Where the week stands. days: 7 of {date, target, kcal, full}. Only fully logged past days count as eaten;
 * past days with gaps are left out on both sides. `next` is what to eat per remaining day.
 */
export function weekBudget(days, { today, floor }) {
  const past = days.filter((d) => d.date < today && d.full);
  const rest = days.filter((d) => d.date >= today);
  const eaten = past.reduce((a, d) => a + d.kcal, 0);
  const planned = past.reduce((a, d) => a + d.target, 0);
  const diff = eaten - planned; // + = over so far
  const restTarget = rest.reduce((a, d) => a + d.target, 0);
  const per = rest.length ? restTarget / rest.length : 0;
  const landing = rest.length ? (restTarget - diff) / rest.length : 0;
  // Over: no catching up below resting energy, and never more than 10% off a day. Under: up to 10% extra is fine.
  const next = rest.length ? Math.round(Math.min(per * 1.1, Math.max(landing, per * 0.9, Math.min(floor, per)))) : null;
  return { logged: past.length, eaten, planned, diff: Math.round(diff), rest: rest.length, per: Math.round(per), next, avg: past.length ? Math.round(eaten / past.length) : null };
}

// ---------- maintenance weeks ----------
export const maintEnd = (m) => addDays(m.from, Math.round(m.weeks * 7) - 1); // weeks can be a fraction when it was ended early
export const maintOn = (list, date) => (list || []).find((m) => m.from <= date && maintEnd(m) >= date) || null;
export const maintNear = (list, from, to) => (list || []).filter((m) => m.from <= to && maintEnd(m) >= from);

// Push a projected date back by the maintenance days between today and it.
export function shiftForMaint(list, today, date) {
  if (!date) return date;
  let out = date;
  for (const m of [...(list || [])].sort((a, b) => (a.from < b.from ? -1 : 1))) {
    const end = maintEnd(m);
    if (end < today || m.from > out) continue;
    out = addDays(out, daysBetween(m.from < today ? today : m.from, end) + 1);
  }
  return out;
}
