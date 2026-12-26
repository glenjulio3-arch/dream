// Game layer engine. Pure: no DOM, no storage. Unit-tested in tests/rpg.test.mjs.
// Everything is derived from the logs, so editing or restoring data keeps XP consistent.
// Rules (research doc): reward logging, workouts, PRs and protein; never reward eating less;
// weekly (not daily) streaks with shields; no XP is ever taken away.
import { addDays, epley, parseYmd, trendSeries, ymd } from './calc.js';
import { cardioGoalFor, OLD_MARCH_MIN, isCardioOnly } from './cardiocore.js';
import { hash, OP_XP, OPS_ALL_XP, SALVAGE_XP, SECTOR_XP, SECTORS, opsForWeek, dropRarity, pickDrop, sectorPlan, STAT_POINTS, STATS, statLevel, itemById } from './gear.js';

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
  sweep: 15, // all four daily food/weigh missions done
};
export const WORKOUT_XP_PER_WEEK = 6; // sessions past this in one week earn nothing (no reward for over-training)
// 66-day campaign (habit-formation framing used by apps like LifeReset): active day = 2+ meals logged or a workout.
export const CAMPAIGN = [[7, 50], [21, 100], [40, 150], [66, 300]];
export const PR_CAP = 3;
export const ON_TARGET_BAND = 0.1;
export const SHIELD_EVERY = 4; // earn one shield per 4 held weeks
export const SHIELD_MAX = 2;

// XP needed to go from level L to L+1. Fast start (about 5 levels in the first week of normal use),
// then a gently rising curve: ~L10 in 3 weeks, ~L20 in 3 months, ~L30 in 9 months at ~600 XP/week.
export const xpForLevel = (L) => Math.round(30 + 20 * L + 1.5 * L * L);

// Supply cache: a variable bonus on active days. Seeded by the date, so it can't be re-rolled.
export function cacheFor(date) {
  const h = hash('cache:' + date);
  const r = (h % 1000) / 1000;
  if (r < 0.03) return 100; // rare
  if (r < 0.10) return 50;
  if (r < 0.20) return 25;
  if (r < 0.32) return 15;
  return 0;
}

export function levelFromXp(xp) {
  let L = 1, need = xpForLevel(1), rest = xp;
  while (rest >= need) { rest -= need; L += 1; need = xpForLevel(L); }
  return { level: L, into: rest, need };
}

// Original ranks: a covert serpent-cell theme.
export const RANKS = [
  [1, 'Neophyte'], [2, 'Recruit'], [4, 'Initiate of the Coil'], [6, 'Infiltrator'], [8, 'Shadow Operative'],
  [10, 'Serpent Agent'], [13, 'Saboteur'], [16, 'Cell Leader'], [20, 'Coil Captain'], [25, 'Venom Marshal'],
  [30, 'Hydra Warden'], [35, 'Hydra Lord'], [40, 'Shadow Regent'], [50, 'The Many-Headed'],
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

// Training days per week that applied in the week starting `ws`. Changing the plan later never rewrites past weeks.
export function planDaysFor(st, ws) {
  let d = null;
  for (const p of st.planLog || []) if (p.from <= ws) d = p.days;
  return d ?? st.program?.days;
}

// New plan log after changing the days. Fewer days count from this week, more days from next Monday,
// so a change never takes back something already earned this week.
export function logPlanChange(log, oldDays, newDays, today) {
  const ws = weekStart(today);
  const base = log?.length ? [...log] : [{ from: '2000-01-01', days: oldDays }];
  const cur = planDaysFor({ planLog: base }, ws);
  const from = newDays > cur ? addDays(ws, 7) : ws;
  return [...base.filter((p) => p.from < from), { from, days: newDays }];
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
  const rec = { activeDays: 0, workouts: 0, prs: 0, cardioMin: 0, logDays: 0, proteinDays: 0, weighIns: 0, onTargetDays: 0, bestProteinRun: 0 };
  const logDaySet = new Set(), proteinDaySet = new Set(), onTargetSet = new Set(), weighSet = new Set();
  const newExByDay = {}, prByDay = {}, cardioByDay = {}, strSessions = [];

  // food
  for (const d of Object.keys(st.foodLog || {}).sort()) {
    if (d > today) continue;
    const s = dayStats(st.foodLog[d]);
    if (s.meals >= 2) { add(d, 'log', XP.log); rec.logDays++; logDaySet.add(d); }
    const tg = targetFor(d);
    if (!tg) continue;
    if (s.p >= tg.protein) { add(d, 'protein', XP.protein); rec.proteinDays++; proteinDaySet.add(d); }
    if (s.meals >= 2 && s.kcal >= tg.kcal * (1 - ON_TARGET_BAND) && s.kcal <= tg.kcal * (1 + ON_TARGET_BAND)) { add(d, 'onTarget', XP.onTarget); rec.onTargetDays++; onTargetSet.add(d); }
  }
  // longest protein run
  let run = 0, prev = null;
  for (const d of [...proteinDaySet].sort()) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    rec.bestProteinRun = Math.max(rec.bestProteinRun, run);
    prev = d;
  }

  // weigh-ins
  for (const w of st.weights || []) if (w.date <= today) { add(w.date, 'weigh', XP.weigh); rec.weighIns++; weighSet.add(w.date); }

  // workouts, in order; PR = beats every earlier estimated 1RM for that exercise
  const best = {};
  const perDay = {};
  const perWeek = {};
  const workoutDays = {};
  const sessions = [...(st.sessions || [])].sort((a, b) => ((a.finished || a.date) < (b.finished || b.date) ? -1 : 1));
  for (const s of sessions) {
    const done = (s.items || []).some((it) => (it.cardio ? it.done : (it.sets || []).some((x) => x.done)));
    if (!done) continue;
    const cardioOnly = isCardioOnly(s); // separate cardio log: minutes count, it is not a plan workout
    workoutDays[s.date] = true;
    const wk = weekStart(s.date);
    if (!cardioOnly) {
      perDay[s.date] = (perDay[s.date] || 0) + 1;
      rec.workouts++;
      perWeek[wk] = (perWeek[wk] || 0) + 1;
    }
    const paidWorkout = !cardioOnly && perWeek[wk] <= WORKOUT_XP_PER_WEEK;
    if (paidWorkout) add(s.date, perDay[s.date] === 1 ? 'workout' : 'workout2', perDay[s.date] === 1 ? XP.workout : XP.workout2, s.name);
    let prs = 0, cardio = 0;
    for (const it of s.items || []) {
      if (it.cardio) { if (it.done) cardio += +it.min || 0; continue; }
      const top = Math.max(0, ...(it.sets || []).filter((x) => x.done).map((x) => epley(+x.w || 0, +x.reps || 0)));
      if (top <= 0) continue;
      if (!(it.ex in best)) newExByDay[s.date] = (newExByDay[s.date] || 0) + 1;
      if (best[it.ex] > 0 && top > best[it.ex] + 1e-9) { prs++; rec.prs++; }
      best[it.ex] = Math.max(best[it.ex] || 0, top);
    }
    for (const it of s.items || []) if (it.cardio && it.done && !(('c:' + it.ex) in best)) { best['c:' + it.ex] = 1; newExByDay[s.date] = (newExByDay[s.date] || 0) + 1; }
    rec.cardioMin += cardio;
    cardioByDay[s.date] = (cardioByDay[s.date] || 0) + cardio;
    if (cardio >= 20) add(s.date, 'cardio', XP.cardio, cardio);
    const paid = Math.min(prs, PR_CAP);
    if (paid) add(s.date, 'pr', XP.pr * paid, paid);
    if (paid) prByDay[s.date] = (prByDay[s.date] || 0) + paid;
    if (paidWorkout && (s.items || []).some((it) => !it.cardio && (it.sets || []).some((x) => x.done))) strSessions.push({ date: s.date, prs: paid });
  }

  // clean sweep, supply caches and the 66-day campaign
  const active = [...new Set([...logDaySet, ...Object.keys(workoutDays)])].filter((d) => d <= today && d >= start).sort();
  const sweepSet = new Set();
  for (const d of Object.keys(days).sort()) {
    const ks = new Set(days[d].items.map((x) => x[0]));
    if (['log', 'protein', 'onTarget', 'weigh'].every((k) => ks.has(k))) { add(d, 'sweep', XP.sweep); sweepSet.add(d); }
  }
  for (const d of active) { const c = cacheFor(d); if (c) add(d, 'cache', c, c >= 100 ? 'rare' : null); }
  CAMPAIGN.forEach(([n, xp]) => { if (active.length >= n) add(active[n - 1], 'campaign', xp, n); });
  rec.activeDays = active.length;

  // weekly streaks: Monday-Sunday, completed weeks only
  const goalFor = (ws) => weeklyGoal(planDaysFor(st, ws));
  const paused = new Set(st.rpg?.pausedWeeks || []);
  const weeks = [];
  let streak = 0, bestStreak = 0, shields = 1, held = 0;
  const curWeek = weekStart(today);
  const countIn = (set, ws) => { let n = 0; for (let i = 0; i < 7; i++) if (set.has(addDays(ws, i))) n++; return n; };
  const workoutsIn = (ws) => { let n = 0; for (let i = 0; i < 7; i++) n += perDay[addDays(ws, i)] || 0; return n; };
  for (let ws = weekStart(start); ws <= curWeek; ws = addDays(ws, 7)) {
    const w = { start: ws, workouts: workoutsIn(ws), logDays: countIn(logDaySet, ws), current: ws === curWeek, paused: paused.has(ws) };
    const goal = goalFor(ws);
    w.held = w.workouts >= goal.workouts && w.logDays >= goal.logDays;
    if (w.current) {
      w.status = w.held ? 'held' : w.paused ? 'paused' : 'open';
    } else if (w.held) w.status = 'held'; // a paused week you hit anyway still counts
    else if (w.paused) w.status = 'paused';
    else if (ws === weekStart(start)) w.status = 'warmup'; // partial first week never breaks anything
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

  // weekly operations: per-day counts each op adds up
  const fromSet = (set) => (d) => (set.has(d) ? 1 : 0);
  const counters = {
    newEx: (d) => newExByDay[d] || 0, prs: (d) => prByDay[d] || 0, cardio: (d) => cardioByDay[d] || 0, workouts: (d) => perDay[d] || 0,
    protein: fromSet(proteinDaySet), log: fromSet(logDaySet), onTarget: fromSet(onTargetSet), sweep: fromSet(sweepSet), weigh: fromSet(weighSet),
  };
  const swaps = st.rpg?.opSwaps || {};
  const opWeeks = [];
  const drops = []; // {date, seed, bonus} in order; resolved into items below
  for (let ws = weekStart(start); ws <= curWeek; ws = addDays(ws, 7)) {
    const list = opsForWeek(ws, swaps[ws] ?? null).map((op) => {
      const g = { ...goalFor(ws), cardio: cardioGoalFor(st.cardioGoal, ws) ?? OLD_MARCH_MIN };
      const need = op.need(g);
      let got = 0, doneOn = null;
      for (let i = 0; i < 7; i++) {
        const d = addDays(ws, i);
        if (d > today || d < start) continue;
        got += counters[op.key](d);
        if (!doneOn && got >= need) doneOn = d;
      }
      return { id: op.id, text: op.text(g), unit: op.unit || '', need, got: Math.min(got, need), doneOn };
    });
    const done = list.filter((o) => o.doneOn).sort((a, b) => (a.doneOn < b.doneOn ? -1 : 1));
    done.forEach((o, i) => {
      add(o.doneOn, 'op', OP_XP, o.id);
      drops.push({ date: o.doneOn, seed: ws + ':' + o.id, bonus: i === 2, src: 'op' });
    });
    if (done.length === 3) add(done[2].doneOn, 'opsAll', OPS_ALL_XP);
    opWeeks.push({ start: ws, ops: list, swapped: swaps[ws] ?? null, done: done.length });
  }

  // worlds liberated: every 5 kg down on the smoothed trend
  const tr = trendSeries(st.weights || [], today);
  const sec = sectorPlan(tr, st.profile?.goalKg);
  sec.freed.forEach((d, i) => { add(d, 'sector', SECTOR_XP, i); drops.push({ date: d, relic: SECTORS[i][1], src: 'sector', sector: i }); });

  // loot: resolved in date order so "favour what you don't own" is stable
  const owned = new Set();
  const loot = [];
  drops.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  for (const dr of drops) {
    if (dr.relic) { owned.add(dr.relic); loot.push({ date: dr.date, item: dr.relic, src: 'sector', sector: dr.sector }); continue; }
    const rarity = dropRarity(dr.seed, dr.bonus);
    const it = pickDrop(dr.seed, rarity, owned);
    if (it) { owned.add(it.id); loot.push({ date: dr.date, item: it.id, src: 'op', bonus: dr.bonus }); }
    else { add(dr.date, 'salvage', SALVAGE_XP, rarity); loot.push({ date: dr.date, item: null, rarity, src: 'op' }); }
  }

  // character stats (never go down: built from totals that only grow)
  const P = STAT_POINTS;
  let endPts = 0;
  for (const m of Object.values(cardioByDay)) endPts += Math.floor(Math.min(m, P.end.dayCapMin) / 5) * P.end.per5min;
  const opsDone = opWeeks.reduce((a, w) => a + w.done, 0);
  const pts = {
    str: strSessions.reduce((a, x) => a + P.str.session + P.str.pr * x.prs, 0),
    end: endPts,
    dis: rec.logDays * P.dis.logDay + weighSet.size * P.dis.weighIn + weeks.filter((w) => w.status === 'held').length * P.dis.heldWeek + opsDone * P.dis.op,
    cun: rec.onTargetDays * P.cun.onTarget + rec.proteinDays * P.cun.protein,
  };
  const stats = STATS.map(([id, name, desc]) => ({ id, name, desc, points: pts[id], ...statLevel(pts[id]) }));

  const total = Object.values(days).reduce((a, d) => a + d.xp, 0);
  const lv = levelFromXp(total);
  const rank = rankFor(lv.level, ranks);

  // weight lost on the smoothed trend since the start
  const startKg = tr.length ? tr[0].trend : null;
  const nowKg = tr.length ? tr[tr.length - 1].trend : null;
  const lostKg = startKg != null ? Math.max(0, +(startKg - nowKg).toFixed(1)) : 0;
  const goalKg = st.profile?.goalKg;

  const badges = BADGES.map((b) => ({ ...b, got: b.test({ rec, bestStreak, lostKg, nowKg, goalKg }) }));
  const goal = goalFor(curWeek);
  const thisWeek = weeks[weeks.length - 1] || { workouts: 0, logDays: 0, status: 'open' };
  const equip = {};
  for (const l of loot) if (l.item) equip[itemById(l.item).slot] = equip[itemById(l.item).slot] || null;
  const ownedIds = [...owned];
  for (const [slot, id] of Object.entries(st.rpg?.equip || {})) if (owned.has(id) && itemById(id)?.slot === slot) equip[slot] = id;
  for (const slot of Object.keys(equip)) if (!equip[slot]) equip[slot] = bestOwned(ownedIds, slot);
  const opsWeek = opWeeks[opWeeks.length - 1] || null;
  return { total, ...lv, rank, days, rec, weeks, streak, bestStreak, shields, goal, thisWeek, lostKg, badges, workoutDays, opWeeks, opsWeek, loot, owned: ownedIds, equip, sectors: sec, stats };
}

const RANK_ORDER = { common: 0, fine: 1, master: 2, artefact: 3 };
function bestOwned(ids, slot) {
  let best = null;
  for (const id of ids) { const it = itemById(id); if (it.slot === slot && (!best || RANK_ORDER[it.rarity] >= RANK_ORDER[itemById(best).rarity])) best = id; }
  return best;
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
  { id: 'c7', icon: '🗓', name: 'First Week', desc: '7 active days', test: ({ rec }) => rec.activeDays >= 7 },
  { id: 'c21', icon: '🗓', name: 'Three Weeks', desc: '21 active days', test: ({ rec }) => rec.activeDays >= 21 },
  { id: 'c40', icon: '🗓', name: 'Forty Days', desc: '40 active days', test: ({ rec }) => rec.activeDays >= 40 },
  { id: 'c66', icon: '🎖', name: 'Campaign Won', desc: '66 active days: the habit is yours', test: ({ rec }) => rec.activeDays >= 66 },
  { id: 'goal', icon: '🏆', name: 'Mission Complete', desc: 'Trend reaches your goal weight', test: ({ nowKg, goalKg }) => nowKg != null && goalKg != null && nowKg <= goalKg },
];

