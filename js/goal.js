// "This week's target" and goal-date card (Today: compact, Progress: full).
import { get } from './store.js';
import { ymd, addDays, parseYmd, MAX_RATE_PCT } from './calc.js';
import { weeklyRateKg, targets, dietTargets } from './targets.js';
import { shiftForMaint, maintEnd, maintNear } from './plancore.js';
import { goalPlan, pctNeeded } from './goalcore.js';
import { n1, bar } from './ui.js';

const sd = (d) => parseYmd(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const md = (d) => parseYmd(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const my = (d) => parseYmd(d).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const signed = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + n1(Math.abs(x));

export function plan() {
  const st = get();
  // When calories are held at resting energy (floor), the real deficit is smaller than the chosen rate.
  const tg = dietTargets();
  let profile = st.profile;
  if (tg?.floored) profile = { ...profile, ratePct: tg.realPct };
  const g = goalPlan({ weights: st.weights, profile, today: ymd(), kgPerWeek: maintNear(st.maint, addDays(ymd(), -21), ymd()).length ? null : weeklyRateKg(), capPct: tg?.maxPct });
  if (!g) return null;
  // Planned maintenance weeks push the projected dates back.
  const shift = (d) => shiftForMaint(st.maint, ymd(), d);
  return { ...g, planDate: shift(g.planDate), capDate: shift(g.capDate), nextMilestone: g.nextMilestone && { ...g.nextMilestone, date: shift(g.nextMilestone.date) }, maint: targets()?.maint || null, floored: !!tg?.floored };
}

// Why the fastest date is what it is: the 1% cap, or the calorie floor when that bites first.
const capText = (g) => (g.capPct < MAX_RATE_PCT ? `${g.capPct.toFixed(2)}% a week, because calories never go below your resting energy` : `${MAX_RATE_PCT}%/week cap`);

export function goalCard({ full = false } = {}) {
  const g = plan();
  if (!g?.goal) return '';
  if (g.reached) {
    return `<section class="card goal"><h2>Goal reached</h2><p>Your trend is ${n1(g.now)} kg, at or under your ${g.goal} kg goal. Set a new goal under More › Profile, or switch to maintenance (rate 0).</p></section>`;
  }
  const lost = Math.max(0, -g.weekSoFar);
  const week = g.maint ? `<div class="goal-week"><p><b>Maintenance week until ${sd(maintEnd(g.maint))}</b></p><p class="small muted">Goal: hold steady. A rise of up to about a kilo is food and water, not fat.</p></div>` : `<div class="goal-week">
      <div class="row between"><span><b>This week: ${signed(-g.weekLoss)} kg</b> <small class="muted">→ ${n1(g.weekTarget)} kg by ${sd(g.sun)}</small></span></div>
      ${bar(lost, g.weekLoss, { cls: 'goalbar' })}
      <small class="muted">So far (trend): ${signed(g.weekSoFar)} kg since Monday's ${n1(g.startTrend)} kg.</small>
    </div>`;
  const goalLine = g.planDate == null ? `<p class="goal-date"><b>Maintenance mode</b> <small class="muted">(weight loss rate is 0%. ${n1(g.toGo)} kg to your ${g.goal} kg goal)</small></p>` : `<p class="goal-date"><b>${g.goal} kg by about ${my(g.planDate)}</b> <small class="muted">(${n1(g.toGo)} kg to go, ~${Math.round(g.planWeeks)} weeks at ${n1(g.pct)}%/week)</small></p>`;
  if (!full) {
    return `<a class="card goal" href="#/progress"><h2>Weight target</h2>${week}${goalLine}</a>`;
  }
  const pace = g.kgPerWeek == null
    ? '<li>Your own pace: needs 4+ weigh-ins over at least a week.</li>'
    : g.paceDate
      ? `<li>At your actual pace (${signed(g.kgPerWeek)} kg/week, last 3 weeks): about <b>${md(g.paceDate)}</b>.</li>`
      : `<li>Your trend isn't going down yet (${signed(g.kgPerWeek)} kg/week), so there's no date from your own pace.</li>`;
  const html = `<section class="card goal"><h2>Weight target</h2>
    ${week}
    ${goalLine}
    <ul class="small goal-list">
      ${g.pct > 0 ? `<li>Plan: ${n1(g.pct)}% of your weight per week, so the weekly target shrinks as you get lighter (${n1(g.weekLoss)} kg now).${g.floored ? ' Calories are held at your resting energy, so the plan uses the smaller deficit that allows.' : ''}</li>` : ''}
      ${pace}
      ${g.capDate ? `<li>Fastest the app allows (${capText(g)}): about ${md(g.capDate)}.</li>` : ''}
      ${g.nextMilestone ? `<li>Next checkpoint: <b>${g.nextMilestone.kg} kg</b> around ${md(g.nextMilestone.date)}.</li>` : ''}
    </ul>
    <div class="row gap wrap goal-what"><label class="inline small">Want ${g.goal} kg by <input type="month" class="goal-by" min="${ymd().slice(0, 7)}"></label></div>
    <p class="small goal-what-out" aria-live="polite"></p>
    <p class="small muted">These dates are projections, not promises. Weight loss usually slows over time and water can hide progress for a week or two. The weekly target uses your smoothed trend, not one scale reading.</p>
  </section>`;
  return html;
}

// Progress screen: wire up the "Want it by" month picker.
export function mountGoal(root) {
  const inp = root.querySelector('.goal-by');
  if (!inp) return;
  inp.onchange = () => {
    const g = plan();
    const out = root.querySelector('.goal-what-out');
    if (!g || !inp.value) { out.textContent = ''; return; }
    const [y, m] = inp.value.split('-').map(Number);
    const end = ymd(new Date(y, m, 0)); // last day of that month
    const need = pctNeeded(g.now, g.goal, ymd(), end);
    if (need == null) { out.textContent = 'Pick a month in the future.'; return; }
    const kgWk = (g.now * need) / 100;
    out.textContent = need > g.capPct
      ? `That needs ${n1(need)}% a week (${n1(kgWk)} kg/week now), more than the app allows (${capText(g)}).${g.capDate ? ` The earliest it will plan for is about ${md(g.capDate)}.` : ''}`
      : `That needs ${n1(need)}% a week (${n1(kgWk)} kg/week now). To plan for it, set "Weight loss per week" to ${n1(need)} under More › Profile.`;
  };
}

