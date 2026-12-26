// Gym tools UI: plate calculator, estimated-1RM chart, plateau banners (train, session, progress).
import { get, update } from './store.js';
import { ymd, addDays } from './calc.js';
import { maintNear } from './plancore.js';
import { exById } from './data.js';
import { targets, dayFull } from './targets.js';
import { esc, n0, n1, sheet, toast, lineChart } from './ui.js';
import { PLATE_SETS, PLATE_LOADED, platesPerSide, e1rmHistory, liftStalled, stalledLifts, EARLY_DELOAD_AT, weightPlateau } from './gymcore.js';

const gym = () => ({ plates: PLATE_SETS, base: {}, ...(get().gym || {}) });
const baseFor = (exId) => gym().base[exId] ?? PLATE_LOADED[exId] ?? 20;

// One extra line under each exercise in a workout.
export function exToolsHtml(exId, ii) {
  const h = e1rmHistory(get().sessions, exId);
  const best = h.length ? Math.max(...h.map((p) => p.e1rm)) : null;
  const stalled = liftStalled(h);
  return `<div class="ex-tools">
    ${best ? `<button class="chip" data-gym="e1rm" data-ex="${esc(exId)}">📈 Est. 1RM ${n0(best)} kg</button>` : ''}
    ${exId in PLATE_LOADED ? `<button class="chip" data-gym="plates" data-ex="${esc(exId)}" data-i="${ii}">🧮 Plates</button>` : ''}
    ${stalled ? `<button class="chip warn" data-gym="e1rm" data-ex="${esc(exId)}">⏸ Stalled 3 sessions</button>` : ''}
  </div>`;
}

// Train screen: plateau banner + plate calculator button.
export function trainToolsHtml() {
  const st = get();
  const stalled = stalledLifts(st.sessions, ymd());
  const inDeload = st.program?.deloadUntil && st.program.deloadUntil >= ymd();
  let banner = '';
  if (stalled.length && !inDeload) {
    const names = stalled.map((id) => esc(exById(id)?.name || id)).join(', ');
    banner = stalled.length >= EARLY_DELOAD_AT
      ? `<div class="card banner warn"><b>${stalled.length} lifts have stalled</b><p class="small">${names}. When several lifts stop moving at once, recovery is usually the limit. Take the deload week now (same weights, half the sets), then build back up.</p><button class="btn sm primary" data-act="deload">Start deload week</button></div>`
      : `<div class="card banner"><b>Stalled: ${names}</b><p class="small">No new best in 3 sessions. Pick one: drop the weight ~10% and build back up over 2-3 weeks, swap to an alternative (⇄ in the workout), or stay put a week while you check sleep and protein.</p></div>`;
  }
  return `${banner}<div class="row gap tools"><button class="btn sm" data-gym="plates">🧮 Plate calculator</button></div>`;
}

// Progress screen: weight plateau card.
export function plateauHtml() {
  const st = get();
  const tg = targets();
  if (!tg || maintNear(st.maint, addDays(ymd(), -21), ymd()).length) return ''; // a flat trend is the point of a maintenance week
  const p = weightPlateau({ weights: st.weights, foodLog: st.foodLog, today: ymd(), targetKcal: tg.kcal, isFull: dayFull });
  if (!p) return '';
  return `<section class="card banner warn"><b>Weight trend flat for 3 weeks</b>
    <p class="small">Trend ${p.perWeek > 0 ? '+' : ''}${n1(p.perWeek)} kg/week while you logged ${p.logged} of the last 14 days at ${n0(p.avg)} kcal average (target ${n0(tg.kcal)}). First check for unlogged drinks, cooking oil and sauces. If the log is honest, pick one:</p>
    <div class="row gap wrap">${tg.floored ? '' : '<button class="btn sm primary" data-gym="cut100">Lower target by 100 kcal</button>'}<a class="btn sm" href="#/train">Add a 20-30 min cardio session</a></div>
    ${tg.floored ? '<p class="small muted">Your target is already at the safety floor, so the app won\'t lower it further. Add activity instead.</p>' : ''}
  </section>`;
}

// One listener per screen for every data-gym button (the screen's own delegate ignores them).
export function mountGym(root, rerender) {
  root._gymAbort?.abort();
  const ac = new AbortController(); root._gymAbort = ac;
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-gym]');
    if (!b || !root.contains(b)) return;
    e.preventDefault();
    const act = b.dataset.gym;
    if (act === 'plates') {
      let kg = '';
      const a = location.hash.includes('edit=1') ? get().edit : get().active;
      if (a && b.dataset.i != null) {
        const sets = a.items[+b.dataset.i]?.sets || [];
        kg = (sets.find((s) => !s.done && +s.w > 0) || sets.find((s) => +s.w > 0))?.w || '';
      }
      openPlates(b.dataset.ex || null, kg);
    } else if (act === 'e1rm') openE1rm(b.dataset.ex);
    else if (act === 'cut100') {
      const tg = targets();
      update((s) => { s.tdee = { value: tg.tdee - 100, source: 'trend', date: ymd() }; });
      toast(`Target lowered to ${n0(targets().kcal)} kcal. The 2-week check-in keeps adjusting it.`, 4500);
      rerender();
    }
  }, { signal: ac.signal });
}

function openPlates(exId, kg) {
  const g = gym();
  let base = exId ? baseFor(exId) : 20;
  const name = exId ? exById(exId)?.name : null;
  sheet(`<h2>🧮 Plate calculator</h2>${name ? `<p class="small muted">${esc(name)}</p>` : ''}
    <div class="grid2">
      <label class="field"><span>Total weight kg</span><input type="number" inputmode="decimal" step="0.5" class="pt" value="${esc(kg)}" placeholder="e.g. 60"></label>
      <label class="field"><span>Bar / sled kg</span><input type="number" inputmode="decimal" step="0.5" class="pb" value="${base}"></label>
    </div>
    <p class="small muted">Leg press: use 0 if you log plates only, or your machine's sled weight if you log the total.</p>
    <div class="plate-out"></div>
    <p class="small"><b>Plates at your gym</b> (tap to turn off)</p>
    <div class="chips wrap">${[...new Set([...PLATE_SETS, ...g.plates])].sort((a, b) => b - a).map((p) => `<button class="chip ${g.plates.includes(p) ? 'on' : ''}" data-p="${p}">${p}</button>`).join('')}</div>`,
  (el) => {
    const pt = el.querySelector('.pt'), pb = el.querySelector('.pb'), out = el.querySelector('.plate-out');
    const draw = () => {
      const total = parseFloat(pt.value), b = parseFloat(pb.value) || 0;
      const plates = gym().plates;
      if (!(total > 0)) { out.innerHTML = '<p class="muted small">Enter the total weight.</p>'; return; }
      if (total < b) { out.innerHTML = `<p class="warn small">That's less than the bar/sled (${b} kg).</p>`; return; }
      const r = platesPerSide(total, b, plates);
      const viz = r.side.map((p) => `<i class="plate" style="height:${28 + p * 2.2}px">${p}</i>`).join('');
      out.innerHTML = `<div class="plate-viz"><span class="bar-end"></span>${viz || '<span class="muted small">no plates</span>'}</div>
        <p><b>Each side:</b> ${r.side.length ? r.side.join(' + ') + ` = ${r.perSide} kg` : 'nothing'}</p>
        ${r.exact ? '' : `<p class="small warn">Can't make ${total} kg exactly with these plates. Closest below: ${r.total} kg.</p>`}`;
    };
    pt.oninput = draw;
    pb.oninput = () => { draw(); if (exId) update((s) => { s.gym = { ...gym(), base: { ...gym().base, [exId]: parseFloat(pb.value) || 0 } }; }); };
    el.querySelector('.chips').onclick = (e) => {
      const c = e.target.closest('[data-p]'); if (!c) return;
      const p = +c.dataset.p;
      const cur = gym().plates;
      const next = cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p].sort((a, b2) => b2 - a);
      update((s) => { s.gym = { ...gym(), plates: next }; });
      c.classList.toggle('on', next.includes(p)); draw();
    };
    draw();
  });
}

function openE1rm(exId) {
  const h = e1rmHistory(get().sessions, exId);
  const ex = exById(exId);
  const stalled = liftStalled(h);
  const series = h.map((p) => ({ date: p.date, raw: p.e1rm, trend: p.e1rm }));
  sheet(`<h2>📈 ${esc(ex?.name || exId)}</h2>
    ${h.length >= 2 ? lineChart(series, { unit: ' kg' }) : '<p class="muted small">Log two or more sessions to see a trend.</p>'}
    ${stalled ? '<p class="small warn"><b>Stalled:</b> no new best in the last 3 sessions. Drop ~10% and build back up, swap the exercise, or check sleep and protein. If 3+ lifts stall together, take the deload week.</p>' : ''}
    <div class="e1-list">${[...h].reverse().slice(0, 10).map((p) => `<div class="row between li"><span>${esc(p.date)}${p.deload ? ' <small class="muted">deload</small>' : ''}</span><b>${n1(p.e1rm)} kg</b></div>`).join('')}</div>
    <p class="small muted">Estimated 1-rep max from your best set each session (Epley: weight × (1 + reps/30)). It's for tracking progress, not a target: no need to test a real 1RM.</p>`);
}
