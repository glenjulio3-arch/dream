import { get, update, uid } from './store.js';
import { STYLES, programFor, styleOf, DELOAD_EVERY_WEEKS } from './program.js';
import { exById } from './data.js';
import { suggestNext, suggestTimed, ymd, addDays, weeksSince, epley } from './calc.js';
import { esc, n0, n1, sheet, toast, delegate, buzz } from './ui.js';
import { prettyDate } from './food.js';
import { rpgOn, rpgState } from './rpg.js';
import { exToolsHtml, trainToolsHtml, mountGym } from './gymtools.js';
import { exGroup, EX_GROUPS, LOOK_FOR, equipLabel } from './colors.js';
import { cardioCard, cardioActions, targetLine, impactTag } from './cardio.js';

// Group colour chip, e.g. "Legs · Machine".
export const exChip = (ex) => `<i class="gchip g-${exGroup(ex)}">${EX_GROUPS[exGroup(ex)].label}</i>`;

// Key points (do) and common mistakes (don't), folded so the set inputs stay close.
export function formTips(ex, open = false) {
  if (!ex.keys?.length) return '';
  return `<details class="form-tips" ${open ? 'open' : ''}><summary>Form tips: ${ex.keys.length} key points, ${ex.mistakes.length} common mistakes</summary>
    <ul class="tips do">${ex.keys.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>
    <ul class="tips dont">${ex.mistakes.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></details>`;
}

// Start/end pictures + where to find it. Tap opens the full guide.
function exPics(ex) {
  return `${ex.gymImg ? `<a class="gym-pic" href="#/guide/${ex.id}"><img src="${ex.gymImg}" alt="${esc(ex.name)} at your gym" loading="lazy"><span class="small muted">📸 The one at your gym</span></a>` : ''}<a class="ex-pics" href="#/guide/${ex.id}" aria-label="How to do ${esc(ex.name)}">${ex.imgs.map((src, i) => `<img src="${src}" alt="${esc(ex.name)}: ${i ? 'end' : 'start'} position" loading="lazy">`).join('')}</a>
    <p class="small look">${exChip(ex)} ${ex.kind === 'cardio' ? impactTag(ex) : ''} <span class="muted">${esc(equipLabel(ex))}</span><br>📍 ${esc(LOOK_FOR[ex.id] || '')}</p>
    ${formTips(ex)}`;
}

function prog() { return get().program; }
function days() { return programFor(prog().style, prog().days).days; }
// Sessions started before training styles existed have no style: they used the original plan.
const sessionStyle = (a) => a.style || 'mixed';
const sessionDays = (a) => programFor(sessionStyle(a), a.days).days;

// Swap choices are kept per style; the original plan keeps its old keys.
export function swapKey(style, daysN, dayIdx, slotIdx) {
  return `${style === 'mixed' ? '' : style + ':'}${daysN}:${dayIdx}:${slotIdx}`;
}

// Timed holds (plank): seconds only, no weight.
const isTimed = (ex) => !!ex?.timed;
// Progression needs the exercise's weight step (inc), which lives on the exercise, not the slot.
const slotFor = (slot, ex) => ({ ...slot, inc: ex?.inc || 2.5, stack: ex?.stack });
const nextFor = (slot, ex, last) => (isTimed(ex) ? suggestTimed(slot, last) : suggestNext(slotFor(slot, ex), last));

export function slotExercise(daysN, dayIdx, slotIdx, slot, style = prog().style) {
  return get().swaps[swapKey(styleOf(style), daysN, dayIdx, slotIdx)] || slot.ex;
}

export function inDeload(today = ymd()) {
  const p = prog();
  return !!(p.deloadUntil && p.deloadUntil >= today);
}

export function deloadDue(today = ymd()) {
  const p = prog();
  if (!p.blockStart || inDeload(today)) return false;
  return weeksSince(p.blockStart, today) >= DELOAD_EVERY_WEEKS;
}

function rollBlock() {
  const p = prog();
  if (p.deloadUntil && p.deloadUntil < ymd()) update((s) => { s.program.blockStart = addDays(s.program.deloadUntil, 1); s.program.deloadUntil = null; });
  if (!p.blockStart) update((s) => { s.program.blockStart = ymd(); });
}

export function lastPerformance(exId, beforeId = null) {
  const ss = get().sessions;
  for (let i = ss.length - 1; i >= 0; i--) {
    const s = ss[i];
    if (s.id === beforeId || s.deload) continue;
    const it = s.items.find((x) => x.ex === exId && !x.cardio);
    if (it) {
      const sets = it.sets.filter((x) => x.done && +x.reps > 0);
      if (sets.length) return { sets, date: s.date };
    }
  }
  return null;
}

export function nextDayName() {
  const d = days()[prog().next % days().length];
  return d.name;
}

// Home-screen "Start workout": continue the active one, or start the next planned day.
export function quickStart() {
  if (get().active) { location.hash = '#/session'; return; }
  startSession(prog().next % days().length);
}

function startSession(dayIdx) {
  rollBlock();
  const p = prog();
  const day = days()[dayIdx];
  const deload = inDeload();
  const items = day.slots.map((slot, si) => {
    const ex = slotExercise(p.days, dayIdx, si, slot);
    if (slot.cardio) return { ex, slot: si, cardio: true, min: slot.min, done: false };
    const last = lastPerformance(ex);
    const sg = nextFor(slot, exById(ex), last?.sets);
    const n = deload ? Math.ceil(slot.sets / 2) : slot.sets;
    return { ex, slot: si, sets: Array.from({ length: n }, () => ({ w: sg.w ?? '', reps: '', done: false })) };
  });
  update((s) => { s.active = { id: uid(), date: ymd(), style: styleOf(p.style), days: p.days, dayIdx, name: day.name, deload, items }; });
  location.hash = '#/session';
}

export function renderTrain() {
  const st = get();
  const p = prog();
  const P = programFor(p.style, p.days);
  const hist = [...st.sessions].reverse().slice(0, 12);
  const html = `
  <header class="top"><h1>Train</h1><a class="btn sm ghost" href="#/guides">Guides</a></header>
  ${st.active ? `<a class="card cta" href="#/session"><b>Workout in progress: ${esc(st.active.name)}</b><span>Continue ›</span></a>` : ''}
  ${deloadDue() ? `<div class="card banner"><b>Time for a lighter week.</b><p class="small">You've trained ${weeksSince(p.blockStart, ymd())} weeks in this block. A deload week (same weights, half the sets) helps joints and recovery.</p><button class="btn sm" data-act="deload">Start deload week</button></div>` : ''}
  ${cardioCard({ full: true })}
  ${trainToolsHtml()}
  ${inDeload() ? `<div class="card banner ok"><b>Deload week until ${prettyDate(p.deloadUntil)}.</b><p class="small">Half the sets, same weights. Easy does it.</p></div>` : ''}
  <section class="card">
    <div class="row between"><h2>${esc(P.label)}</h2><select class="days" aria-label="Days per week">${[3, 4, 5].map((d) => `<option value="${d}" ${d === p.days ? 'selected' : ''}>${d} days</option>`).join('')}</select></div>
    <label class="field style-pick"><span>Training style</span><select class="style" aria-label="Training style">${Object.entries(STYLES).map(([k, v]) => `<option value="${k}" ${k === styleOf(p.style) ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select></label>
    <p class="small muted">${esc(P.note)}</p>
    ${P.days.map((d, i) => `<div class="dayrow ${i === p.next % P.days.length ? 'next' : ''}">
      <div><b>${esc(d.name)}</b>${i === p.next % P.days.length ? ' <span class="pill">next</span>' : ''}
      <small class="muted day-ex">${d.slots.map((s, si) => { const e = exById(slotExercise(p.days, i, si, s)); return `<span class="gdot g-${exGroup(e)}">${esc(e?.name || s.ex)}</span>`; }).join(' ')}</small></div>
      <button class="btn sm ${i === p.next % P.days.length ? 'primary' : ''}" data-act="start" data-i="${i}">Start</button></div>`).join('')}
  </section>
  <section class="card"><h2>History</h2>
    ${hist.length ? hist.map((s) => {
      const vol = s.items.reduce((a, it) => a + (it.sets || []).filter((x) => x.done).reduce((b, x) => b + (+x.w || 0) * (+x.reps || 0), 0), 0);
      return `<button class="entry" data-act="view" data-id="${s.id}"><span>${esc(s.name)}${s.deload ? ' (deload)' : ''}<small class="muted">${prettyDate(s.date)}</small></span>${s.kind === 'cardio' ? `<span>${n0(s.items.reduce((a, it) => a + (+it.min || 0), 0))}<small class="muted">min</small></span>` : `<span>${n0(vol)}<small class="muted">kg vol.</small></span>`}</button>`;
    }).join('') : '<p class="muted small">No workouts yet.</p>'}
  </section>`;
  const mount = (root) => {
    mountGym(root, () => location.reload());
    root.querySelector('.days').onchange = (e) => {
      if (st.active) { toast('Finish or discard the current workout first.'); e.target.value = p.days; return; }
      update((s) => { s.program.days = +e.target.value; s.program.next = 0; });
      location.reload();
    };
    root.querySelector('.style').onchange = (e) => {
      if (st.active) { toast('Finish or discard the current workout first.'); e.target.value = styleOf(p.style); return; }
      update((s) => { s.program.style = e.target.value; s.program.next = 0; });
      location.reload();
    };
    delegate(root, {
      ...cardioActions(() => location.reload()),
      start: (b) => {
        if (st.active && !confirm('Discard the workout in progress and start a new one?')) return;
        startSession(+b.dataset.i);
      },
      deload: () => { update((s) => { s.program.deloadUntil = addDays(ymd(), 6); }); location.reload(); },
      view: (b) => viewSession(b.dataset.id),
    });
  };
  return { html, mount };
}

function setsSummary(it, ex = exById(it.ex)) {
  return it.sets.filter((x) => x.done).map((x) => (isTimed(ex) ? `${x.reps}s` : `${n1(+x.w)}×${x.reps}`)).join(', ') || 'no sets';
}

function viewSession(id) {
  const s = get().sessions.find((x) => x.id === id);
  sheet(`<h2>${esc(s.name)} · ${prettyDate(s.date)}</h2>
    ${s.items.map((it) => `<div class="hist-item"><b>${esc(exById(it.ex)?.name || it.ex)}</b><small class="muted">${it.cardio ? `${it.min} min${it.hr ? ` · avg ${it.hr} bpm` : ''}` : setsSummary(it)}</small></div>`).join('')}
    <button class="btn danger sm" data-act="del">Delete this workout</button>`,
  (el, close) => delegate(el, {
    del: () => { if (!confirm('Delete this workout?')) return; update((st) => { st.sessions = st.sessions.filter((x) => x.id !== id); }); close(); location.reload(); },
  }));
}

export function renderSession(_p, rerender) {
  const st = get();
  const a = st.active;
  if (!a) { location.hash = '#/train'; return { html: '' }; }
  const day = sessionDays(a)[a.dayIdx];
  const html = `
  <header class="top"><a class="icon" href="#/train">‹</a><h1>${esc(a.name)}</h1><span></span></header>
  ${a.deload ? '<p class="card banner ok small">Deload: half the sets, same weights.</p>' : '<p class="small muted pad">Warm up 5-10 min easy on the elliptical or bike first. Weights next, cardio last. Stop each set with 2-3 reps still in the tank.</p>'}
  ${a.items.map((it, ii) => {
    const ex = exById(it.ex);
    const slot = day.slots[it.slot];
    if (it.cardio) {
      return `<section class="card ex g-${exGroup(ex)}"><div class="ex-h"><a href="#/guide/${it.ex}"><b>${esc(ex.name)}</b></a><button class="btn sm ghost" data-act="swap" data-i="${ii}">⇄ Swap</button></div>
        ${exPics(ex)}
        <div class="row gap"><label class="inline">Minutes <input type="number" inputmode="numeric" class="min" data-i="${ii}" value="${it.min}"></label>
        <label class="inline">Avg HR <input type="number" inputmode="numeric" class="hr" data-i="${ii}" value="${it.hr || ''}" placeholder="opt."></label>
        <button class="btn sm ${it.done ? 'primary' : ''}" data-act="cdone" data-i="${ii}">${it.done ? '✓ Done' : 'Mark done'}</button></div>
        ${targetLine()}</section>`;
    }
    const last = lastPerformance(it.ex);
    const sg = nextFor(slot, ex, last?.sets);
    const timed = isTimed(ex);
    return `<section class="card ex g-${exGroup(ex)}">
      <div class="ex-h"><a href="#/guide/${it.ex}"><b>${esc(ex.name)}</b> <small>ⓘ</small></a><button class="btn sm ghost" data-act="swap" data-i="${ii}">⇄ Swap</button></div>
      ${exPics(ex)}
      <p class="small"><span class="muted">${slot.sets} × ${slot.lo}-${slot.hi}${timed ? ' sec hold' : ''} · last: ${last ? setsSummary({ ex: it.ex, sets: last.sets }) : '–'}</span><br>${sg.up ? '⬆ ' : ''}${esc(sg.note)}</p>
      <div class="sets">${it.sets.map((s, si) => `<div class="set ${s.done ? 'done' : ''}"><span class="muted">${si + 1}</span>
        ${timed ? '<span class="muted small">hold</span>' : `<input type="number" inputmode="decimal" step="0.5" placeholder="kg" data-i="${ii}" data-s="${si}" data-k="w" value="${s.w}">`}
        <input type="number" inputmode="numeric" placeholder="${timed ? 'sec' : 'reps'}" aria-label="${timed ? 'Seconds held' : 'Reps'}" data-i="${ii}" data-s="${si}" data-k="reps" value="${s.reps}">
        <button class="btn icon ${s.done ? 'primary' : ''}" data-act="done" data-i="${ii}" data-s="${si}" aria-label="Set done">✓</button></div>`).join('')}</div>
      <div class="row gap between"><button class="btn sm ghost" data-act="addset" data-i="${ii}">＋ Set</button></div>
      ${exToolsHtml(it.ex, ii)}
    </section>`;
  }).join('')}
  <div class="row gap pad"><button class="btn primary grow" data-act="finish">Finish workout</button><button class="btn danger" data-act="discard">Discard</button></div>`;

  const mutate = (fn) => update((s) => fn(s.active));
  const mount = (root) => {
    mountGym(root, rerender);
    root.oninput = (e) => {
      const t = e.target;
      if (t.dataset.k) mutate((x) => { x.items[+t.dataset.i].sets[+t.dataset.s][t.dataset.k] = t.value; });
      if (t.classList.contains('min')) mutate((x) => { x.items[+t.dataset.i].min = +t.value || 0; });
      if (t.classList.contains('hr')) mutate((x) => { const v = Math.round(+t.value || 0); x.items[+t.dataset.i].hr = v >= 40 && v <= 230 ? v : null; });
    };
    delegate(root, {
      done: (b) => {
        const i = +b.dataset.i, si = +b.dataset.s;
        const set = get().active.items[i].sets[si];
        if (!set.done && !(+set.reps > 0)) return toast(isTimed(exById(get().active.items[i].ex)) ? 'Enter seconds first.' : 'Enter reps first.');
        mutate((x) => { x.items[i].sets[si].done = !set.done; });
        if (!set.done) buzz('tap');
        rerender();
      },
      addset: (b) => { mutate((x) => { const it = x.items[+b.dataset.i]; const l = it.sets[it.sets.length - 1] || {}; it.sets.push({ w: l.w ?? '', reps: '', done: false }); }); rerender(); },
      cdone: (b) => { mutate((x) => { const it = x.items[+b.dataset.i]; it.done = !it.done; }); rerender(); },
      swap: (b) => openSwap(+b.dataset.i, rerender),
      finish: () => finish(),
      discard: () => { if (confirm('Discard this workout?')) { update((s) => { s.active = null; }); location.hash = '#/train'; } },
    });
  };
  return { html, mount };
}

function openSwap(ii, rerender) {
  const a = get().active;
  const it = a.items[ii];
  const cur = exById(it.ex);
  const slotEx = sessionDays(a)[a.dayIdx].slots[it.slot].ex;
  const opts = [...new Set([slotEx, ...exById(slotEx).swaps, ...cur.swaps])].filter((x) => x !== it.ex);
  sheet(`<h2>Swap ${esc(cur.name)}</h2><p class="small muted">Pick a knee/foot-friendly alternative. Your choice sticks for this slot until you change it.</p>
    ${opts.map((id) => { const e = exById(id); return `<button class="entry" data-act="pick" data-id="${id}"><img src="${e.imgs[0]}" alt="" loading="lazy"><span>${esc(e.name)} ${e.kind === 'cardio' ? impactTag(e) : exChip(e)}<small class="muted">${esc(equipLabel(e))} · ${esc(e.note)}</small></span><span>›</span></button>`; }).join('')}`,
  (el, close) => delegate(el, {
    pick: (b) => {
      const id = b.dataset.id;
      update((s) => {
        const x = s.active.items[ii];
        x.ex = id;
        if (!x.cardio) x.sets = x.sets.map(() => ({ w: '', reps: '', done: false }));
        s.swaps[swapKey(sessionStyle(a), a.days, a.dayIdx, x.slot)] = id;
      });
      close(); rerender();
    },
  }));
}

function finish() {
  const a = get().active;
  const doneSets = a.items.reduce((n, it) => n + (it.cardio ? (it.done ? 1 : 0) : it.sets.filter((s) => s.done).length), 0);
  if (!doneSets && !confirm('No sets marked done. Save anyway?')) return;
  // personal bests (estimated 1RM) for the toast
  const bests = [];
  for (const it of a.items) {
    if (it.cardio) continue;
    const now = Math.max(0, ...it.sets.filter((s) => s.done).map((s) => epley(+s.w || 0, +s.reps || 0)));
    const prev = Math.max(0, ...get().sessions.flatMap((s) => s.items.filter((x) => x.ex === it.ex && !x.cardio).flatMap((x) => x.sets.filter((y) => y.done).map((y) => epley(+y.w || 0, +y.reps || 0)))));
    if (now > 0 && prev > 0 && now > prev) bests.push(exById(it.ex).name);
  }
  const xpBefore = rpgOn() ? rpgState().total : 0;
  update((s) => {
    const items = s.active.items.map((it) => (it.cardio ? it : { ...it, sets: it.sets.map((x) => ({ w: +x.w || 0, reps: +x.reps || 0, done: x.done })) }));
    s.sessions.push({ ...s.active, items, finished: new Date().toISOString() });
    // Only advance the plan if this workout came from the current plan.
    if (sessionStyle(s.active) === styleOf(s.program.style) && s.active.days === s.program.days) s.program.next = (s.active.dayIdx + 1) % sessionDays(s.active).length;
    s.active = null;
  });
  const after = rpgOn() ? rpgState().total : 0;
  const xp = after - xpBefore;
  if (rpgOn()) update((s) => { s.rpg.seenXp = after; }); // this toast already shows the XP
  toast((bests.length ? `Workout saved. New best: ${bests.join(', ')} 💪` : 'Workout saved. Nice work.') + (xp > 0 ? ` +${xp} XP` : ''), 3500);
  location.hash = '#/train';
}
