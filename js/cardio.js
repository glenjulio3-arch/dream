// Weekly cardio goal card (Today: compact, Train: full) + "Log cardio" for cardio on non-lifting days.
import { get, update, uid } from './store.js';
import { ymd } from './calc.js';
import { weekStart } from './rpgcore.js';
import { exercises } from './data.js';
import { CARDIO_DEFAULT, cardioGoalFor, rampWeek, cardioMinutes, hrZone, targetHr } from './cardiocore.js';
import { esc, n0, bar, sheet, toast, delegate, field } from './ui.js';


// Cardio options: low impact first (heels + knees), high impact last and marked.
const cardioList = () => [...exercises().filter((e) => e.kind === 'cardio')].sort((a, b) => (a.impact === 'high') - (b.impact === 'high'));
export const impactTag = (e) => (e?.impact === 'high' ? '<i class="ft imp-high">High impact</i>' : '<i class="ft imp-low">Low impact</i>');

// "Target 124-147 bpm (moderate)" for this person. All numbers are estimates.
export function targetLine() {
  const p = get().profile || {};
  const t = targetHr(p.age, p.restHr);
  if (!t) return '';
  const how = t.method === 'karvonen' ? `Karvonen: resting ${t.rest}, est. max ${t.max}` : `est. max ${t.max} = 220 − age; add your resting HR in More for a personal range`;
  return `<p class="small hr-target">🎯 Target <b>${t.moderate[0]}-${t.moderate[1]} bpm</b> (moderate) · vigorous ${t.vigorous[0]}-${t.vigorous[1]}<br><span class="muted">${how}. Estimates: real max can differ by 10+ bpm.</span></p>`;
}

// The goal starts the first time the card is shown (this week, 150 min).
function cfg() {
  const st = get();
  if (!st.cardioGoal) update((s) => { s.cardioGoal = { ...CARDIO_DEFAULT, start: weekStart(ymd()), fixed: null }; });
  return get().cardioGoal;
}

export function cardioWeek(today = ymd()) {
  const c = cfg();
  const ws = weekStart(today);
  // Average heart rate this week (sessions where it was entered), weighted by minutes.
  let hm = 0, mm = 0;
  for (const s of get().sessions) if (s.date >= ws && s.date <= today) for (const it of s.items || []) if (it.cardio && it.done && +it.hr > 0) { hm += +it.hr * (+it.min || 0); mm += +it.min || 0; }
  const hr = mm ? Math.round(hm / mm) : null;
  return { goal: cardioGoalFor(c, ws), done: cardioMinutes(get().sessions, ws), ramp: (c.weeks || 1) > 1 ? rampWeek(c, ws) : null, cfg: c, hr, zone: hr ? hrZone(hr, get().profile?.age, get().profile?.restHr) : null };
}

export function cardioCard({ full = false } = {}) {
  if (!get().profile) return '';
  const w = cardioWeek();
  const left = Math.max(0, w.goal - w.done);
  const sub = w.ramp ? `Week ${w.ramp} of ${w.cfg.weeks}: building up to ${w.cfg.to} min` : 'WHO: 150-300 min a week';
  const hrLine = w.zone ? `<p class="small">Avg heart rate ${w.hr} bpm = ${w.zone.pct}% of ${w.zone.of === 'reserve' ? 'heart-rate reserve' : `est. max ${w.zone.max}`} · <b class="hrz hrz-${w.zone.zone.replace(' ', '-')}">${w.zone.zone}</b></p>` : '';
  const head = `<div class="row between"><h2>Cardio this week</h2><span><b>${n0(w.done)}</b><span class="muted"> / ${w.goal} min</span></span></div>
    ${bar(w.done, w.goal, { cls: 'cardiobar' })}
    <p class="small muted">${left ? `${left} min to go · ` : '✓ Goal hit · '}${esc(sub)}</p>${hrLine}`;
  if (!full) return `<a class="card cardio-goal" href="#/train">${head}</a>`;
  return `<section class="card cardio-goal">${head}
    <div class="row gap wrap"><button class="btn sm primary" data-act="logcardio">＋ Log cardio</button><button class="btn sm ghost" data-act="cardiogoal">Change goal</button></div>
    ${targetLine()}
    <p class="small muted">No monitor? Moderate = you can talk but not sing. Pick low-impact options first (heels and knees). On gym days: 5-10 min easy warm-up, then weights, then the cardio block. Cardio in your workout counts automatically.</p>
  </section>`;
}

export const cardioActions = (rerender) => ({
  logcardio: () => openLogCardio(rerender),
  cardiogoal: () => openGoal(rerender),
});

function openLogCardio(rerender) {
  sheet(`<h2>Log cardio</h2>
    <div class="mach">${cardioList().map((e, i) => `<button class="chip ${i ? '' : 'on'} ${e.impact === 'high' ? 'hi' : ''}" data-act="m" data-id="${e.id}">${esc(e.name)}${e.impact === 'high' ? ' ⚠' : ''}</button>`).join('')}</div>
    <p class="small muted">⚠ = high impact (running, jumping): hardest on heels and knees.</p>
    ${targetLine()}
    <div class="grid3">${field('Minutes', '<input type="number" inputmode="numeric" class="cmin" value="35" min="1" max="240">')}${field('Avg HR', '<input type="number" inputmode="numeric" class="chr" placeholder="optional" min="40" max="230">')}${field('Date', `<input type="date" class="cdate" value="${ymd()}" max="${ymd()}">`)}</div>
    <button class="btn primary" data-act="save">Save</button>
    <p class="small muted">For cardio on a non-gym day. It counts toward your cardio goal and Endurance, not toward your workout count.</p>`,
  (el, close) => {
    let ex = cardioList()[0].id;
    delegate(el, {
      m: (b) => { ex = b.dataset.id; el.querySelectorAll('.mach .chip').forEach((c) => c.classList.toggle('on', c === b)); },
      save: () => {
        const min = Math.round(+el.querySelector('.cmin').value || 0);
        const date = el.querySelector('.cdate').value || ymd();
        const hr = Math.round(+el.querySelector('.chr').value || 0);
        if (hr && !(hr >= 40 && hr <= 230)) return toast('Heart rate should be 40-230 bpm, or leave it empty.');
        if (!(min > 0 && min <= 240)) return toast('Enter 1-240 minutes.');
        update((s) => { s.sessions.push({ id: uid(), date, kind: 'cardio', name: 'Cardio', items: [{ ex, cardio: true, min, done: true, ...(hr ? { hr } : {}) }], finished: date === ymd() ? new Date().toISOString() : `${date}T12:00:00.000Z` }); s.sessions.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)); });
        close(); toast(`${min} min logged.`); rerender();
      },
    });
  });
}

function openGoal(rerender) {
  const c = cfg();
  const cur = cardioGoalFor(c, weekStart(ymd()));
  sheet(`<h2>Weekly cardio goal</h2>
    ${field('Minutes per week', `<input type="number" inputmode="numeric" class="cfix" value="${cur}" min="30" max="600">`, 'Default 150 = WHO minimum for adults (150-300 min of moderate cardio a week). 35 min × 5 sessions = 175.')}
    <button class="btn primary" data-act="save">Save</button>
    <p class="small muted">Applies from this week on. Past weeks keep the goal they had.</p>`,
  (el, close) => delegate(el, {
    save: () => {
      const fix = Math.round(+el.querySelector('.cfix').value || 0);
      if (!(fix >= 30 && fix <= 600)) return toast('Pick 30-600 minutes.');
      const ws = weekStart(ymd());
      update((s) => {
        const c0 = s.cardioGoal;
        s.cardioGoal = c0.start === ws ? { ...c0, fixed: fix, fixedFrom: ws } : { ...CARDIO_DEFAULT, start: ws, fixed: fix, fixedFrom: ws, prev: { ...c0 } };
      });
      close(); rerender();
    },
  }));
}
