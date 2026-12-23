import { get, update } from './store.js';
import { trendSeries, ymd, addDays } from './calc.js';
import { targets, currentKg, weeklyRateKg, recalcStatus, applyRecalc } from './targets.js';
import { esc, n0, n1, delegate, lineChart, toast, field } from './ui.js';
import { prettyDate } from './food.js';
import { plateauHtml, mountGym } from './gymtools.js';
import { goalCard, mountGoal } from './goal.js';

let range = 90;

function upsert(list, date, v) {
  const out = list.filter((x) => x.date !== date);
  out.push({ date, v });
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function weightWarnings() {
  const st = get();
  const r = weeklyRateKg();
  const kg = currentKg();
  if (r == null || kg == null) return [];
  const pct = (-r / kg) * 100;
  if (pct > 1) return [`You're losing ${n1(-r)} kg/week (${n1(pct)}% of body weight), faster than the 1% cap. Eat a bit more to protect muscle.`];
  return [];
}

export function targetsCard({ full = false } = {}) {
  const tg = targets();
  if (!tg) return '';
  const rc = recalcStatus();
  return `<section class="card"><h2>Daily targets</h2>
    <div class="nutrow"><div><b>${n0(tg.kcal)}</b><small>kcal</small></div><div><b>${tg.protein}+</b><small>protein g</small></div><div><b>${tg.carbs}</b><small>carbs g</small></div><div><b>${tg.fat}</b><small>fat g</small></div></div>
    <p class="small muted">Maintenance ${n0(tg.tdee)} kcal (${tg.source === 'trend' ? 'from your weight trend' : 'Mifflin-St Jeor × activity'}) − ${n0(tg.deficit)} kcal for ${n1(tg.ratePct)}%/week (≈${n1(tg.lossKgWk)} kg). Protein ${tg.protein}-${tg.proteinMax} g.${tg.floored ? ' Calories held at your resting energy as a floor.' : ''}</p>
    ${full || rc?.due ? `<div class="recalc">${rc?.ok ? `<p class="small">${rc.due ? '<b>2-week check-in.</b> ' : ''}Last ${rc.days} logged days: you ate ${n0(rc.avgIntake)} kcal/day and weight moved ${rc.kgPerWeek > 0 ? '+' : ''}${n1(rc.kgPerWeek)} kg/week, so your real maintenance is about <b>${n0(rc.tdee)} kcal</b>${rc.clamped ? ' (limited to ±25% of the formula)' : ''}.</p><button class="btn sm primary" data-act="recalc" data-v="${rc.tdee}">Use ${n0(rc.tdee)} kcal maintenance</button>` : `<p class="small muted">${rc?.due ? '2-week check-in: not enough data yet. ' : 'Trend-based recalculation: '}${esc(rc?.reason || '')}</p>`}
    ${tg.source === 'trend' ? '<button class="btn sm ghost" data-act="formula">Back to formula</button>' : ''}</div>` : ''}
  </section>`;
}

export const targetsActions = (rerender) => ({
  recalc: (b) => { applyRecalc(+b.dataset.v, 'trend'); toast('Targets updated.'); rerender(); },
  formula: () => { update((s) => { s.tdee = { value: null, source: 'formula', date: ymd() }; }); rerender(); },
});

export function renderProgress(params, rerender) {
  const st = get();
  const end = ymd();
  const from = range ? addDays(end, -range) : '0000';
  const wt = trendSeries(st.weights, end).filter((p) => p.date >= from);
  const ws = trendSeries(st.waists, end, 0.25).filter((p) => p.date >= from);
  const kg = currentKg();
  const r = weeklyRateKg();
  const goal = st.profile?.goalKg;
  const html = `<header class="top"><h1>Progress</h1></header>
  <section class="card">
    <h2>Log</h2>
    <div class="grid3">
      ${field('Date', `<input type="date" class="d" value="${end}" max="${end}">`)}
      ${field('Weight kg', '<input type="number" inputmode="decimal" step="0.1" class="w" placeholder="e.g. 109.4">')}
      ${field('Waist cm', '<input type="number" inputmode="decimal" step="0.5" class="wa" placeholder="optional">')}
    </div>
    <button class="btn primary" data-act="log">Save</button>
    <p class="small muted">Weigh in the morning after the toilet, before eating. Waist: at the belly button, relaxed, once a week.</p>
  </section>
  <div class="row gap link-row"><a class="card cta grow" href="#/review"><span>📅 Weekly review</span><span>›</span></a><a class="card cta grow" href="#/photos"><span>📸 Photos</span><span>›</span></a></div>
  <a class="card cta" href="#/diary"><span>📝 Diary</span><span>›</span></a>
  ${weightWarnings().map((w) => `<p class="card banner warn small">${esc(w)}</p>`).join('')}
  ${plateauHtml()}
  <section class="card">
    <div class="row between"><h2>Weight</h2><div class="chips">${[[30, '30d'], [90, '90d'], [0, 'All']].map(([v, l]) => `<button class="chip ${range === v ? 'on' : ''}" data-act="range" data-v="${v}">${l}</button>`).join('')}</div></div>
    <div class="stats"><div><b>${kg ? n1(kg) : '–'}</b><small>trend kg</small></div><div><b>${r == null ? '–' : (r > 0 ? '+' : '') + n1(r)}</b><small>kg / week</small></div><div><b>${kg && goal ? n1(kg - goal) : '–'}</b><small>kg to ${goal ?? '?'}</small></div></div>
    ${lineChart(wt, { unit: ' kg', goal })}
    <p class="small muted">Dots = scale readings. Line = smoothed trend (daily ups and downs from water and salt are normal).</p>
  </section>
  ${goalCard({ full: true })}
  <section class="card"><h2>Waist</h2>${lineChart(ws, { unit: ' cm' })}</section>
  ${targetsCard({ full: true })}
  <section class="card"><h2>Recent entries</h2>
    ${[...st.weights].reverse().slice(0, 10).map((w) => `<div class="row between li"><span>${prettyDate(w.date)}</span><span>${n1(w.v)} kg ${(st.waists.find((x) => x.date === w.date) || {}).v ? `· ${n1(st.waists.find((x) => x.date === w.date).v)} cm` : ''}</span><button class="btn icon ghost sm" data-act="del" data-d="${w.date}" aria-label="Delete">✕</button></div>`).join('') || '<p class="muted small">None yet.</p>'}
  </section>`;
  const mount = (root) => { mountLog(root); mountGoal(root); mountGym(root, rerender); delegate(root, {
    log: () => {
      const d = root.querySelector('.d').value || end;
      const w = parseFloat(root.querySelector('.w').value);
      const wa = parseFloat(root.querySelector('.wa').value);
      if (!(w > 30 && w < 300) && !(wa > 40 && wa < 250)) return toast('Enter a weight or waist.');
      update((s) => {
        if (w > 30 && w < 300) s.weights = upsert(s.weights, d, w);
        if (wa > 40 && wa < 250) s.waists = upsert(s.waists, d, wa);
      });
      toast('Saved.'); rerender();
    },
    range: (b) => { range = +b.dataset.v; rerender(); },
    del: (b) => { if (!confirm('Delete this entry?')) return; update((s) => { s.weights = s.weights.filter((x) => x.date !== b.dataset.d); s.waists = s.waists.filter((x) => x.date !== b.dataset.d); }); rerender(); },
    ...targetsActions(rerender),
  }); };
  // Home-screen "Log weight" shortcut lands here with ?focus=1: open the keyboard on the weight box.
  const mountLog = (root) => {
    if (!params?.focus) return;
    history.replaceState(null, '', '#/progress');
    const w = root.querySelector('.w'); w.focus(); w.scrollIntoView({ block: 'center' });
  };
  return { html, mount };
}
