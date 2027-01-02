// Weekly review: pure numbers + rule-based suggestions + the AI-review prompt. No DOM (unit-tested).
import { addDays, epley, parseYmd, sumEntries, trendSeries, ymd, daysBetween } from './calc.js';
import { cardioGoalFor, isCardioOnly } from './cardiocore.js';
import { flaggedSummary } from './flags.js';
import { backOn, entriesBetween, restAdjusted, restAdjustedMinutes, restDates } from './diarycore.js';

export const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function mondayOf(d) {
  const dow = (parseYmd(d).getDay() + 6) % 7;
  return addDays(d, -dow);
}

// Tracking officially starts on a Monday: the saved setting, else the first Monday on/after the profile start.
export function trackStartOf(st) {
  if (st.trackStart) return mondayOf(st.trackStart) === st.trackStart ? st.trackStart : addDays(mondayOf(st.trackStart), 7);
  const d = st.profile?.startDate;
  if (!d) return null;
  return mondayOf(d) === d ? d : addDays(mondayOf(d), 7);
}

// The review is a Monday-morning report on the previous Mon-Sun. Null until the first full tracked week ends.
export function defaultWeek(today = ymd(), trackStart = null) {
  const last = addDays(mondayOf(today), -7);
  return trackStart && last < trackStart ? null : last;
}

export const firstReviewDay = (trackStart) => (trackStart ? addDays(trackStart, 7) : null);

const trendAt = (series, d) => {
  let v = null;
  for (const p of series) { if (p.date > d) break; v = p.trend; }
  return v;
};

// isFull(date): was that day fully logged (js/daycore.js)? st: app state. ws: Monday 'YYYY-MM-DD'. targetFor(date) -> {kcal, protein}. lossKgWk: planned loss per week.
export function weekStats(st, ws, { today = ymd(), targetFor, lossKgWk = null, workoutGoal = 3, mealPhotos = 0, lastProgressPhoto = null, stalled = [], weightFlat = null, foodById = null, isFull = null, waterUntil = null, maint = false } = {}) {
  const we = addDays(ws, 6);
  const days = DOW.map((name, i) => {
    const date = addDays(ws, i);
    const entries = st.foodLog?.[date] || [];
    const t = sumEntries(entries);
    const meals = new Set(entries.map((e) => e.meal)).size;
    const tg = targetFor(date);
    return { date, name, entries, ...t, meals, full: isFull ? isFull(date) : meals >= 2, future: date > today, target: tg };
  });
  const full = days.filter((d) => d.full);
  const avg = (k) => (full.length ? Math.round(full.reduce((a, d) => a + d[k], 0) / full.length) : null);
  const tgKcal = full.length ? Math.round(full.reduce((a, d) => a + d.target.kcal, 0) / full.length) : targetFor(we).kcal;
  const tgProtein = targetFor(we).protein;
  const proteinDays = full.filter((d) => d.p >= d.target.protein).length;

  // weight: smoothed trend at the end of this week vs the end of last week
  const series = trendSeries(st.weights || [], we < today ? we : today);
  const endKg = trendAt(series, we);
  const startKg = trendAt(series, addDays(ws, -1));
  const weighIns = (st.weights || []).filter((w) => w.date >= ws && w.date <= we).length;
  const change = endKg != null && startKg != null ? +(endKg - startKg).toFixed(2) : null;
  const waistNow = [...(st.waists || [])].filter((w) => w.date <= we).pop() || null;
  const waistPrev = [...(st.waists || [])].filter((w) => w.date < ws).pop() || null;
  const waistChange = waistNow && waistPrev && waistNow.date >= ws ? +(waistNow.v - waistPrev.v).toFixed(1) : null;

  // training
  const doneSession = (s) => (s.items || []).some((it) => (it.cardio ? it.done : (it.sets || []).some((x) => x.done)));
  const sessions = (st.sessions || []).filter(doneSession);
  const week = sessions.filter((s) => s.date >= ws && s.date <= we);
  let cardioMin = 0;
  for (const s of week) for (const it of s.items || []) if (it.cardio && it.done) cardioMin += +it.min || 0;
  for (const s of week) for (const c of s.cardio || []) cardioMin += +c.min || 0;
  const best = {};
  for (const s of sessions.filter((x) => x.date < ws)) for (const it of s.items || []) for (const x of it.sets || []) if (x.done) best[it.ex] = Math.max(best[it.ex] || 0, epley(+x.w || 0, +x.reps || 0));
  const prs = [];
  for (const s of [...week].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    for (const it of s.items || []) {
      if (it.cardio) continue;
      const top = Math.max(0, ...(it.sets || []).filter((x) => x.done).map((x) => epley(+x.w || 0, +x.reps || 0)));
      if (top > 0 && best[it.ex] && top > best[it.ex] + 0.01) prs.push(it.ex);
      if (top > 0) best[it.ex] = Math.max(best[it.ex] || 0, top);
    }
  }

  // diary: rest days (doctor's orders, illness...) lower this week's training goals instead of counting as misses
  const rest = restDates(st.diary, ws, we).length;
  const planCardio = cardioGoalFor(st.cardioGoal, ws);

  const out = {
    diary: entriesBetween(st.diary, ws, we), restDays: rest, restBack: rest ? backOn(st.diary, addDays(we, 1)) : null, planWorkouts: workoutGoal, planCardio,
    ws, we, days, logged: full.length, avgKcal: avg('kcal'), avgP: avg('p'), avgC: avg('c'), avgF: avg('f'),
    tgKcal, tgProtein, proteinDays, startKg, endKg, change, weighIns, lossKgWk, waistNow, waistChange,
    workouts: week.filter((s) => !isCardioOnly(s)).length, workoutGoal: restAdjusted(workoutGoal, rest), cardioMin, cardioGoal: restAdjustedMinutes(planCardio, rest), prs: [...new Set(prs)], mealPhotos, lastProgressPhoto, stalled, weightFlat,
    complete: we < today, maint, early: !!waterUntil && we < waterUntil,
    flagged: foodById ? flaggedSummary(days.filter((d) => !d.future).flatMap((d) => d.entries), foodById) : null,
  };
  out.suggestions = suggestions(out, today);
  return out;
}

export function suggestions(w, today = ymd()) {
  const s = [];
  const add = (tone, text) => s.push({ tone, text });
  if (w.logged < 4) add('tip', `Only ${w.logged} day${w.logged === 1 ? '' : 's'} looked fully logged, so the averages below are rough. Aim for 5+ logged days; rough logs still count, and "Done logging" on the Food screen marks a day complete.`);
  else {
    const diff = w.avgKcal - w.tgKcal;
    if (diff > w.tgKcal * 0.1) add('warn', `Average ${w.avgKcal} kcal is ${diff} above target. Find the one or two habits adding the most (drinks, fried snacks, sauces, late snacks) and trim those first.`);
    else if (diff < -w.tgKcal * 0.15) add('tip', `Average ${w.avgKcal} kcal is ${-diff} below target. Eating far under plan usually backfires (hunger, lost muscle, rebound). Eat up to target.`);
    else add('good', `Average ${w.avgKcal} kcal vs ${w.tgKcal} target: on plan.`);
    if (w.proteinDays < Math.ceil(w.logged * 0.7)) add('tip', `Protein minimum hit on ${w.proteinDays} of ${w.logged} days. Add one protein item to the meal that is usually lowest (eggs, chicken breast, tempe, tofu, whey).`);
    else add('good', `Protein minimum hit on ${w.proteinDays} of ${w.logged} days.`);
  }
  const fl = w.flagged;
  if (fl && fl.total > 0 && fl.top.length) {
    const pct = Math.round(fl.lowShare * 100);
    const t = fl.top[0];
    if (fl.lowShare >= 0.15) add('tip', `Low-value foods were ${fl.low} kcal this week (${pct}% of what you logged). Biggest: ${t.name} (${t.count}x, ${t.kcal} kcal). Swap: ${t.swap}`);
    else if (fl.low > 0) add('good', `Low-value foods were only ${pct}% of your calories this week.`);
  }
  if (w.weighIns < 3) add('tip', `${w.weighIns} weigh-in${w.weighIns === 1 ? '' : 's'} this week. 3+ mornings make the trend reliable.`);
  else if (w.maint) add('good', `Maintenance week: trend ${w.change > 0 ? '+' : ''}${(w.change ?? 0).toFixed(1)} kg. Up to about a kilo more is food and water, not fat.`);
  else if (w.change != null && w.endKg) {
    const pct = (-w.change / w.endKg) * 100;
    if (pct > 1 && w.early) add('tip', `Trend dropped ${(-w.change).toFixed(1)} kg. In the first weeks most of that is water, so don't change your calories because of it.`);
    else if (pct > 1) add('warn', `Trend dropped ${(-w.change).toFixed(1)} kg (${pct.toFixed(1)}% of body weight), faster than the 1%/week cap. Add about 150-200 kcal (mostly carbs around training) to protect muscle.`);
    else if (w.change >= 0 && w.logged >= 4 && w.avgKcal <= w.tgKcal * 1.05) add('tip', `Trend didn't drop this week while intake was on plan. One flat week is often water (salt, hard training, sleep). If it is flat again next week, first check for unlogged items (drinks, cooking oil, sauces) before eating less.`);
    else if (w.change < 0) add('good', `Trend down ${(-w.change).toFixed(1)} kg${w.lossKgWk ? ` (plan: about ${w.lossKgWk} kg/week)` : ''}.`);
  }
  if (w.restDays) {
    const n = `${w.restDays} rest day${w.restDays === 1 ? '' : 's'} in your diary`;
    add('good', w.workoutGoal ? `${n}, so this week's goal was ${w.workoutGoal} workout${w.workoutGoal === 1 ? '' : 's'} instead of ${w.planWorkouts}. Missed sessions on those days don't count against you.` : `${n}, so no workouts were expected this week.`);
    if (w.restBack && w.restBack > today) add('tip', `Rest continues into next week. Back to training on ${parseYmd(w.restBack).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}.`);
  }
  if (w.workouts < w.workoutGoal) add('tip', `${w.workouts} of ${w.workoutGoal} planned workouts. Put next week's sessions in your calendar now, and a short session beats a skipped one.`);
  else if (w.workouts || !w.restDays) add('good', `${w.workouts} workout${w.workouts === 1 ? '' : 's'} done${w.prs.length ? `, ${w.prs.length} new best lift${w.prs.length > 1 ? 's' : ''}` : ''}.`);
  if (w.cardioGoal) {
    if (w.cardioMin >= w.cardioGoal) add('good', `Cardio ${w.cardioMin} of ${w.cardioGoal} min: goal hit.`);
    else if (w.complete) add('tip', `Cardio ${w.cardioMin} of ${w.cardioGoal} min. Spread it out: e.g. ${Math.ceil(w.cardioGoal / 35)} sessions of 35 min on the elliptical or bike.`);
  }
  if (w.weightFlat) add('warn', `Plateau: weight trend flat for 3 weeks (${w.weightFlat.perWeek > 0 ? '+' : ''}${w.weightFlat.perWeek} kg/week) on ${w.weightFlat.avg} kcal average. Check for unlogged items first, then lower the target by 100 kcal or add a cardio session (Progress screen).`);
  if (w.stalled?.length >= 3) add('warn', `${w.stalled.length} lifts stalled (${w.stalled.join(', ')}). Take a lighter week if you feel worn down, then build back up.`);
  else if (w.stalled?.length) add('tip', `Stalled lift${w.stalled.length > 1 ? 's' : ''}: ${w.stalled.join(', ')}. Drop ~10% and build back up, or swap the exercise.`);
  if (!w.mealPhotos) add('tip', 'No meal photos this week. Snap each meal next week (📷 on the Food screen) to get an AI review of what you actually ate.');
  if (!w.lastProgressPhoto || daysBetween(w.lastProgressPhoto, today) >= 28) add('tip', 'Time for progress photos (front, side, back). Monthly photos show changes the scale misses.');
  return s;
}

export function aiPrompt() {
  return `I'm attaching a PDF with one week of my food diary and workouts from my fitness app. Page 1 has my stats, daily targets and the week's averages. If there is a diary section on page 1, use it to explain unusual days (illness, travel, rest days) before judging them. The next page is my training. Each page after that is one day: what I logged (household portions; grams are estimates) and photos of my meals, labelled by meal and time.

Please review my week like a practical nutrition and strength coach:
1. Compare the photos with what I logged. Flag meals where the logged portion or calories look too low or too high, and give your own estimate as a range.
2. Estimate my real average daily calories and protein for the week and compare them with my targets.
3. Name the 3 habits that help or hurt my fat-loss goal the most (for example drinks, fried food, sauces, late snacks, protein spread across the day).
4. Suggest 3-5 specific, realistic swaps using foods I already eat in Jakarta (Indonesian, Western, Japanese, Korean, Chinese, Indian), with the approximate calories saved or protein added.
5. Review my training page: sets and reps per lift, sets per muscle, cardio minutes, and the changes the app made for next week. Say which changes you agree with and name at most 3 specific adjustments (exercise, sets, reps or weight), each with a reason. Respect any limits or rest days in my notes and diary.
6. Give me one focus for next week.

Keep it short and practical. Don't change my calorie targets and don't give medical advice; just say if something looks worth raising with a doctor or dietitian.`;
}
