// Week budget (#/week): where the week stands, planned bigger days, and planned maintenance weeks.
import { get, update, uid } from './store.js';
import { ymd, addDays, sumEntries, daysBetween } from './calc.js';
import { weekStart } from './rpgcore.js';
import { dayTargets, targets, dietTargets, dayFull } from './targets.js';
import { weekBudget, spreadCuts, slowdownKg, maintEnd, maintNear } from './plancore.js';
import { dayEntries, prettyDate } from './food.js';
import { esc, n0, delegate, toast, field, bar } from './ui.js';

const MAX_EXTRA = 1000, AHEAD = 14, WEEKS_AHEAD = 40;
const wd = (d) => prettyDate(d);
const weekDays = (d) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(d), i));

// How a bigger day would be paid for, given the plans that already exist.
function planFor(date, extra) {
  const today = ymd();
  const days = weekDays(date).filter((d) => d >= today && d !== date);
  return { days: days.length, ...spreadCuts({ extra, days, room: (d) => { const t = dayTargets(d); return t.kcal - Math.min(t.floor, t.kcal); } }) };
}
function planText(p, date) {
  const cuts = Object.entries(p.cuts).sort();
  const parts = [];
  if (cuts.length) parts.push(`Paid for by ${cuts.map(([d, k]) => `${wd(d)} −${n0(k)}`).join(', ')}.`);
  if (p.uncovered > 0) {
    const kg = slowdownKg(p.uncovered);
    parts.push(targets(date).maint ? `${n0(p.uncovered)} kcal can't be moved to other days, so it adds about ${kg.toFixed(2)} kg.`
      : `${cuts.length ? `The other ${n0(p.uncovered)} kcal` : `These ${n0(p.uncovered)} kcal`} can't come off other days: ${p.days ? 'that would go below your resting energy' : 'none are left in that week'}. It only slows your loss by about ${kg.toFixed(2)} kg, once.`);
  }
  return parts.join(' ');
}

export function renderWeek(_p, rerender) {
  const st = get(), today = ymd();
  const days = weekDays(today).map((date) => {
    const log = st.targetLog[date];
    const target = date < today && log ? log.kcal : dayTargets(date).kcal;
    return { date, target, kcal: sumEntries(dayEntries(date)).kcal, full: date < today && dayFull(date) };
  });
  const t0 = dayTargets(today);
  const b = weekBudget(days, { today, floor: t0.floor });
  const sum = b.logged === 0 ? 'No fully logged days yet this week, so there is nothing to compare.'
    : Math.abs(b.diff) <= 0.05 * b.planned ? `On plan: ${n0(b.avg)} kcal a day on average over ${b.logged} logged day${b.logged === 1 ? '' : 's'}.`
      : b.diff > 0 ? `${n0(b.diff)} kcal over plan across ${b.logged} logged day${b.logged === 1 ? '' : 's'}. That slows your loss by about ${slowdownKg(b.diff).toFixed(2)} kg, nothing more.`
        : `${n0(-b.diff)} kcal under plan across ${b.logged} logged day${b.logged === 1 ? '' : 's'}.`;
  const advice = !b.rest || !b.logged ? '' : b.next < b.per - 25 ? `Aim for about <b>${n0(b.next)} kcal</b> a day for the rest of the week if you want to make up some of it. Going lower isn't worth it.`
    : b.next > b.per + 25 ? `You have room: up to about <b>${n0(b.next)} kcal</b> a day for the rest of the week.`
      : b.diff > 0.05 * b.planned ? `Just go back to <b>${n0(b.per)} kcal</b> a day. That is already the lowest sensible level, so don't try to make up for it.` : `Keep to about <b>${n0(b.per)} kcal</b> a day.`;
  const plans = st.plans.filter((p) => weekDays(p.date)[6] >= today).sort((a, c) => (a.date < c.date ? -1 : 1));
  const maint = st.maint.filter((m) => maintEnd(m) >= today).sort((a, c) => (a.from < c.from ? -1 : 1));
  const diet = dietTargets(), hold = diet.tdee;
  const mondays = Array.from({ length: WEEKS_AHEAD }, (_, i) => addDays(weekStart(today), i * 7));
  const row = (d) => {
    const planned = dayTargets(d.date).delta;
    const state = d.date === today ? `${n0(d.kcal)} so far` : d.date > today ? '' : d.full ? n0(d.kcal) : d.kcal ? `${n0(d.kcal)}, incomplete` : 'not logged';
    return `<div class="dayrow ${d.date === today ? 'next' : ''}"><div style="min-width:112px"><b>${esc(wd(d.date))}</b><small class="muted">target ${n0(d.target)}${d.date >= today && planned ? ` (${planned > 0 ? '+' : '−'}${n0(Math.abs(planned))} planned)` : ''}</small></div><div style="flex:1">${d.date <= today ? bar(d.kcal, d.target, { cls: 'kcal' }) : ''}</div><div class="small" style="min-width:84px;text-align:right">${state}</div></div>`;
  };
  const html = `<header class="top"><a class="icon" href="#/food" aria-label="Back">‹</a><h1>Week budget</h1><span></span></header>
  <section class="card"><h2>This week</h2><p>${sum} ${advice}</p>
    ${days.map(row).join('')}
    <p class="small muted">Days that aren't fully logged are left out on both sides.</p></section>
  <section class="card"><h2>Plan a bigger day</h2>
    <p class="small">For a wedding, a buffet or a dinner out. Planned extra counts as on target that day, and the other days of that week give some back where there is room.</p>
    <div class="grid2">${field('Day', `<select class="pd">${Array.from({ length: AHEAD }, (_, i) => addDays(today, i)).map((d) => `<option value="${d}">${esc(wd(d))}</option>`).join('')}</select>`)}
    ${field('Extra kcal', `<input class="px" type="number" inputmode="numeric" min="100" max="${MAX_EXTRA}" step="50" value="500">`)}</div>
    <p class="small pout" aria-live="polite"></p>
    <button class="btn primary" data-act="plan">Plan it</button>
    ${plans.map((p) => `<div class="row between li"><span class="small"><b>${esc(wd(p.date))}: +${n0(p.extra)} kcal</b><br>${Object.entries(p.cuts).sort().map(([d, k]) => `${esc(wd(d))} −${n0(k)}`).join(', ') || 'no days cut'}</span><button class="btn sm ghost" data-act="unplan" data-id="${esc(p.id)}">Remove</button></div>`).join('')}
  </section>
  <section class="card"><h2>Maintenance weeks</h2>
    <p class="small">A planned week or two at about <b>${n0(hold)} kcal</b> a day instead of ${n0(diet.kcal)}. It makes a long diet easier to stick to. It does not speed up fat loss: studies find about the same loss either way, and your goal date moves back by the same number of weeks.</p>
    <p class="small muted">The scale often goes up by up to about a kilo from food and water. That isn't fat, and the app doesn't treat it as a setback. Protein and training stay the same.</p>
    <div class="grid2">${field('Starts on Monday', `<select class="mf">${mondays.map((d) => `<option value="${d}">${esc(new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }))}</option>`).join('')}</select>`)}
    ${field('Length', '<select class="mw"><option value="1">1 week</option><option value="2">2 weeks</option></select>')}</div>
    <button class="btn" data-act="maint">Plan maintenance</button>
    ${maint.map((m) => `<div class="row between li"><span class="small"><b>${m.from <= today ? 'Now' : esc(wd(m.from))}</b> until ${esc(wd(maintEnd(m)))} · ${m.weeks} week${m.weeks === 1 ? '' : 's'}</span><button class="btn sm ghost" data-act="unmaint" data-f="${m.from}">${m.from < today ? 'End now' : 'Remove'}</button></div>`).join('')}
    <p class="small muted">Common choice: one after every 8 to 12 weeks of dieting, or around holidays (a rule of thumb, not a study result).</p>
  </section>`;
  const mount = (root) => {
    const read = () => ({ date: root.querySelector('.pd').value, extra: Math.round(+root.querySelector('.px').value) });
    const others = (date) => st.plans.some((p) => p.date === date);
    const preview = () => {
      const { date, extra } = read();
      root.querySelector('.pout').textContent = !(extra >= 100) ? 'Enter 100 kcal or more.' : extra > MAX_EXTRA ? `Up to ${MAX_EXTRA} kcal can be planned. Eat more if the day needs it, just log it.`
        : others(date) ? 'This day already has a plan. Remove it first.' : `${wd(date)}: ${n0(dayTargets(date).kcal + extra)} kcal. ${planText(planFor(date, extra), date)}`;
    };
    root.querySelector('.pd').onchange = preview;
    root.querySelector('.px').oninput = preview;
    preview();
    delegate(root, {
      plan: () => {
        const { date, extra } = read();
        if (!(extra >= 100 && extra <= MAX_EXTRA) || others(date)) { toast(root.querySelector('.pout').textContent); return; }
        const { cuts } = planFor(date, extra);
        update((s) => { s.plans = [...s.plans.filter((p) => daysBetween(p.date, today) < 60), { id: uid(), date, extra, cuts }]; });
        toast('Planned. Enjoy it.'); rerender();
      },
      unplan: (b2) => { update((s) => { s.plans = s.plans.filter((p) => p.id !== b2.dataset.id); }); rerender(); },
      maint: () => {
        const from = root.querySelector('.mf').value, weeks = +root.querySelector('.mw').value;
        if (maintNear(st.maint, from, addDays(from, weeks * 7 - 1)).length) return toast('There is already a maintenance week in that period.');
        update((s) => { s.maint = [...s.maint, { from, weeks }]; });
        toast('Maintenance planned.'); rerender();
      },
      unmaint: (b2) => {
        const m = st.maint.find((x) => x.from === b2.dataset.f);
        if (!confirm(m.from < today ? 'End the maintenance now and go back to the diet targets?' : 'Remove this maintenance period?')) return;
        update((s) => {
          s.maint = s.maint.filter((x) => x.from !== m.from);
          const done = daysBetween(m.from, today);
          if (done > 0) s.maint.push({ from: m.from, weeks: done / 7 }); // the days already done stay on record
        });
        rerender();
      },
    });
  };
  return { html, mount };
}
