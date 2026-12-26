// Plate and recipe builder (#/build): collect ingredients with a running total, then log them as a plate
// or save them as a recipe you log by the serving.
import { get, update, uid } from './store.js';
import { sumEntries, ymd } from './calc.js';
import { foodById } from './data.js';
import { MEALS, guessMeal, openAdd, openPortion, addEntries, deleteFood, prettyDate } from './food.js';
import { recipeFood, perServing } from './recipecore.js';
import { esc, n0, n1, delegate, toast, field, sheet } from './ui.js';

const blank = () => ({ name: '', items: [], servings: 1, weight: null });
const draft = () => get().draft || blank();
const change = (fn) => update((s) => { s.draft = s.draft || blank(); fn(s.draft); });

function perText(d) {
  const per = perServing(d.items, d.servings);
  const raw = d.items.reduce((a, e) => a + (e.grams || 0), 0);
  return `1 serving: <b>${n0(per.kcal)} kcal</b>, ${per.p} g protein, ${n0((d.weight || raw) / Math.max(0.25, d.servings))} g`;
}

export function renderBuild(params, rerender) {
  const d = draft();
  const date = params.d && params.d <= ymd() ? params.d : ymd();
  const t = sumEntries(d.items);
  const html = `<header class="top"><a class="icon" href="${d.id ? '#/myfoods' : '#/food'}" aria-label="Back">‹</a><h1>${d.id ? 'Edit recipe' : 'Plate or recipe'}</h1><span></span></header>
  <section class="card">
    <div class="kcal-row"><div><b class="big">${n0(t.kcal)}</b><span class="muted"> kcal</span></div><div class="muted small">P ${t.p} · C ${t.c} · F ${t.f} g</div></div>
    ${d.items.map((e) => `<div class="row between"><button class="entry grow" data-act="item" data-id="${esc(e.id)}"><span>${esc(e.name)}<small class="muted">${n1(e.qty)} ${esc(e.unit)}${e.unit === 'g' ? '' : ` (${n0(e.grams)} g)`}</small></span><span>${n0(e.kcal)}<small class="muted">${n1(e.p)} P</small></span></button><button class="btn icon ghost sm" data-act="drop" data-id="${esc(e.id)}" aria-label="Remove ${esc(e.name)}">✕</button></div>`).join('') || '<p class="muted small">Add rice, side dishes and sauces one by one and watch the total. Cooking oil counts too: 1 tablespoon is about 120 kcal.</p>'}
    <button class="btn ${d.items.length ? '' : 'primary'}" style="margin-top:10px" data-act="add">＋ Add ${d.items.length ? 'another item' : 'the first item'}</button>
  </section>
  ${d.items.length ? `${d.id ? '' : `<section class="card"><h2>Eat it now</h2>
    <div class="row gap"><select class="m grow" aria-label="Meal">${MEALS.map(([k, l]) => `<option value="${k}" ${k === guessMeal() ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="btn primary grow" data-act="log">Log this plate</button></div>
    <p class="small muted">Adds every item to ${esc(prettyDate(date).toLowerCase())}.</p></section>`}
  <section class="card"><h2>${d.id ? 'Recipe' : 'Or save it as a recipe'}</h2>
    ${field('Name', `<input class="nm" value="${esc(d.name)}" placeholder="e.g. My chicken soup">`)}
    <div class="grid2">${field('Servings it makes', `<input class="sv" type="number" inputmode="decimal" min="0.25" step="0.5" value="${d.servings}">`)}
    ${field('Cooked weight g', `<input class="wt" type="number" inputmode="decimal" value="${d.weight || ''}" placeholder="optional">`)}</div>
    <p class="small per" aria-live="polite">${perText(d)}</p>
    <p class="small muted">Weigh the finished dish without the pot if you want to log it in grams later: water cooks in or out, so raw weights are off.</p>
    <button class="btn ${d.id ? 'primary' : ''}" data-act="recipe">${d.id ? 'Save changes' : 'Save recipe'}</button>
    ${d.id ? '<button class="btn danger" data-act="delrecipe">Delete recipe</button><p class="small muted">Meals you already logged keep their numbers.</p>' : ''}
  </section>
  <button class="btn ghost" data-act="clear">${d.id ? 'Stop editing' : 'Start again'}</button>` : ''}`;

  const mount = (root) => {
    const read = () => {
      const v = (c) => parseFloat(root.querySelector(c)?.value);
      change((x) => {
        x.name = root.querySelector('.nm')?.value.trim() ?? x.name;
        x.servings = v('.sv') > 0 ? Math.max(0.25, v('.sv')) : 1;
        x.weight = v('.wt') > 0 ? v('.wt') : null;
      });
    };
    const keep = () => { if (root.querySelector('.nm')) read(); };
    // Update the serving line in place: a redraw here would swallow the tap on the next button.
    root.querySelectorAll('.nm, .sv, .wt').forEach((i) => { i.oninput = () => { read(); root.querySelector('.per').innerHTML = perText(draft()); }; });
    const put = (rec) => { change((x) => { x.items = [...x.items, { ...rec, id: rec.id || uid() }]; }); rerender(); };
    delegate(root, {
      add: () => { keep(); openAdd(date, guessMeal(), rerender, put); },
      item: (b) => {
        keep();
        const e = d.items.find((x) => x.id === b.dataset.id);
        const g = e.grams > 0 ? e.grams : 100;
        const food = foodById(e.foodId) || { id: e.foodId, name: e.name, units: [], src: { label: 'Deleted food' }, gone: true, per100: Object.fromEntries(['kcal', 'p', 'c', 'f'].map((k) => [k, (e[k] / g) * 100])) };
        openPortion(food, { date, meal: guessMeal(), entry: e, collect: (rec) => { change((x) => { x.items = rec ? x.items.map((y) => (y.id === e.id ? { ...rec, id: e.id } : y)) : x.items.filter((y) => y.id !== e.id); }); rerender(); } }, rerender);
      },
      drop: (b) => { keep(); change((x) => { x.items = x.items.filter((y) => y.id !== b.dataset.id); }); rerender(); },
      log: () => {
        const meal = root.querySelector('.m').value, items = d.items;
        update((s) => { s.draft = null; });
        location.hash = `#/food?d=${date}`;
        addEntries(date, items, `Logged ${items.length} item${items.length === 1 ? '' : 's'}.`, rerender, meal);
      },
      recipe: () => {
        read();
        const x = draft();
        if (!x.name) { root.querySelector('.nm').focus(); return toast('Give the recipe a name.'); }
        const food = recipeFood({ ...x, id: x.id || 'my_' + uid() });
        if (food.per100.kcal > 905) return toast('The cooked weight is too low for these ingredients. Check it.', 5000);
        update((s) => {
          const i = s.customFoods.findIndex((f) => f.id === food.id);
          if (i >= 0) s.customFoods[i] = food; else s.customFoods.unshift(food);
          delete s.unitGrams[food.id]; delete s.checked[food.id]; // the serving weight comes from the recipe
          s.draft = null;
        });
        if (x.id) { toast('Recipe saved.'); location.hash = '#/myfoods'; return; }
        rerender();
        sheet(`<h2>${esc(food.name)}</h2><p>Saved. Find it by searching its name or under My foods.</p><div class="row gap"><button class="btn primary grow" data-act="now">Log a serving</button><button class="btn" data-act="later">Not now</button></div>`,
          (el, close) => delegate(el, { now: () => { close(); openPortion(food, { date, meal: guessMeal() }, () => { location.hash = `#/food?d=${date}`; }); }, later: close }));
      },
      delrecipe: () => { const f = foodById(d.id); if (f && !deleteFood(f)) return; update((s) => { s.draft = null; }); location.hash = '#/myfoods'; },
      clear: () => { if (!d.id && !confirm('Remove all items and start again?')) return; update((s) => { s.draft = null; }); if (d.id) location.hash = '#/myfoods'; else rerender(); },
    });
  };
  return { html, mount };
}
