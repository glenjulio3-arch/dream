import { get, update, uid, StorageFullError } from './store.js';
import { foodById, searchFoods, unitsFor, CUISINES, srcTag, foodsLoaded } from './data.js';
import { nutrientsFor, sumEntries, ymd, addDays, parseYmd, mifflin } from './calc.js';
import { dayFeedback, weekFeedback, proteinPicks } from './feedback.js';
import { dayTargets, dayFull } from './targets.js';
import { esc, n0, n1, sheet, toast, delegate, bar, field } from './ui.js';
import { openScanner, lookupBarcode } from './barcode.js';
import { foodType, foodTypeOf, FOOD_TYPES } from './colors.js';
import { foodFlag, swapSaving, FLAG_LABEL, kcalMismatch, MISMATCH_LABEL } from './flags.js';
import { checkPer100 } from './foodcheck.js';
import { dayRange, isQuick } from './accuracy.js';
import { filling, sortByFilling, FILLING_LABEL, FILLING_WHY } from './filling.js';

// Coloured tag for a food type (protein / carb / fatty / light / mixed).
const ftag = (t) => `<i class="ft ft-${t}" title="${FOOD_TYPES[t].hint}">${FOOD_TYPES[t].label}</i>`;
const ftLegend = () => `<p class="ft-legend small">${Object.keys(FOOD_TYPES).map(ftag).join('')}</p>`;
import { takeMealPhoto, fillMealThumbs } from './mealphotos.js';

export const MEALS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['snack', 'Snacks']];

export function dayEntries(date) { return get().foodLog[date] || []; }

export function prettyDate(d) {
  const t = ymd();
  if (d === t) return 'Today';
  if (d === addDays(t, -1)) return 'Yesterday';
  return parseYmd(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function totalsCard(date) {
  const tot = sumEntries(dayEntries(date));
  const tg = dayTargets(date);
  if (!tg) return '';
  const left = tg.kcal - tot.kcal;
  const rg = dayRange(dayEntries(date), foodById, get().checked);
  return `<div class="card totals">
    <div class="kcal-row"><div><b class="big">${n0(tot.kcal)}</b><span class="muted"> / ${n0(tg.kcal)} kcal</span></div>
    <div class="${left < 0 ? 'warn' : 'ok'}">${left >= 0 ? n0(left) + ' left' : n0(-left) + ' over'}</div></div>
    ${bar(tot.kcal, tg.kcal, { cls: 'kcal' })}
    ${tg.delta ? `<p class="small muted">${tg.delta > 0 ? `Planned bigger day: +${n0(tg.delta)} kcal.` : `${n0(-tg.delta)} kcal less, to pay for a planned bigger day.`} <a href="#/week">Week plan ›</a></p>` : ''}
    <div class="macros">
      <div><span>Protein <b>${tot.p}</b>/${tg.protein}+ g</span>${bar(tot.p, tg.proteinMax, { min: tg.protein, cls: 'p' })}</div>
      <div><span>Carbs <b>${tot.c}</b>/${tg.carbs} g</span>${bar(tot.c, tg.carbs, { cls: 'c' })}</div>
      <div><span>Fat <b>${tot.f}</b>/${tg.fat} g</span>${bar(tot.f, tg.fat, { cls: 'f' })}</div>
    </div>
    ${rg ? `<p class="small muted range">Realistically ${n0(rg.lo)}-${n0(rg.hi)} kcal${rg.estShare ? `, ${rg.estShare}% of it from estimated foods` : ''}. <a href="#/usual">Make it sharper ›</a></p>` : ''}
    ${date === ymd() ? '<div class="row gap wrap fits-row"><a class="btn sm" href="#/fits">🍽 What fits now?</a><a class="btn sm" href="#/week">📅 Week budget</a></div>' : ''}
  </div>`;
}

// Rule-based feedback for one day. compact: Today screen (first 2 notes, no picks).
export function feedbackCard(date, { compact = false } = {}) {
  const st = get();
  const tg = dayTargets(date);
  if (!tg) return '';
  const isToday = date === ymd();
  const t = (st.targetLog || {})[date] || tg;
  const notes = dayFeedback({
    entries: dayEntries(date), target: { kcal: t.kcal, protein: t.protein, carbs: tg.carbs, fat: tg.fat },
    floor: mifflin(st.profile, tg.kg), isToday: isToday && !st.dayDone[date], hour: new Date().getHours(),
    trained: st.sessions.some((s) => s.date === date), foodById,
  });
  let week = null;
  if (isToday && !compact) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(date, -(i + 1))).map((d) => {
      const es = dayEntries(d); const s2 = sumEntries(es);
      return { date: d, kcal: s2.kcal, p: s2.p, meals: new Set(es.map((e) => e.meal)).size, full: dayFull(d) };
    });
    const tgs = days.filter((d) => d.full).map((d) => (st.targetLog[d.date] || tg).kcal); // planned bigger days and maintenance weeks had their own target
    week = weekFeedback(days, { kcal: tgs.length ? Math.round(tgs.reduce((a, b) => a + b, 0) / tgs.length) : tg.kcal, protein: tg.protein });
  }
  const shown = compact ? notes.filter((n) => n.tone !== 'good').slice(0, 2) : notes;
  if (!shown.length && !week) return '';
  const icon = { good: '✓', tip: '💡', warn: '⚠️' };
  const picks = !compact && notes.some((n) => n.picks) ? proteinPicks(foodById) : [];
  return `<section class="card feedback"><h2>${compact ? 'Food notes' : 'Feedback'}</h2>
    ${shown.map((n) => `<p class="fb ${n.tone}"><span>${icon[n.tone]}</span><span>${esc(n.text)}</span></p>`).join('')}
    ${picks.length ? `<div class="picks">${picks.map((x) => `<button class="chip" data-act="pickfood" data-id="${esc(x.id)}">${esc(x.name.replace(/ \(.*\)$/, ''))} · ${x.p} g P / ${x.kcal} kcal</button>`).join('')}</div>` : ''}
    ${week ? `<p class="fb ${week.tone}"><span>📅</span><span>${esc(week.text)} ${esc(week.protein)}</span></p>` : ''}
    ${compact ? '<a class="small" href="#/food">All feedback ›</a>' : '<p class="small muted">Rules, not AI: based on your targets and what you logged.</p>'}
  </section>`;
}

export function renderFood(params, rerender) {
  const date = params.d || ymd();
  const entries = dayEntries(date);
  const st = get();
  const html = `
  <header class="top"><button class="icon" data-act="prev" aria-label="Previous day">‹</button><h1>${prettyDate(date)}</h1><button class="icon" data-act="next" aria-label="Next day" ${date >= ymd() ? 'disabled' : ''}>›</button></header>
  ${totalsCard(date)}
  ${feedbackCard(date)}
  <div class="row gap wrap tools">
    <button class="btn sm" data-act="scan">▦ Scan barcode</button>
    <button class="btn sm" data-act="saved">☆ Saved meals</button>
    <button class="btn sm" data-act="copyfrom">⟳ Copy from a day</button>
    <button class="btn sm" data-act="custom">＋ Custom food</button>
    <a class="btn sm" href="#/myfoods">✎ My foods</a>
    <a class="btn sm" href="#/build?d=${date}">🍳 Plate or recipe</a>
  </div>
  ${entries.length ? `<p class="small muted swipe-tip">Swipe an item left to delete, right to edit.</p>${ftLegend()}` : ''}
  ${MEALS.map(([key, label]) => {
    const list = entries.filter((e) => e.meal === key);
    const t = sumEntries(list);
    const quick = savedFor(key);
    return `<section class="card meal">
      <div class="meal-h"><h2>${label}</h2><span class="muted">${n0(t.kcal)} kcal · ${t.p} g P</span></div>
      ${list.map((e) => `<div class="swipe-row"><button class="entry ft-row ft-${foodType(e, e.grams)}" data-act="edit" data-id="${e.id}"><span>${esc(e.name)} ${ftag(foodType(e, e.grams))}<small class="muted">${n1(e.qty)} ${esc(e.unit)}${gramsNote(e)}</small></span><span>${n0(e.kcal)}<small class="muted">${n1(e.p)} P</small></span></button></div>`).join('')}
      ${quick.length ? `<div class="chips quick-meals">${quick.map((m) => `<button class="chip" data-act="usesaved" data-id="${m.id}" data-meal="${key}">☆ ${esc(m.name)} <small class="muted">${n0(sumEntries(m.items).kcal)}</small></button>`).join('')}</div>` : ''}
      <div class="row gap"><button class="btn add" data-act="add" data-meal="${key}">＋ Add</button>
      <button class="btn ghost sm" data-act="copymeal" data-meal="${key}" title="Copy from yesterday">⟳ Yesterday</button>
      ${list.length ? `<button class="btn ghost sm" data-act="savemeal" data-meal="${key}">☆ Save</button>` : ''}
      <button class="btn ghost sm" data-act="mealphoto" data-meal="${key}" aria-label="Photo of this meal">📷</button></div>
      <div class="meal-photos" data-meal="${key}"></div>
    </section>`;
  }).join('')}
  ${entries.length ? `<section class="card done-day"><button class="btn ${st.dayDone[date] ? 'primary' : ''}" data-act="daydone" aria-pressed="${!!st.dayDone[date]}">${st.dayDone[date] ? '✓ Done logging this day' : `Done logging ${date === ymd() ? 'today' : 'this day'}`}</button>
    <p class="small muted">${st.dayDone[date] ? 'This day counts in your averages and the 2-week check-in. Tap to undo.' : dayFull(date) ? 'This day already looks complete, so it counts in your averages and the 2-week check-in.' : 'Tap when everything you ate is in. Until then this day looks incomplete and is left out of your averages and the 2-week check-in.'}</p></section>` : ''}`;

  const mount = (root) => {
  attachSwipe(root, {
    left: (id) => deleteEntry(date, id, rerender),
    right: (id) => root.querySelector(`.entry[data-id="${id}"]`)?.click(),
  });
  // Home-screen "Log food" shortcut lands here with ?add=1.
  fillMealThumbs(root, date, rerender);
  if (params.add) { history.replaceState(null, '', '#/food'); openAdd(date, date === ymd() ? guessMeal() : 'snack', rerender); }
  delegate(root, {
    prev: () => { location.hash = `#/food?d=${addDays(date, -1)}`; },
    next: () => { location.hash = `#/food?d=${addDays(date, 1)}`; },
    add: (el) => openAdd(date, el.dataset.meal, rerender),
    edit: (el) => {
      const e = entries.find((x) => x.id === el.dataset.id);
      const food = foodById(e.foodId) || { id: e.foodId, name: e.name, per100: entryPer100(e), units: [], src: { label: 'Deleted food' }, gone: true };
      openPortion(food, { date, meal: e.meal, entry: e }, rerender);
    },
    daydone: () => { update((s) => { if (s.dayDone[date]) delete s.dayDone[date]; else s.dayDone[date] = true; }); rerender(); },
    copymeal: (el) => copyFrom(addDays(date, -1), date, el.dataset.meal, rerender),
    copyfrom: () => openCopyFrom(date, rerender),
    mealphoto: (el) => takeMealPhoto(date, el.dataset.meal, rerender),
    usesaved: (el) => useSaved(date, el.dataset.id, el.dataset.meal, rerender),
    savemeal: (el) => saveMeal(date, el.dataset.meal, rerender),
    saved: () => openSavedMeals(date, rerender),
    scan: () => scanFlow(date, rerender),
    custom: () => openCustomFood({}, (food) => openPortion(food, { date, meal: guessMeal() }, rerender)),
    pickfood: (el) => openPortion(foodById(el.dataset.id), { date, meal: date === ymd() ? guessMeal() : 'snack' }, rerender),
  });
  };
  return { html, mount };
}

// Per-100 g values a logged entry was saved with (its food may have changed or been deleted since).
function entryPer100(e) {
  const g = e.grams > 0 ? e.grams : 100;
  return Object.fromEntries(['kcal', 'p', 'c', 'f'].map((k) => [k, ((e[k] || 0) / g) * 100]));
}

// "(100 g)" after an amount. Quick adds have no real weight, so nothing is shown.
function gramsNote(e) {
  return e.unit === 'g' || isQuick(foodById(e.foodId)) ? '' : ` (${n0(e.grams)} g)`;
}

export function guessMeal() {
  const h = new Date().getHours();
  return h < 10 ? 'breakfast' : h < 15 ? 'lunch' : h < 21 ? 'dinner' : 'snack';
}

function copyFrom(src, dst, meal, rerender) {
  const items = dayEntries(src).filter((e) => !meal || e.meal === meal);
  if (!items.length) return toast(`Nothing logged ${meal ? 'for that meal ' : ''}on ${prettyDate(src).toLowerCase()}.`);
  addEntries(dst, items, `Copied ${items.length} item${items.length > 1 ? 's' : ''}.`, rerender);
}

// Add copies of entries to a day, with an Undo toast. into: force all items into one meal.
export function addEntries(date, items, msg, rerender, into = null) {
  const recs = items.map(({ id: _id, ...e }) => ({ ...e, id: uid(), meal: into || e.meal }));
  const ids = new Set(recs.map((r) => r.id));
  update((s) => { s.foodLog[date] = [...(s.foodLog[date] || []), ...recs]; });
  toast(msg, 0, { label: 'Undo', fn: () => { update((s) => { s.foodLog[date] = (s.foodLog[date] || []).filter((e) => !ids.has(e.id)); }); rerender(); } });
  rerender();
}

// Delete one logged item, with an Undo toast that puts it back in the same place.
export function deleteEntry(date, id, rerender) {
  const list = get().foodLog[date] || [];
  const idx = list.findIndex((e) => e.id === id);
  if (idx < 0) return;
  const entry = list[idx];
  update((s) => { s.foodLog[date] = (s.foodLog[date] || []).filter((e) => e.id !== id); });
  toast(`Deleted ${entry.name}.`, 0, { label: 'Undo', fn: () => {
    update((s) => { const l = [...(s.foodLog[date] || [])]; l.splice(Math.min(idx, l.length), 0, entry); s.foodLog[date] = l; });
    rerender();
  } });
  rerender();
}

// Saved meals shown as one-tap chips under a meal: ones saved from that meal (older ones without a meal show everywhere).
export function savedFor(meal, limit = 4) {
  return get().savedMeals.filter((m) => !m.meal || m.meal === meal).slice(0, limit);
}

function useSaved(date, id, meal, rerender) {
  const m = get().savedMeals.find((x) => x.id === id);
  if (!m) return;
  addEntries(date, m.items, `Added "${m.name}".`, rerender, meal);
}

// Pick any earlier day, tick the items, copy them into `dst`.
function openCopyFrom(dst, rerender) {
  let src = addDays(dst, -1);
  sheet(`<h2>Copy from a day</h2>
    <div class="row gap cp-nav"><button class="btn icon" data-act="cprev" aria-label="Earlier day">‹</button>
    <input type="date" class="cp-d" max="${addDays(ymd(), 0)}"><button class="btn icon" data-act="cnext" aria-label="Later day">›</button></div>
    <div class="cp-list"></div>
    ${field('Put them in', `<select class="cp-into"><option value="">The same meals</option>${MEALS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>`)}
    <button class="btn primary grow cp-go" data-act="go">Copy</button>`, (el, close) => {
    const list = el.querySelector('.cp-list'), di = el.querySelector('.cp-d'), go = el.querySelector('.cp-go');
    const items = () => dayEntries(src);
    const count = () => {
      const n = el.querySelectorAll('.cp-i:checked').length;
      go.textContent = n ? `Copy ${n} item${n > 1 ? 's' : ''} to ${prettyDate(dst).toLowerCase()}` : 'Nothing selected';
      go.disabled = !n;
    };
    const draw = () => {
      di.value = src;
      const es = items();
      list.innerHTML = es.length ? MEALS.map(([k, l]) => {
        const g = es.filter((e) => e.meal === k);
        if (!g.length) return '';
        const t = sumEntries(g);
        return `<div class="cp-meal"><label class="cp-h"><input type="checkbox" class="cp-m" data-meal="${k}" checked> <b>${l}</b> <span class="muted small">${n0(t.kcal)} kcal · ${t.p} g P</span></label>
          ${g.map((e) => `<label class="cp-row"><input type="checkbox" class="cp-i" data-id="${e.id}" data-meal="${k}" checked><span>${esc(e.name)} <small class="muted">${n1(e.qty)} ${esc(e.unit)} · ${n0(e.kcal)} kcal</small></span></label>`).join('')}</div>`;
      }).join('') : `<p class="muted">Nothing logged on ${esc(prettyDate(src).toLowerCase())}.</p>`;
      count();
    };
    list.onchange = (e) => {
      if (e.target.classList.contains('cp-m')) list.querySelectorAll(`.cp-i[data-meal="${e.target.dataset.meal}"]`).forEach((c) => { c.checked = e.target.checked; });
      count();
    };
    di.onchange = () => { if (di.value) { src = di.value; draw(); } };
    delegate(el, {
      cprev: () => { src = addDays(src, -1); draw(); },
      cnext: () => { if (src < ymd()) { src = addDays(src, 1); draw(); } },
      go: () => {
        const ids = new Set([...el.querySelectorAll('.cp-i:checked')].map((c) => c.dataset.id));
        const picked = items().filter((e) => ids.has(e.id));
        if (!picked.length) return;
        close();
        addEntries(dst, picked, `Copied ${picked.length} item${picked.length > 1 ? 's' : ''} from ${prettyDate(src).toLowerCase()}.`, rerender, el.querySelector('.cp-into').value || null);
      },
    });
    draw();
  });
}

// Swipe a .swipe-row left/right past 35% of its width. Vertical scrolling still works (touch-action: pan-y).
export function attachSwipe(root, { left, right }) {
  let st = null, swallowClick = false;
  // #app is reused across screens: drop the previous screen's listeners first.
  root._swipeAbort?.abort();
  const ac = new AbortController(); root._swipeAbort = ac;
  const on = (type, fn, capture = false) => root.addEventListener(type, fn, { signal: ac.signal, capture });
  on('pointerdown', (e) => {
    const row = e.target.closest('.swipe-row');
    if (!row || e.button > 0) return;
    st = { row, el: row.firstElementChild, x: e.clientX, y: e.clientY, dx: 0, on: false, id: row.firstElementChild.dataset.id, pid: e.pointerId };
  });
  on('pointermove', (e) => {
    if (!st || e.pointerId !== st.pid) return;
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!st.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { st = null; return; }
      if (Math.abs(dx) < 12) return;
      st.on = true; st.row.classList.add('swiping');
      try { st.row.setPointerCapture(e.pointerId); } catch {}
    }
    st.dx = dx;
    st.el.style.transform = `translateX(${dx}px)`;
    st.row.dataset.dir = dx < 0 ? 'left' : 'right';
    st.row.classList.toggle('armed', Math.abs(dx) > st.row.offsetWidth * 0.35);
  });
  const end = () => {
    if (!st) return;
    const s = st; st = null;
    if (!s.on) return;
    swallowClick = true; setTimeout(() => { swallowClick = false; }, 350);
    const w = s.row.offsetWidth, go = Math.abs(s.dx) > w * 0.35;
    s.row.classList.remove('swiping', 'armed');
    if (go && s.dx < 0) {
      s.el.style.transition = 'transform .18s ease-in';
      s.el.style.transform = `translateX(${-w}px)`;
      setTimeout(() => left(s.id), 170);
    } else {
      s.el.style.transition = 'transform .18s ease-out';
      s.el.style.transform = '';
      setTimeout(() => { s.el.style.transition = ''; delete s.row.dataset.dir; }, 200);
      if (go) setTimeout(() => { swallowClick = false; right(s.id); }, 120);
    }
  };
  on('pointerup', end);
  on('pointercancel', end);
  on('click', (e) => { if (swallowClick && e.target.closest('.swipe-row')) { e.stopPropagation(); e.preventDefault(); } }, true);
}

function saveMeal(date, meal, rerender) {
  const items = dayEntries(date).filter((e) => e.meal === meal);
  const name = prompt('Name this meal (e.g. "Usual breakfast")', '');
  if (!name) return;
  update((s) => { s.savedMeals.unshift({ id: uid(), name: name.trim(), meal, items: items.map(({ id, meal: _m, ...rest }) => rest) }); });
  toast('Meal saved.');
  rerender();
}

function openSavedMeals(date, rerender) {
  const meals = get().savedMeals;
  sheet(`<h2>Saved meals</h2>${meals.length ? meals.map((m) => {
    const t = sumEntries(m.items);
    return `<div class="saved"><div><b>${esc(m.name)}</b><small class="muted">${m.items.length} items · ${n0(t.kcal)} kcal · ${t.p} g P</small></div>
    <div class="row gap wrap">${MEALS.map(([k, l]) => `<button class="btn sm" data-act="use" data-id="${m.id}" data-meal="${k}">${l}</button>`).join('')}<button class="btn sm ghost danger" data-act="del" data-id="${m.id}">Delete</button></div></div>`;
  }).join('') : '<p class="muted">No saved meals yet. Log a meal, then tap ☆ Save under it.</p>'}`, (el, close) => delegate(el, {
    use: (b) => {
      close(); useSaved(date, b.dataset.id, b.dataset.meal, rerender);
    },
    del: (b) => {
      if (!confirm('Delete this saved meal?')) return;
      update((s) => { s.savedMeals = s.savedMeals.filter((x) => x.id !== b.dataset.id); });
      close(); openSavedMeals(date, rerender);
    },
  }));
}

let sortFilling = false; // search order chosen in the add sheet; kept until the app is closed

// collect: instead of logging, hand the finished entry to this function (plate and recipe builder).
export function openAdd(date, meal, rerender, collect = null) {
  let cui = '';
  sheet(`<h2>Add to ${collect ? 'your plate' : MEALS.find((m) => m[0] === meal)[1].toLowerCase()}</h2>
    <input class="search" type="search" placeholder="Search: nasi padang, kfc, pho, ramen…" autocomplete="off">
    <div class="chips">${['', ...Object.keys(CUISINES)].map((c) => `<button class="chip ${c === '' ? 'on' : ''}" data-act="cui" data-c="${c}">${c ? CUISINES[c] : 'All'}</button>`).join('')}</div>
    <button class="btn sm fill-sort" data-act="sort"></button>
    <div class="results"></div>
    <div class="row gap"><button class="btn sm" data-act="quick">⚡ Quick add</button><button class="btn sm" data-act="scan">▦ Scan barcode</button><button class="btn sm" data-act="custom">＋ Custom food</button></div>`,
  (el, close) => {
    const input = el.querySelector('.search');
    const res = el.querySelector('.results');
    const draw = () => {
      const sortBtn = el.querySelector('.fill-sort');
      sortBtn.textContent = sortFilling ? 'Sorted by: most filling' : 'Sorted by: best match';
      sortBtn.setAttribute('aria-pressed', sortFilling);
      const found = searchFoods(input.value, cui, sortFilling ? Infinity : 60);
      const list = (sortFilling ? sortByFilling(found) : found).slice(0, 60);
      const loose = found.loose && list.length ? `<p class="small muted loose">No exact match for “${esc(input.value.trim())}”. Similar foods:</p>` : '';
      res.innerHTML = list.length ? loose + list.map((f) => {
        const u = unitsFor(f)[0];
        const nn = nutrientsFor(f, u.g);
        return `<button class="food ft-row ft-${foodTypeOf(f)}" data-act="pick" data-id="${esc(f.id)}"><span>${esc(f.name)} ${ftag(foodTypeOf(f))}${flagChip(f)}${f.brand ? ` <small class="muted">${esc(f.brand)}</small>` : ''}<small class="muted">1 ${esc(u.u)}${u.u === 'g' || isQuick(f) ? '' : ` ≈ ${n0(u.g)} g`}${srcTag(f) ? ` · ${esc(srcTag(f))}` : ''}${fillingTag(f)}</small></span><span>${n0(nn.kcal)}<small class="muted">${n1(nn.p)} P</small></span></button>`;
      }).join('') : `<p class="muted">${foodsLoaded() ? 'No match. Try another word, or quick add it with your best guess:' : 'Loading the full food list…'}</p>${input.value.trim() ? `<button class="btn primary" data-act="quick">⚡ Quick add “${esc(input.value.trim())}”</button>` : ''}`;
      if (!foodsLoaded()) res.insertAdjacentHTML('beforeend', '<p class="small muted">Loading more foods…</p>');
    };
    input.oninput = draw;
    const onLoaded = () => { if (el.isConnected) draw(); else window.removeEventListener('foods-loaded', onLoaded); };
    window.addEventListener('foods-loaded', onLoaded);
    draw();
    setTimeout(() => input.focus(), 50);
    delegate(el, {
      cui: (b) => { cui = b.dataset.c; el.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b)); draw(); },
      sort: () => { sortFilling = !sortFilling; draw(); res.scrollTop = 0; },
      pick: (b) => { close(); openPortion(foodById(b.dataset.id), { date, meal, collect }, rerender); },
      scan: () => { close(); scanFlow(date, rerender, meal, collect); },
      custom: () => { close(); openCustomFood({}, (food) => openPortion(food, { date, meal, collect }, rerender)); },
      quick: () => { const name = input.value.trim(); close(); openQuickAdd(date, meal, name, rerender, collect); },
    });
  });
}

// Log something that isn't in the list with a best guess: name + kcal (+ protein). Saved to My foods for next time.
export function openQuickAdd(date, meal, name, rerender, collect = null) {
  sheet(`<h2>Quick add</h2>
    <p class="small muted">Your best guess for what you ate. It's saved to My foods so you can find it next time.</p>
    ${field('Name', `<input class="nm" value="${esc(name || '')}" placeholder="e.g. bokkenpootje">`)}
    <div class="grid4">
      ${field('kcal', '<input class="k" type="number" inputmode="decimal">')}
      ${field('Protein g', '<input class="p" type="number" inputmode="decimal">')}
      ${field('Carbs g', '<input class="c" type="number" inputmode="decimal" placeholder="opt.">')}
      ${field('Fat g', '<input class="f" type="number" inputmode="decimal" placeholder="opt.">')}
    </div>
    ${field('Amount eaten', '<input class="qn" type="number" inputmode="decimal" value="1" step="0.5" min="0">')}
    <p class="small muted">Values above are for 1 piece / serving.</p>
    ${field('Meal', `<select class="m">${MEALS.map(([k, l]) => `<option value="${k}" ${k === meal ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
    <button class="btn primary" data-act="save">Add</button>`,
  (el, close) => {
    setTimeout(() => el.querySelector(name ? '.k' : '.nm').focus(), 50);
    delegate(el, {
      save: () => {
        const v = (c) => parseFloat(el.querySelector(c).value);
        const nm = el.querySelector('.nm').value.trim();
        const k = v('.k');
        const qty = v('.qn');
        if (!nm || !(k >= 0) || !(qty > 0)) return toast('Name, kcal and amount are needed.');
        if (k > 3000 && !confirm(`${n0(k)} kcal for one serving. Is that right?`)) return;
        const [p, c, f] = ['.p', '.c', '.f'].map((x) => v(x) || 0);
        // Nominal 100 g per serving, so per100 = per-serving values.
        const food = {
          id: 'my_' + uid(), name: nm, aka: 'quick', cui: 'MINE', per100: { kcal: k, p, c, f },
          units: [{ u: 'serving', g: 100 }], src: { type: 'est', label: 'My quick-add estimate' },
        };
        const nn = nutrientsFor(food, 100 * qty);
        const rec = { id: uid(), meal: el.querySelector('.m').value, foodId: food.id, name: nm, qty, unit: 'serving', grams: Math.round(100 * qty), ...nn };
        update((s) => {
          s.customFoods.unshift(food);
          if (!collect) s.foodLog[date] = [...(s.foodLog[date] || []), rec];
          s.recent = [food.id, ...s.recent.filter((x) => x !== food.id)].slice(0, 30);
        });
        close(); if (collect) collect(rec); else rerender();
      },
    });
  });
}

// start: {qty, unit} to open with (your usual portion).
export function openPortion(food, { date, meal, entry, collect = null, start = null }, rerender) {
  const quick = isQuick(food);
  const custom = !food.gone && String(food.cui) === 'MINE';
  let units = unitsFor(food);
  let unit = entry ? entry.unit : units[0].u;
  let qty = entry ? entry.qty : 1;
  let per100 = food.per100;
  let changed = false; // the food's numbers or portion differ from what this entry was saved with
  if (entry) {
    // An old entry keeps the grams and values it was saved with; only the amount you change here changes it.
    if (quick && unit === 'g') { unit = units[0].u; qty = +(entry.grams / 100).toFixed(2); } // quick adds were once editable in grams
    const g0 = entry.grams > 0 ? entry.grams : 100;
    const now = units.find((u) => u.u === unit);
    const was = unit === 'g' ? 1 : g0 / (qty || 1);
    per100 = entryPer100(entry);
    changed = !food.gone && (!now || Math.abs(now.g - was) > 0.6 / (qty || 1) || Math.abs(per100.kcal - food.per100.kcal) * g0 > 150);
    units = now ? units.map((u) => (u === now ? { ...u, g: was } : u)) : [{ u: unit, g: was }, ...units];
  }
  if (!entry && start && units.some((u) => u.u === start.unit)) ({ unit, qty } = start);
  else if (!entry && unit === 'g') qty = 100;
  const g = () => (units.find((u) => u.u === unit)?.g ?? 1) * qty;
  sheet(`<h2>${esc(food.name)}</h2>
    ${changed ? '<p class="flagnote small usenow">This food or its portion was changed after you logged it. This entry keeps its old numbers. <button class="btn sm" data-act="usenow">Use the new numbers</button></p>' : ''}
    ${mismatchNote(food)}
    ${flagNote(food)}
    ${fillingNote(food)}
    <p class="small muted">Source: ${food.src?.url ? `<a href="${esc(food.src.url)}" target="_blank" rel="noopener">${esc(food.src.label)}</a>` : esc(food.src?.label || 'unknown')}${food.src?.type === 'est' ? ` ⚠️ Estimate, not official.${quick ? '' : ' Check a label if you can, and edit grams per unit to match your portions.'}` : ''}${custom ? ' · <a href="#" data-act="editfood">edit food</a>' : ''}${food.cui === 'PACK' ? ' · <a href="#" data-act="fixlabel">my pack says otherwise</a>' : ''}</p>
    <div class="portion">
      <div class="qty"><button class="btn icon" data-act="minus">−</button><input type="number" inputmode="decimal" step="0.5" min="0" class="q" value="${qty}"><button class="btn icon" data-act="plus">＋</button></div>
      <select class="u">${units.map((u) => `<option value="${esc(u.u)}" ${u.u === unit ? 'selected' : ''}>${esc(u.u)}</option>`).join('')}</select>
    </div>
    <p class="small grams"></p>
    <div class="nut card"></div>
    <div ${collect ? 'hidden' : ''}>${field('Meal', `<select class="m">${MEALS.map(([k, l]) => `<option value="${k}" ${k === meal ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}</div>
    <div class="row gap"><button class="btn primary grow" data-act="save">${entry ? 'Save' : 'Add'}</button>${entry ? '<button class="btn danger" data-act="del">Delete</button>' : ''}</div>`,
  (el, close) => {
    const q = el.querySelector('.q'), us = el.querySelector('.u');
    const draw = () => {
      qty = Math.max(0, parseFloat(q.value) || 0);
      unit = us.value;
      const uu = units.find((u) => u.u === unit);
      el.querySelector('.grams').innerHTML = unit === 'g' || quick ? '' : `1 ${esc(unit)} ≈ <b>${n0(uu.g)} g</b>${get().checked[food.id]?.unit === unit ? ' (weighed ✓)' : uu.edited ? ' (your value)' : ' (estimate)'} · <a href="#" data-act="editg">edit grams</a>`;
      const nn = nutrientsFor({ per100 }, g());
      el.querySelector('.nut').innerHTML = `<div class="nutrow"><div><b>${n0(nn.kcal)}</b><small>kcal</small></div><div><b>${n1(nn.p)}</b><small>protein</small></div><div><b>${n1(nn.c)}</b><small>carbs</small></div><div><b>${n1(nn.f)}</b><small>fat</small></div></div>${quick ? '' : `<small class="muted">${n0(g())} g total</small>`}`;
    };
    q.oninput = draw; us.onchange = () => { if (us.value === 'g' && unit !== 'g') { q.value = Math.round(g()); } else if (unit === 'g' && us.value !== 'g') { q.value = 1; } draw(); };
    draw();
    delegate(el, {
      minus: () => { q.value = Math.max(0, (parseFloat(q.value) || 0) - (unit === 'g' ? 10 : 0.5)); draw(); },
      plus: () => { q.value = (parseFloat(q.value) || 0) + (unit === 'g' ? 10 : 0.5); draw(); },
      editg: () => {
        const uu = units.find((u) => u.u === unit);
        const v = parseFloat(prompt(`How many grams is 1 ${unit} for you?`, Math.round(uu.g)));
        if (!(v > 0)) return;
        uu.g = v; uu.edited = true;
        update((s) => { s.unitGrams[food.id] = { ...(s.unitGrams[food.id] || {}), [unit]: v }; if (s.checked[food.id]?.unit === unit) delete s.checked[food.id]; });
        draw();
      },
      save: () => {
        if (!(qty > 0)) return toast('Enter an amount.');
        const nn = nutrientsFor({ per100 }, g());
        if (nn.kcal > 3000 && !confirm(`${n0(nn.kcal)} kcal for one item. Is the amount right?`)) return;
        const m = el.querySelector('.m').value;
        const same = entry && entry.unit === unit && entry.qty === qty && per100 !== food.per100 && Math.abs(g() - entry.grams) < 1;
        const rec = same ? { ...entry, meal: m } : { id: entry?.id || uid(), meal: m, foodId: food.id, name: food.name, qty, unit, grams: Math.round(g()), ...nn };
        if (collect) { close(); collect(rec); return; }
        update((s) => {
          const list = s.foodLog[date] || [];
          s.foodLog[date] = entry ? list.map((e) => (e.id === entry.id ? rec : e)) : [...list, rec];
          s.recent = [food.id, ...s.recent.filter((x) => x !== food.id)].slice(0, 30);
        });
        close(); rerender();
      },
      usenow: () => {
        per100 = food.per100;
        const fresh = unitsFor(food);
        if (!fresh.find((u) => u.u === unit)) { q.value = 1; unit = fresh[0].u; us.innerHTML = fresh.map((u) => `<option value="${esc(u.u)}">${esc(u.u)}</option>`).join(''); }
        units = fresh;
        el.querySelector('.usenow').remove();
        draw();
      },
      editfood: () => { close(); openEditFood(food, (f) => openPortion(f, { date, meal, entry, collect, start }, rerender)); },
      fixlabel: () => { close(); openCustomFood({ barcode: food.src.code, name: food.name, per100: food.per100, serving: units[0]?.u === 'g' ? '' : units[0]?.g, why: 'Volunteers typed these numbers. Copy the ones on your pack; scanning it uses yours from then on.' }, (f) => openPortion(f, { date, meal, entry, collect, start }, rerender)); },
      del: () => { close(); if (collect) collect(null); else deleteEntry(date, entry.id, rerender); },
    });
  });
}

// Numbers come from label inputs; NaN = left empty. Returns false (and says why) if they can't be saved.
function numbersOk(per100) {
  const r = checkPer100(per100);
  if (r.error) { toast(r.error, 6000); return false; }
  return !r.warn || confirm(`${r.warn}\n\nSave it anyway?`);
}
const orZero = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v || 0]));
const val = (x) => (x == null || Number.isNaN(x) ? '' : Math.round(x * 100) / 100);

// pre: {barcode, name, brand, per100 (what Open Food Facts had), serving, why (reason the label is needed)}
export function openCustomFood(pre, done) {
  const has = pre.per100 || {};
  sheet(`<h2>${pre.why ? 'Check against the label' : pre.barcode ? 'Product not found: enter label' : 'Custom food'}</h2>
    ${pre.why ? `<p class="flagnote doubt small">${esc(pre.why)}</p>` : ''}
    <p class="small muted">Copy the numbers from the nutrition label (Informasi Nilai Gizi).</p>
    ${field('Name', `<input class="nm" value="${esc(pre.name || '')}" placeholder="e.g. Greenfields yoghurt">`)}
    ${field('Values are', `<select class="basis"><option value="serving">per serving (takaran saji)</option><option value="100" ${pre.per100 ? 'selected' : ''}>per 100 g / 100 ml</option></select>`)}
    ${field('Serving size (g or ml)', `<input class="sv" type="number" inputmode="decimal" value="${pre.serving || ''}">`)}
    ${numberFields(has)}
    ${field('Barcode (optional)', `<input class="bc" inputmode="numeric" value="${esc(pre.barcode || '')}">`)}
    <button class="btn primary" data-act="save">Save food</button>`,
  (el, close) => delegate(el, {
    save: () => {
      const v = (c) => parseFloat(el.querySelector(c).value);
      const name = el.querySelector('.nm').value.trim();
      const basis = el.querySelector('.basis').value;
      const sv = v('.sv');
      if (!name) return toast('Give it a name.');
      if (basis === 'serving' && !(sv > 0)) return toast('Serving size is needed for values per serving.');
      const mult = basis === 'serving' ? 100 / sv : 1;
      const per100 = { kcal: v('.k') * mult, p: v('.p') * mult, c: v('.c') * mult, f: v('.f') * mult };
      if (!numbersOk(per100)) return;
      const food = {
        id: 'my_' + uid(), name, aka: '', cui: 'MINE', barcode: el.querySelector('.bc').value.trim() || undefined, brand: pre.brand || undefined,
        per100: orZero(per100),
        units: sv > 0 ? [{ u: 'serving', g: sv }] : [], src: { type: 'label', label: 'My entry from the package label' },
      };
      update((s) => { s.customFoods.unshift(food); });
      close(); done(food);
    },
  }));
}

function numberFields(x) {
  return `<div class="grid4">
      ${field('kcal', `<input class="k" type="number" inputmode="decimal" value="${val(x.kcal)}">`)}
      ${field('Protein g', `<input class="p" type="number" inputmode="decimal" value="${val(x.p)}">`)}
      ${field('Carbs g', `<input class="c" type="number" inputmode="decimal" value="${val(x.c)}">`)}
      ${field('Fat g', `<input class="f" type="number" inputmode="decimal" value="${val(x.f)}">`)}
    </div>`;
}

// Fix one of your own foods. Days already logged keep the numbers they were saved with.
export function openEditFood(food, done) {
  if (food.recipe) { // recipes are changed through their ingredients
    update((s) => { s.draft = { id: food.id, name: food.name, ...structuredClone(food.recipe) }; });
    location.hash = '#/build';
    return;
  }
  const quick = isQuick(food);
  const u0 = food.units[0];
  const sv = quick ? 100 : u0?.g; // quick adds: nominal 100 g, so per100 = per serving
  const k = sv > 0 ? sv / 100 : 1;
  const shown = Object.fromEntries(Object.entries(food.per100).map(([n, v]) => [n, v * k]));
  sheet(`<h2>Edit food</h2>
    ${field('Name', `<input class="nm" value="${esc(food.name)}">`)}
    <p class="small muted">${quick ? 'Values for 1 serving.' : sv > 0 ? `Values for 1 ${esc(u0.u)}.` : 'Values per 100 g / 100 ml.'}</p>
    ${!quick && sv > 0 ? field(`Size of 1 ${esc(u0.u)} (g or ml)`, `<input class="sv" type="number" inputmode="decimal" value="${val(sv)}">`) : ''}
    ${numberFields(shown)}
    <p class="small muted">Used from now on. Meals you already logged keep their numbers; open one to switch it over.</p>
    <div class="row gap"><button class="btn primary grow" data-act="save">Save</button><button class="btn danger" data-act="del">Delete</button></div>`,
  (el, close) => delegate(el, {
    save: () => {
      const v = (c) => parseFloat(el.querySelector(c)?.value);
      const name = el.querySelector('.nm').value.trim();
      if (!name) return toast('Give it a name.');
      const size = quick ? 100 : sv > 0 ? v('.sv') : 100;
      if (!(size > 0)) return toast('Enter the serving size.');
      const per100 = { kcal: v('.k') * (100 / size), p: v('.p') * (100 / size), c: v('.c') * (100 / size), f: v('.f') * (100 / size) };
      if (quick ? !(per100.kcal >= 0) : !numbersOk(per100)) { if (quick) toast('Calories are missing.'); return; }
      let saved = null;
      update((s) => {
        s.customFoods = s.customFoods.map((f) => {
          if (f.id !== food.id) return f;
          const units = !quick && sv > 0 ? f.units.map((u, i) => (i ? u : { ...u, g: size })) : f.units;
          saved = { ...f, name, per100: orZero(per100), units };
          return saved;
        });
        const own = s.unitGrams[food.id];
        if (own && u0 && size !== sv) delete own[u0.u]; // the new size replaces an earlier "edit grams"
      });
      close(); toast('Food updated.'); done(saved || food);
    },
    del: () => { if (deleteFood(food)) { close(); done(null); } },
  }));
}

export function deleteFood(food) {
  if (!confirm(`Delete "${food.name}" from My foods? Days you already logged keep it.`)) return false;
  update((s) => { s.customFoods = s.customFoods.filter((f) => f.id !== food.id); s.recent = s.recent.filter((x) => x !== food.id); delete s.unitGrams[food.id]; delete s.checked[food.id]; });
  return true;
}

export async function scanFlow(date, rerender, meal = guessMeal(), collect = null) {
  const log = (f) => openPortion(f, { date, meal, collect }, rerender);
  openScanner(async (code) => {
    const hit = get().customFoods.find((f) => f.barcode === code) || foodById('off_' + code); // your own first, then the built-in packaged list (works offline)
    if (hit) return log(hit);
    toast('Looking up ' + code + '…');
    try {
      const food = await lookupBarcode(code);
      if (!food) return openCustomFood({ barcode: code }, log);
      const r = checkPer100(food.per100);
      if (r.error || r.warn) {
        return openCustomFood({ barcode: code, name: food.name, brand: food.brand, per100: food.per100, serving: food.units[0]?.g, why: `Open Food Facts looks incomplete or wrong: ${r.error || r.warn} Copy the numbers from the pack.` }, log);
      }
      update((s) => { s.customFoods.unshift({ ...food, per100: orZero(food.per100) }); });
      log(food);
    } catch (e) {
      if (e instanceof StorageFullError) throw e;
      toast('Lookup failed (offline?). Enter the label instead.');
      openCustomFood({ barcode: code }, log);
    }
  });
}

// ---- "Low value" / "Watch" flags (information only; logging stays allowed, no XP effect) ----
function flagChip(f) {
  const fl = foodFlag(f);
  const doubt = kcalMismatch(f) ? ` <span class="flag doubt">${MISMATCH_LABEL}</span>` : '';
  return doubt + (fl ? ` <span class="flag ${fl.level}">${FLAG_LABEL[fl.level]}</span>` : '');
}

function mismatchNote(food) {
  const m = kcalMismatch(food);
  return m ? `<p class="flagnote doubt small"><b>${MISMATCH_LABEL}</b> The source lists ${n0(m.kcal)} kcal per 100 g, but its protein, fat and carbs add up to about ${n0(m.macros)}. One of them is probably wrong, so pick a similar food if you can.</p>` : '';
}

function flagNote(food) {
  const fl = foodFlag(food);
  if (!fl) return '';
  const sv = swapSaving(food, fl, foodById);
  return `<p class="flagnote ${fl.level} small"><b>${FLAG_LABEL[fl.level]}</b> ${esc(fl.why)}<br>Swap: ${esc(fl.swap.text)}${sv ? ` ≈ ${n0(sv.kcal)} kcal less per ${esc(sv.unit)} (est.)` : ''}</p>`;
}

// ---- "Filling" label: fullness per calorie, an estimate (js/filling.js) ----
function fillingTag(f) {
  const v = filling(f);
  return v ? ` · <b class="fill-${v}">Filling: ${FILLING_LABEL[v]}</b>` : '';
}

function fillingNote(food) {
  const v = filling(food);
  return v ? `<p class="small"><b class="fill-${v}">Filling: ${FILLING_LABEL[v]}</b> ${FILLING_WHY[v]} <span class="muted">Estimate from calories, protein and fat.</span></p>` : '';
}
