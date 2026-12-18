// Game layer engine. Pure: no DOM, no storage. Unit-tested in tests/rpg.test.mjs.
// Everything is derived from the logs, so editing or restoring data keeps XP consistent.
// Rules (research doc): reward logging, workouts, PRs and protein; never reward eating less;
// weekly (not daily) streaks with shields; no XP is ever taken away.
import { addDays, epley, parseYmd, trendSeries, ymd } from './calc.js';

export const XP = {
  log: 10, // 2+ meals logged
  protein: 15, // protein minimum reached
  onTarget: 10, // calories within ±10% of target (only when 2+ meals logged; never for eating under)
  weigh: 5,
  workout: 40, // first workout of the day
  workout2: 20, // a second session the same day
  cardio: 10, // 20+ cardio minutes in a session
  pr: 20, // each new estimated-1RM best, max 3 per session
  weekBase: 50, // a held week
  weekPerStreak: 10, // + per week of streak, up to 5
};
export const PR_CAP = 3;
export const ON_TARGET_BAND = 0.1;
export const SHIELD_EVERY = 4; // earn one shield per 4 held weeks
export const SHIELD_MAX = 2;

// XP needed to go from level L to L+1.
export const xpForLevel = (L) => 200 + 50 * (L - 1);

export function levelFromXp(xp) {
  let L = 1, need = xpForLevel(1), rest = xp;
  while (rest >= need) { rest -= need; L += 1; need = xpForLevel(L); }
  return { level: L, into: rest, need };
}

// Original ranks: a covert serpent-cell theme.
export const RANKS = [
  [1, 'Neophyte'], [3, 'Initiate of the Coil'], [5, 'Infiltrator'], [8, 'Shadow Operative'], [11, 'Serpent Agent'],
  [14, 'Cell Leader'], [18, 'Coil Captain'], [22, 'Hydra Warden'], [26, 'Hydra Lord'], [30, 'The Many-Headed'],
];
export function rankFor(level, ranks = RANKS) {
  const list = ranks && ranks.length ? [...ranks].sort((a, b) => a[0] - b[0]) : RANKS;
  let r = list[0];
  for (const x of list) if (level >= x[0]) r = x;
  const i = list.indexOf(r);
  return { name: r[1], minLevel: r[0], next: list[i + 1] || null };
}

// Monday of the week containing date.
export function weekStart(d) {
  const dow = (parseYmd(d).getDay() + 6) % 7;
  return addDays(d, -dow);
}

export function weeklyGoal(days = 4) {
  return { workouts: Math.max(2, (days || 4) - 1), logDays: 4 };
}

function dayStats(entries) {
  const t = { kcal: 0, p: 0, meals: new Set() };
  for (const e of entries || []) { t.kcal += e.kcal || 0; t.p += e.p || 0; t.meals.add(e.meal); }
  return { kcal: t.kcal, p: t.p, meals: t.meals.size };
}

// st: app state. targetFor(date) -> {kcal, protein}. ranks: [[minLevel, name]] (theme). Returns the full game picture.
export function computeRpg(st, { today = ymd(), targetFor, ranks = RANKS }) {
  const start = st.profile?.startDate || today;
  const days = {}; // date -> {xp, items:[[label, xp]]}
  const add = (d, key, xp, extra = null) => {
    if (d > today) return;
    (days[d] ||= { xp: 0, items: [] });
    days[d].xp += xp; days[d].items.push([key, xp, extra]);
  };
  const rec = { workouts: 0, prs: 0, cardioMin: 0, logDays: 0, proteinDays: 0, weighIns: 0, onTargetDays: 0, bestProteinRun: 0 };
  const logDaySet = new Set(), proteinDaySet = new Set();

  // food
  for (const d of Object.keys(st.foodLog || {}).sort()) {
    if (d > today) continue;
    const s = dayStats(st.foodLog[d]);
    if (s.meals >= 2) { add(d, 'log', XP.log); rec.logDays++; logDaySet.add(d); }
    const tg = targetFor(d);
    if (!tg) continue;
    if (s.p >= tg.protein) { add(d, 'protein', XP.protein); rec.proteinDays++; proteinDaySet.add(d); }
    if (s.meals >= 2 && s.kcal >= tg.kcal * (1 - ON_TARGET_BAND) && s.kcal <= tg.kcal * (1 + ON_TARGET_BAND)) { add(d, 'onTarget', XP.onTarget); rec.onTargetDays++; }
  }
  // longest protein run
  let run = 0, prev = null;
  for (const d of [...proteinDaySet].sort()) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    rec.bestProteinRun = Math.max(rec.bestProteinRun, run);
    prev = d;
  }

  // weigh-ins
  for (const w of st.weights || []) if (w.date <= today) { add(w.date, 'weigh', XP.weigh); rec.weighIns++; }

  // workouts, in order; PR = beats every earlier estimated 1RM for that exercise
  const best = {};
  const perDay = {};
  const workoutDays = {};
  const sessions = [...(st.sessions || [])].sort((a, b) => ((a.finished || a.date) < (b.finished || b.date) ? -1 : 1));
  for (const s of sessions) {
    const done = (s.items || []).some((it) => (it.cardio ? it.done : (it.sets || []).some((x) => x.done)));
    if (!done) continue;
    perDay[s.date] = (perDay[s.date] || 0) + 1;
    workoutDays[s.date] = true;
    rec.workouts++;
    add(s.date, perDay[s.date] === 1 ? 'workout' : 'workout2', perDay[s.date] === 1 ? XP.workout : XP.workout2, s.name);
    let prs = 0, cardio = 0;
    for (const it of s.items || []) {
      if (it.cardio) { if (it.done) cardio += +it.min || 0; continue; }
      const top = Math.max(0, ...(it.sets || []).filter((x) => x.done).map((x) => epley(+x.w || 0, +x.reps || 0)));
      if (top <= 0) continue;
      if (best[it.ex] > 0 && top > best[it.ex] + 1e-9) { prs++; rec.prs++; }
      best[it.ex] = Math.max(best[it.ex] || 0, top);
    }
    rec.cardioMin += cardio;
    if (cardio >= 20) add(s.date, 'cardio', XP.cardio, cardio);
    const paid = Math.min(prs, PR_CAP);
    if (paid) add(s.date, 'pr', XP.pr * paid, paid);
  }

  // weekly streaks: Monday-Sunday, completed weeks only
  const goal = weeklyGoal(st.program?.days);
  const paused = new Set(st.rpg?.pausedWeeks || []);
  const weeks = [];
  let streak = 0, bestStreak = 0, shields = 1, held = 0;
  const curWeek = weekStart(today);
  const countIn = (set, ws) => { let n = 0; for (let i = 0; i < 7; i++) if (set.has(addDays(ws, i))) n++; return n; };
  const workoutsIn = (ws) => { let n = 0; for (let i = 0; i < 7; i++) n += perDay[addDays(ws, i)] || 0; return n; };
  for (let ws = weekStart(start); ws <= curWeek; ws = addDays(ws, 7)) {
    const w = { start: ws, workouts: workoutsIn(ws), logDays: countIn(logDaySet, ws), current: ws === curWeek, paused: paused.has(ws) };
    w.held = w.workouts >= goal.workouts && w.logDays >= goal.logDays;
    if (w.current) {
      if (w.held && !w.paused) { w.status = 'held'; }
      else w.status = w.paused ? 'paused' : 'open';
    } else if (w.paused) w.status = 'paused';
    else if (!w.held && ws === weekStart(start)) w.status = 'warmup'; // partial first week never breaks anything
    else if (w.held) w.status = 'held';
    else if (shields > 0) { w.status = 'shielded'; shields--; }
    else { w.status = 'missed'; streak = 0; }
    if (w.status === 'held') {
      streak++; held++;
      bestStreak = Math.max(bestStreak, streak);
      if (held % SHIELD_EVERY === 0) shields = Math.min(SHIELD_MAX, shields + 1);
      w.bonus = XP.weekBase + XP.weekPerStreak * Math.min(streak, 5);
      add(addDays(ws, 6) > today ? today : addDays(ws, 6), 'week', w.bonus, streak);
    }
    weeks.push(w);
  }

  const total = Object.values(days).reduce((a, d) => a + d.xp, 0);
  const lv = levelFromXp(total);
  const rank = rankFor(lv.level, ranks);

  // weight lost on the smoothed trend since the start
  const tr = trendSeries(st.weights || [], today);
  const startKg = tr.length ? tr[0].trend : null;
  const nowKg = tr.length ? tr[tr.length - 1].trend : null;
  const lostKg = startKg != null ? Math.max(0, +(startKg - nowKg).toFixed(1)) : 0;
  const goalKg = st.profile?.goalKg;

  const badges = BADGES.map((b) => ({ ...b, got: b.test({ rec, bestStreak, lostKg, nowKg, goalKg }) }));
  const thisWeek = weeks[weeks.length - 1] || { workouts: 0, logDays: 0, status: 'open' };
  return { total, ...lv, rank, days, rec, weeks, streak, bestStreak, shields, goal, thisWeek, lostKg, badges, workoutDays };
}

export const BADGES = [
  { id: 'op1', icon: '🗡', name: 'First Op', desc: 'Finish your first workout', test: ({ rec }) => rec.workouts >= 1 },
  { id: 'op10', icon: '🗡', name: 'Ten Ops', desc: '10 workouts', test: ({ rec }) => rec.workouts >= 10 },
  { id: 'op50', icon: '⚔', name: 'Veteran', desc: '50 workouts', test: ({ rec }) => rec.workouts >= 50 },
  { id: 'op100', icon: '⚔', name: 'Hundred Ops', desc: '100 workouts', test: ({ rec }) => rec.workouts >= 100 },
  { id: 'pr1', icon: '💥', name: 'First Strike', desc: 'First new best lift', test: ({ rec }) => rec.prs >= 1 },
  { id: 'pr10', icon: '💥', name: 'Ten Strikes', desc: '10 new best lifts', test: ({ rec }) => rec.prs >= 10 },
  { id: 'pr25', icon: '💥', name: 'Relentless', desc: '25 new best lifts', test: ({ rec }) => rec.prs >= 25 },
  { id: 'log7', icon: '📜', name: 'Quartermaster', desc: '7 days logged', test: ({ rec }) => rec.logDays >= 7 },
  { id: 'log30', icon: '📜', name: 'Supply Master', desc: '30 days logged', test: ({ rec }) => rec.logDays >= 30 },
  { id: 'log100', icon: '📜', name: 'Ledger Keeper', desc: '100 days logged', test: ({ rec }) => rec.logDays >= 100 },
  { id: 'prot7', icon: '🥩', name: 'Iron Rations', desc: 'Protein minimum 7 days in a row', test: ({ rec }) => rec.bestProteinRun >= 7 },
  { id: 'prot30', icon: '🥩', name: 'Well Supplied', desc: 'Protein minimum on 30 days', test: ({ rec }) => rec.proteinDays >= 30 },
  { id: 'wk4', icon: '🐍', name: 'Coiled', desc: '4-week streak', test: ({ bestStreak }) => bestStreak >= 4 },
  { id: 'wk12', icon: '🐍', name: 'Unbroken Coil', desc: '12-week streak', test: ({ bestStreak }) => bestStreak >= 12 },
  { id: 'cardio10h', icon: '🫀', name: 'Long March', desc: '10 hours of cardio', test: ({ rec }) => rec.cardioMin >= 600 },
  { id: 'kg5', icon: '⚖', name: 'Shed the Skin', desc: '5 kg down on the trend', test: ({ lostKg }) => lostKg >= 5 },
  { id: 'kg10', icon: '⚖', name: 'Second Skin', desc: '10 kg down on the trend', test: ({ lostKg }) => lostKg >= 10 },
  { id: 'kg20', icon: '⚖', name: 'Third Skin', desc: '20 kg down on the trend', test: ({ lostKg }) => lostKg >= 20 },
  { id: 'goal', icon: '🏆', name: 'Mission Complete', desc: 'Trend reaches your goal weight', test: ({ nowKg, goalKg }) => nowKg != null && goalKg != null && nowKg <= goalKg },
];

