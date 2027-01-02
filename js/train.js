import { get, update, uid } from './store.js';
import { STYLES, programFor, styleOf, DELOAD_EVERY_WEEKS } from './program.js';
import { exById, exercises } from './data.js';
import { ymd, addDays, epley } from './calc.js';
import { performances, lastLiftDate, nextSet, trainedWeeks } from './gymcore.js';
import { logPlanChange } from './rpgcore.js';
import { startRest, stopRest, restPicker, mountRestPicker } from './resttimer.js';
import { esc, n0, n1, sheet, toast, delegate, buzz } from './ui.js';
import { prettyDate } from './food.js';
import { rpgOn, rpgState } from './rpg.js';
import { exToolsHtml, trainToolsHtml, mountGym } from './gymtools.js';
import { exGroup, EX_GROUPS, LOOK_FOR, equipLabel } from './colors.js';
import { tuneFor, tunedSets, tunedMin, slotKey } from './tunecore.js';
import { ensureTune } from './tune.js';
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
// The plan's sets and reps for an item. Exercises you added yourself have no slot in the plan: use a normal range.
function slotOf(a, it) {
  const s = it.slot == null ? null : sessionDays(a)[a.dayIdx]?.slots[it.slot];
  const ex = exById(it.ex);
  if (s && !s.cardio === !it.cardio) return it.goal ? { ...s, base: s.sets, sets: it.goal } : s;
  return it.cardio ? { cardio: true, min: 20 } : isTimed(ex) ? { sets: 2, lo: 20, hi: 40 } : { sets: 3, lo: 8, hi: 12 };
}
// An added set (slot.base = the plan's own sets) never holds back a weight increase you already earned.
// Progression needs the exercise's weight step (inc) and pin stack, which live on the exercise, not the slot.
// a: the workout it is for, so an edited past workout only looks at what came before it.
function nextFor(slot, ex, a) {
  const o = { skipId: a.id, before: a.date };
  const ss = get().sessions;
  return nextSet({ ...slot, sets: slot.base ?? slot.sets, inc: ex?.inc || 2.5, stack: ex?.stack }, { perfs: performances(ss, ex.id, o), timed: isTimed(ex), deload: a.deload, today: a.date, lastAny: lastLiftDate(ss, o) });
}
const blankSets = (n, w) => Array.from({ length: n }, () => ({ w: w ?? '', reps: '', done: false }));

export function slotExercise(daysN, dayIdx, slotIdx, slot, style = prog().style) {
  return get().swaps[swapKey(styleOf(style), daysN, dayIdx, slotIdx)] || slot.ex;
}

export function inDeload(today = ymd()) {
  const p = prog();
  return !!(p.deloadUntil && p.deloadUntil >= today);
}

export function deloadDue(today = ymd()) {
  const p = prog();
  return !inDeload(today) && trainedWeeks(get().sessions, p, today) >= DELOAD_EVERY_WEEKS;
}

function rollBlock() {
  const p = prog();
  if (p.deloadUntil && p.deloadUntil < ymd()) update((s) => { s.program.blockStart = addDays(s.program.deloadUntil, 1); s.program.deloadUntil = null; });
  if (!p.blockStart) update((s) => { s.program.blockStart = ymd(); });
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

function buildItems(dayIdx, a) {
  const p = prog();
  const t = tuneFor(get().tuneLog, styleOf(p.style), p.days, a.date);
  return days()[dayIdx].slots.map((slot, si) => {
    const ex = slotExercise(p.days, dayIdx, si, slot);
    if (slot.cardio) return { ex, slot: si, cardio: true, min: tunedMin(slot, t?.cardio), done: false };
    const goal = tunedSets(slot, t?.adj[slotKey(dayIdx, si)]); // kept on the item, so later tuning can't change this workout
    const sg = nextFor(slot, exById(ex), a);
    return { ex, slot: si, goal, sets: blankSets(a.deload ? Math.ceil(goal / 2) : goal, sg.w) };
  });
}

function startSession(dayIdx) {
  rollBlock();
  ensureTune();
  const p = prog();
  const a = { id: uid(), date: ymd(), style: styleOf(p.style), days: p.days, dayIdx, name: days()[dayIdx].name, deload: inDeload() };
  update((s) => { s.active = { ...a, items: buildItems(dayIdx, a) }; });
  location.hash = '#/session';
}

// ---- workouts done earlier: fix a saved one, or add one you forgot to log ----
const sessionOrder = (x, y) => (x.date === y.date ? ((x.finished || '') < (y.finished || '') ? -1 : 1) : x.date < y.date ? -1 : 1);

function editSession(id) {
  const s0 = get().sessions.find((x) => x.id === id);
  if (!s0) return;
  update((s) => { s.edit = structuredClone(s0); });
  location.hash = '#/session?edit=1';
}

function openMissed() {
  const p = prog();
  sheet(`<h2>Add a past workout</h2>
    <label class="field"><span>Date</span><input type="date" class="md" value="${addDays(ymd(), -1)}" max="${ymd()}"></label>
    <label class="field"><span>Workout</span><select class="mw">${days().map((d, i) => `<option value="${i}" ${i === p.next % days().length ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}<option value="">Something else (pick exercises)</option></select></label>
    <button class="btn primary" data-act="go">Fill in the sets</button>`,
  (el, close) => delegate(el, {
    go: () => {
      const date = el.querySelector('.md').value;
      if (!date || date > ymd()) return toast('Pick today or an earlier date.');
      const v = el.querySelector('.mw').value;
      const a = { id: uid(), date, isNew: true, style: styleOf(p.style), days: p.days, dayIdx: v === '' ? null : +v, name: v === '' ? 'Workout' : days()[+v].name, deload: false };
      update((s) => { s.edit = { ...a, items: v === '' ? [] : buildItems(+v, a) }; });
      close();
      location.hash = '#/session?edit=1';
    },
  }));
}

// The current plan with your swaps applied.
export const planDays = () => days().map((d, di) => ({ ...d, slots: d.slots.map((s, si) => ({ ...s, ex: slotExercise(prog().days, di, si, s) })) }));

// Weight and reps the next workouts will suggest, for exercises with history.
export function nextLifts(today = ymd()) {
  const out = [], had = new Set();
  planDays().forEach((d) => d.slots.forEach((s) => {
    const ex = exById(s.ex);
    if (s.cardio || !ex || had.has(s.ex)) return;
    had.add(s.ex);
    if (!performances(get().sessions, s.ex, { n: 1, before: today }).length) return;
    out.push({ name: ex.name, text: nextFor(s, ex, { id: null, date: today, deload: inDeload(today) }).note });
  }));
  return out;
}

export function renderTrain() {
  const tuned = ensureTune();
  const st = get();
  const p = prog();
  const P = programFor(p.style, p.days);
  const hist = [...st.sessions].reverse().slice(0, 12);
  const html = `
  <header class="top"><h1>Train</h1><a class="btn sm ghost" href="#/guides">Guides</a></header>
  ${st.active ? `<a class="card cta" href="#/session"><b>Workout in progress: ${esc(st.active.name)}</b><span>Continue ›</span></a>` : ''}
  ${deloadDue() ? `<div class="card banner"><b>Lighter week? Your call.</b><p class="small">You've trained ${trainedWeeks(st.sessions, p, ymd())} weeks since your last lighter week or break. If you feel worn down, take a week with the same weights and half the sets. Studies found no extra muscle from it, so skip it if you feel good.</p><div class="row gap"><button class="btn sm" data-act="deload">Start lighter week</button><button class="btn sm ghost" data-act="skipdeload">I feel good, skip it</button></div></div>` : ''}
  ${cardioCard({ full: true })}
  ${trainToolsHtml()}
  ${inDeload() ? `<div class="card banner ok"><b>Deload week until ${prettyDate(p.deloadUntil)}.</b><p class="small">Half the sets, same weights. Easy does it.</p></div>` : ''}
  <section class="card">
    <div class="row between"><h2>${esc(P.label)}</h2><select class="days" aria-label="Days per week">${[3, 4, 5].map((d) => `<option value="${d}" ${d === p.days ? 'selected' : ''}>${d} days</option>`).join('')}</select></div>
    <label class="field style-pick"><span>Training style</span><select class="style" aria-label="Training style">${Object.entries(STYLES).map(([k, v]) => `<option value="${k}" ${k === styleOf(p.style) ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select></label>
    <p class="small muted">${esc(P.note)}${(st.planLog[st.planLog.length - 1]?.from || '') > ymd() ? ' Your weekly workout goal changes next Monday.' : ''}</p>
    ${tuned && !tuned.off && tuned.changes.some((c) => c.kind !== 'hold') ? '<p class="small"><a href="#/review">⚙ Adjusted this week from your last review ›</a></p>' : ''}
    <p class="small"><a href="#/evidence">Why this plan: the studies ›</a></p>
    ${P.days.map((d, i) => `<div class="dayrow ${i === p.next % P.days.length ? 'next' : ''}">
      <div><b>${esc(d.name)}</b>${i === p.next % P.days.length ? ' <span class="pill">next</span>' : ''}
      <small class="muted day-ex">${d.slots.map((s, si) => { const e = exById(slotExercise(p.days, i, si, s)); return `<span class="gdot g-${exGroup(e)}">${esc(e?.name || s.ex)}</span>`; }).join(' ')}</small></div>
      <button class="btn sm ${i === p.next % P.days.length ? 'primary' : ''}" data-act="start" data-i="${i}">Start</button></div>`).join('')}
  </section>
  <section class="card"><div class="row between"><h2>History</h2><button class="btn sm ghost" data-act="missed">＋ Past workout</button></div>
  ${st.edit ? `<a class="entry" href="#/session?edit=1"><span>✎ ${esc(st.edit.name)}, ${prettyDate(st.edit.date)}<small class="muted">Not saved yet: tap to continue</small></span><span>›</span></a>` : ''}
    ${hist.length ? hist.map((s) => {
      const vol = s.items.reduce((a, it) => a + (it.sets || []).filter((x) => x.done).reduce((b, x) => b + (+x.w || 0) * (+x.reps || 0), 0), 0);
      return `<button class="entry" data-act="view" data-id="${s.id}"><span>${esc(s.name)}${s.deload ? ' (deload)' : ''}<small class="muted">${prettyDate(s.date)}</small></span>${s.kind === 'cardio' ? `<span>${n0(s.items.reduce((a, it) => a + (+it.min || 0), 0))}<small class="muted">min</small></span>` : `<span>${n0(vol)}<small class="muted">kg vol.</small></span>`}</button>`;
    }).join('') : '<p class="muted small">No workouts yet.</p>'}
  </section>`;
  const mount = (root) => {
    mountGym(root, () => location.reload());
    root.querySelector('.days').onchange = (e) => {
      if (st.active) { toast('Finish or discard the current workout first.'); e.target.value = p.days; return; }
      const n = +e.target.value;
      update((s) => { s.planLog = logPlanChange(s.planLog, s.program.days, n, ymd()); s.program.days = n; s.program.next = 0; });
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
      missed: () => { if (!st.edit || confirm('You have an unsaved past workout. Start a new one instead?')) openMissed(); },
      skipdeload: () => { update((s) => { s.program.blockStart = ymd(); s.program.deloadUntil = null; }); location.reload(); },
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
    ${s.items.map((it) => `<div class="hist-item"><b>${esc(exById(it.ex)?.name || it.ex)}</b><small class="muted">${it.cardio ? `${it.done ? '' : 'not done · '}${it.min} min${it.hr ? ` · avg ${it.hr} bpm` : ''}` : setsSummary(it)}</small></div>`).join('')}
    <div class="row gap"><button class="btn primary sm" data-act="edit">Edit</button><button class="btn danger sm" data-act="del">Delete this workout</button></div>`,
  (el, close) => delegate(el, {
    edit: () => {
      const cur = get().edit;
      if (cur && cur.id !== id && !confirm('You have an unsaved past workout. Drop it and edit this one?')) return;
      close(); editSession(id);
    },
    del: () => { if (!confirm('Delete this workout?')) return; update((st) => { st.sessions = st.sessions.filter((x) => x.id !== id); }); close(); location.reload(); },
  }));
}

// One line of your own per exercise (seat height, pin, grip), shown every time.
export const exNote = (id) => get().exNotes[id] || '';
export function editExNote(id, rerender) {
  const v = prompt('Your note for this machine (seat height, handle, pin):', exNote(id));
  if (v == null) return;
  update((s) => { if (v.trim()) s.exNotes[id] = v.trim().slice(0, 140); else delete s.exNotes[id]; });
  rerender();
}
export const exNoteHtml = (id) => `<button class="ex-note ${exNote(id) ? '' : 'empty'}" data-act="exnote" data-id="${esc(id)}">📌 ${exNote(id) ? esc(exNote(id)) : 'Add seat / machine note'}</button>`;

// #/session = the workout in progress; #/session?edit=1 = a past workout being changed.
export function renderSession(params, rerender) {
  const key = params?.edit ? 'edit' : 'active';
  const a = get()[key];
  if (!a) { location.hash = '#/train'; return { html: '' }; }
  const past = key === 'edit';
  const html = `
  <header class="top"><a class="icon" href="#/train">‹</a><h1>${esc(a.name)}</h1><span></span></header>
  ${past ? `<section class="card"><label class="field"><span>Date</span><input type="date" class="sdate" value="${a.date}" max="${ymd()}"></label><p class="small muted">Only sets with a ✓ count. ${a.isNew ? 'Fill in what you did, then save.' : 'Nothing changes until you save.'}</p></section>`
    : `${a.deload ? '<p class="card banner ok small">Lighter week: same weights, half the sets.</p>' : '<p class="small muted pad">Warm up 5-10 min easy on the elliptical or bike first. Weights next, cardio last. Stop each set with 2-3 reps still in the tank.</p>'}<div class="pad">${restPicker()}</div>`}
  ${a.items.map((it, ii) => itemHtml(a, it, ii, past)).join('')}
  <button class="btn ghost" data-act="addex">＋ Add an exercise</button>
  <div class="row gap pad"><button class="btn primary grow" data-act="finish">${past ? 'Save changes' : 'Finish workout'}</button><button class="btn danger" data-act="discard">${past ? 'Cancel' : 'Discard'}</button></div>`;

  const mutate = (fn) => update((s) => { if (s[key]) fn(s[key]); });
  const mount = (root) => {
    mountGym(root, rerender);
    mountRestPicker(root);
    const sd = root.querySelector('.sdate');
    if (sd) sd.onchange = () => { if (sd.value && sd.value <= ymd()) { mutate((x) => { x.date = sd.value; }); rerender(); } else { sd.value = a.date; toast('Pick today or an earlier date.'); } };
    root.oninput = (e) => {
      const t = e.target;
      if (t.dataset.k) mutate((x) => { x.items[+t.dataset.i].sets[+t.dataset.s][t.dataset.k] = t.value; });
      if (t.classList.contains('min')) mutate((x) => { x.items[+t.dataset.i].min = +t.value || 0; });
      if (t.classList.contains('hr')) mutate((x) => { const v = Math.round(+t.value || 0); x.items[+t.dataset.i].hr = v >= 40 && v <= 230 ? v : null; });
    };
    delegate(root, {
      done: (b) => {
        const i = +b.dataset.i, si = +b.dataset.s;
        const it = get()[key].items[i], set = it.sets[si];
        const was = set.done;
        if (!was && !(+set.reps > 0)) return toast(isTimed(exById(it.ex)) ? 'Enter seconds first.' : 'Enter reps first.');
        mutate((x) => { x.items[i].sets[si].done = !was; });
        if (!was && !past) { buzz('tap'); startRest(); }
        rerender();
      },
      addset: (b) => { mutate((x) => { const it = x.items[+b.dataset.i]; const l = it.sets[it.sets.length - 1] || {}; it.sets.push({ w: l.w ?? '', reps: '', done: false }); }); rerender(); },
      cdone: (b) => { mutate((x) => { const it = x.items[+b.dataset.i]; it.done = !it.done; }); rerender(); },
      swap: (b) => openSwap(key, +b.dataset.i, rerender),
      rmex: (b) => {
        const it = get()[key].items[+b.dataset.i];
        if ((it.cardio ? it.done : it.sets.some((x) => x.done)) && !confirm(`Remove ${exById(it.ex)?.name || 'this exercise'} and its finished sets?`)) return;
        mutate((x) => { x.items.splice(+b.dataset.i, 1); }); rerender();
      },
      addex: () => openAddExercise(key, rerender),
      exnote: (b) => editExNote(b.dataset.id, rerender),
      finish: () => (past ? saveEdit() : finish()),
      discard: () => {
        if (!confirm(past ? 'Leave without saving?' : 'Discard this workout?')) return;
        update((s) => { s[key] = null; }); stopRest(); location.hash = '#/train';
      },
    });
  };
  return { html, mount };
}

function itemHtml(a, it, ii, past) {
  const ex = exById(it.ex);
  if (!ex) return `<section class="card ex"><b>${esc(it.ex)}</b><p class="small muted">This exercise is no longer in the app. Its sets are kept.</p></section>`;
  const slot = slotOf(a, it);
  const rm = `<button class="btn sm ghost" data-act="rmex" data-i="${ii}">Remove</button>`;
  const head = `<div class="ex-h"><a href="#/guide/${it.ex}"><b>${esc(ex.name)}</b> <small>ⓘ</small></a><button class="btn sm ghost" data-act="swap" data-i="${ii}">⇄ Swap</button></div>`;
  if (it.cardio) {
    return `<section class="card ex g-${exGroup(ex)}">${head}
      ${past ? '' : exPics(ex)}
      <div class="row gap"><label class="inline">Minutes <input type="number" inputmode="numeric" class="min" data-i="${ii}" value="${it.min}"></label>
      <label class="inline">Avg HR <input type="number" inputmode="numeric" class="hr" data-i="${ii}" value="${it.hr || ''}" placeholder="opt."></label>
      <button class="btn sm ${it.done ? 'primary' : ''}" data-act="cdone" data-i="${ii}">${it.done ? '✓ Done' : 'Mark done'}</button></div>
      ${past ? '' : targetLine()}${rm}</section>`;
  }
  const last = performances(get().sessions, it.ex, { n: 1, skipId: a.id, before: a.date })[0];
  const sg = nextFor(slot, ex, a);
  const timed = isTimed(ex);
  return `<section class="card ex g-${exGroup(ex)}">
    ${head}
    ${past ? '' : exPics(ex)}
    ${exNoteHtml(it.ex)}
    <p class="small"><span class="muted">${slot.sets} × ${slot.lo}-${slot.hi}${timed ? ' sec hold' : ''} · last: ${last ? setsSummary({ ex: it.ex, sets: last.sets }) : '–'}</span>${past ? '' : `<br>${sg.up ? '⬆ ' : sg.down ? '⬇ ' : ''}${esc(sg.note)}`}</p>
    <div class="sets">${it.sets.map((s, si) => `<div class="set ${s.done ? 'done' : ''}"><span class="muted">${si + 1}</span>
      ${timed ? '<span class="muted small">hold</span>' : `<input type="number" inputmode="decimal" step="0.5" placeholder="kg" aria-label="Weight in kg" data-i="${ii}" data-s="${si}" data-k="w" value="${s.w}">`}
      <input type="number" inputmode="numeric" placeholder="${timed ? 'sec' : 'reps'}" aria-label="${timed ? 'Seconds held' : 'Reps'}" data-i="${ii}" data-s="${si}" data-k="reps" value="${s.reps || ''}">
      <button class="btn icon ${s.done ? 'primary' : ''}" data-act="done" data-i="${ii}" data-s="${si}" aria-label="Set done">✓</button></div>`).join('')}</div>
    <div class="row gap between"><button class="btn sm ghost" data-act="addset" data-i="${ii}">＋ Set</button>${rm}</div>
    ${exToolsHtml(it.ex, ii)}
  </section>`;
}

const exRow = (e) => `<button class="entry" data-act="pick" data-id="${e.id}"><img src="${e.imgs[0]}" alt="" loading="lazy"><span>${esc(e.name)} ${e.kind === 'cardio' ? impactTag(e) : exChip(e)}<small class="muted">${esc(equipLabel(e))} · ${esc(e.note)}</small></span><span>›</span></button>`;

// A new item for a workout, with weights filled in from your history.
function newItem(a, id, slot, n = null) {
  const ex = exById(id);
  if (ex.kind === 'cardio') return { ex: id, slot, cardio: true, min: 20, done: false };
  const sl = slotOf(a, { ex: id, slot });
  return { ex: id, slot, sets: blankSets(n ?? sl.sets, nextFor(sl, ex, a).w) };
}

function openAddExercise(key, rerender) {
  sheet(`<h2>Add an exercise</h2><input class="search" type="search" placeholder="Search: row, legs, bike…" autocomplete="off"><div class="results"></div>`,
  (el, close) => {
    const inp = el.querySelector('.search'), res = el.querySelector('.results');
    const draw = () => {
      const qs = inp.value.toLowerCase().split(/\s+/).filter(Boolean);
      const list = exercises().filter((e) => qs.every((q) => `${e.name} ${e.muscle} ${e.kind} ${equipLabel(e)} ${EX_GROUPS[exGroup(e)].label}`.toLowerCase().includes(q)));
      res.innerHTML = list.map(exRow).join('') || '<p class="muted small">No exercise with that name.</p>';
    };
    inp.oninput = draw; draw();
    delegate(el, {
      pick: (b) => {
        const it = newItem(get()[key], b.dataset.id, null);
        update((s) => { s[key]?.items.push(it); });
        close(); rerender();
        document.querySelector('#app section.ex:last-of-type')?.scrollIntoView({ block: 'center' });
      },
    });
  });
}

function openSwap(key, ii, rerender) {
  const a = get()[key];
  const it = a.items[ii];
  const cur = exById(it.ex);
  const planned = it.slot == null ? null : sessionDays(a)[a.dayIdx]?.slots[it.slot]?.ex;
  const opts = [...new Set([planned, ...(planned ? exById(planned).swaps : []), ...cur.swaps])].filter((x) => x && x !== it.ex);
  const doneN = it.cardio ? +it.done : it.sets.filter((x) => x.done).length;
  sheet(`<h2>Swap ${esc(cur.name)}</h2><p class="small muted">${doneN ? 'What you already finished stays. The new exercise is added below it for the rest.' : 'Pick an alternative that suits your joints or a free machine.'}${key === 'active' && it.slot != null ? ' Your choice sticks for this spot in the plan until you change it.' : ''}</p>
    ${opts.map((id) => exRow(exById(id))).join('') || '<p class="muted small">No alternatives listed. Use Remove and Add an exercise instead.</p>'}`,
  (el, close) => delegate(el, {
    pick: (b) => {
      const id = b.dataset.id;
      const left = it.cardio ? null : it.sets.length - doneN;
      const next = newItem(a, id, it.slot, it.cardio ? null : Math.max(1, left));
      update((s) => {
        const x = s[key].items[ii];
        if (doneN) {
          if (!x.cardio) x.sets = x.sets.filter((y) => y.done);
          s[key].items.splice(ii + 1, 0, next);
        } else s[key].items[ii] = next;
        if (key === 'active' && it.slot != null) s.swaps[swapKey(sessionStyle(a), a.days, a.dayIdx, it.slot)] = id;
      });
      close(); rerender();
    },
  }));
}

const countDone = (a) => a.items.reduce((n, it) => n + (it.cardio ? (it.done ? 1 : 0) : it.sets.filter((s) => s.done).length), 0);
const cleanItems = (items) => items.map((it) => (it.cardio ? it : { ...it, sets: it.sets.map((x) => ({ w: +x.w || 0, reps: +x.reps || 0, done: x.done })) }));

function saveEdit() {
  const a = get().edit;
  if (!countDone(a)) return toast('Tick ✓ on at least one set first.');
  update((s) => {
    const { isNew, ...x } = s.edit;
    // The date can change, so the finish time moves with it (a missed workout gets noon).
    const time = isNew || !x.finished ? 'T12:00:00.000Z' : x.finished.slice(10);
    const rec = { ...x, items: cleanItems(x.items), finished: x.date + time };
    s.sessions = [...s.sessions.filter((y) => y.id !== rec.id), rec].sort(sessionOrder);
    const newest = !s.sessions.some((y) => y.id !== rec.id && y.kind !== 'cardio' && y.date >= rec.date);
    if (isNew && newest && rec.dayIdx != null) s.program.next = (rec.dayIdx + 1) % days().length;
    s.edit = null;
  });
  toast(a.isNew ? 'Past workout added.' : 'Workout updated.');
  location.hash = '#/train';
}

function finish() {
  const a = get().active;
  if (!countDone(a) && !confirm('No sets marked done. Save anyway?')) return;
  stopRest();
  // personal bests (estimated 1RM) for the toast
  const bests = [];
  for (const id of new Set(a.items.filter((it) => !it.cardio).map((it) => it.ex))) {
    const best = (items) => Math.max(0, ...items.filter((x) => x.ex === id && !x.cardio).flatMap((x) => x.sets.filter((y) => y.done).map((y) => epley(+y.w || 0, +y.reps || 0))));
    const now = best(a.items), prev = best(get().sessions.flatMap((s) => s.items));
    if (now > 0 && prev > 0 && now > prev) bests.push(exById(id)?.name || id);
  }
  const xpBefore = rpgOn() ? rpgState().total : 0;
  update((s) => {
    const x = s.active;
    s.sessions = [...s.sessions, { ...x, items: cleanItems(x.items), finished: new Date().toISOString() }].sort(sessionOrder);
    // Only advance the plan if this workout came from the current plan.
    if (sessionStyle(x) === styleOf(s.program.style) && x.days === s.program.days) s.program.next = (x.dayIdx + 1) % sessionDays(x).length;
    s.active = null;
  });
  const after = rpgOn() ? rpgState().total : 0;
  const xp = after - xpBefore;
  if (rpgOn()) update((s) => { s.rpg.seenXp = after; }); // this toast already shows the XP
  toast((bests.length ? `Workout saved. New best: ${bests.join(', ')} 💪` : 'Workout saved. Nice work.') + (xp > 0 ? ` +${xp} XP` : ''), 3500);
  location.hash = '#/train';
}
