// Weekly cardio goal. Pure (tests/cardio.test.mjs).
// WHO 2020 adult guidance: 150-300 min/week of moderate-intensity aerobic activity. Default goal is
// 150 min (Glen already does ~35 min sessions). The ramp fields (from/to/weeks) allow a build-up plan.
import { addDays, daysBetween } from './calc.js';

export const CARDIO_DEFAULT = { from: 150, to: 150, weeks: 1 };
export const RAMP_EXAMPLE = { from: 90, to: 150, weeks: 6 };

// Heart-rate zone from average HR. Max HR estimated as 220 - age (an ESTIMATE: real max can differ by
// 10+ bpm). Bands: ACSM 10th ed. (2018) %HRmax: light 57-63, moderate 64-76, vigorous 77-95.
export function hrZone(avgHr, age) {
  if (!(avgHr > 40) || !(age > 10)) return null;
  const max = 220 - age;
  const pct = Math.round((avgHr / max) * 100);
  const zone = pct < 57 ? 'very light' : pct < 64 ? 'light' : pct < 77 ? 'moderate' : pct < 96 ? 'vigorous' : 'near max';
  return { pct, max, zone };
}
export const OLD_MARCH_MIN = 60; // the "march" op target before cardio goals existed (keeps old XP stable)

// cfg: {start: 'YYYY-MM-DD' (a Monday), from, to, weeks, fixed: number|null, fixedFrom, prev: older cfg}.
// Changes only apply from the week they were made, so past weeks (and their XP) never change.
export function cardioGoalFor(cfg, ws) {
  if (!cfg?.start) return null;
  if (ws < cfg.start) return cfg.prev ? cardioGoalFor(cfg.prev, ws) : null;
  if (cfg.fixed > 0 && ws >= (cfg.fixedFrom || cfg.start)) return Math.round(cfg.fixed);
  const { from = 90, to = 150, weeks = 6 } = cfg;
  const n = Math.floor(daysBetween(cfg.start, ws) / 7);
  if (weeks <= 1 || n >= weeks - 1) return to;
  return Math.round(from + ((to - from) * n) / (weeks - 1));
}

// Which ramp week this is (1-based), or null when fixed / ramp finished.
export function rampWeek(cfg, ws) {
  if (!cfg?.start || (cfg.fixed > 0 && ws >= (cfg.fixedFrom || cfg.start)) || ws < cfg.start) return null;
  const n = Math.floor(daysBetween(cfg.start, ws) / 7) + 1;
  return n <= (cfg.weeks || 6) ? n : null;
}

const sessionDone = (s) => (s.items || []).some((it) => (it.cardio ? it.done : (it.sets || []).some((x) => x.done)));

// Cardio minutes from finished sessions between ws and ws+6 (inclusive).
export function cardioMinutes(sessions, ws) {
  const we = addDays(ws, 6);
  let m = 0;
  for (const s of sessions || []) {
    if (s.date < ws || s.date > we || !sessionDone(s)) continue;
    for (const it of s.items || []) if (it.cardio && it.done) m += +it.min || 0;
  }
  return m;
}

// A cardio-only log (not one of the plan's workout days): counts minutes, not workouts.
export const isCardioOnly = (s) => s?.kind === 'cardio';
