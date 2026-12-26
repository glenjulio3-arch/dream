// What fits now (#/fits): foods and saved meals that fit the calories and protein still left today.
import { get } from './store.js';
import { allFoods, foodById, unitsFor } from './data.js';
import { nutrientsFor, sumEntries, ymd } from './calc.js';
import { dayTargets } from './targets.js';
import { MEALS, dayEntries, guessMeal, openPortion, addEntries, openAdd } from './food.js';
import { rankFits } from './fitscore.js';
import { filling } from './filling.js';
import { esc, n0, n1, delegate } from './ui.js';

let meal = null, all = false, from = 'all', shown = 12, last = '';

// Your usual portion of every food you logged.
function mine() {
  const by = new Map();
  for (const l of Object.values(get().foodLog)) for (const e of l) {
    const food = foodById(e.foodId);
    if (!food) continue;
    const x = by.get(food.id) || { food, count: 0, portions: {} };
    const k = `${e.qty}|${e.unit}`;
    x.count++; x.portions[k] = (x.portions[k] || 0) + 1;
    by.set(food.id, x);
  }
  return [...by.values()].map(({ food, count, portions }) => {
    const [k] = Object.entries(portions).sort((a, b) => b[1] - a[1])[0];
    const i = k.indexOf('|'), qty = +k.slice(0, i), unit = k.slice(i + 1);
    const u = unitsFor(food).find((x) => x.u === unit);
    return u && qty > 0 ? portion(food, qty, u, count) : null;
  }).filter(Boolean);
}
const portion = (food, qty, u, count = 0) => ({ food, qty, unit: u.u, count, ...nutrientsFor(food, u.g * qty) });

// Ready-to-eat dishes from the main list, in their normal household portion.
function ideas(have) {
  return allFoods().filter((f) => f._rank >= 2.7 && !have.has(f.id) && f.units?.length && (f.cui !== 'BASIC' || f.per100.p * 4 >= f.per100.kcal * 0.3) && f.cui !== 'DRINK')
    .map((f) => portion(f, 1, unitsFor(f)[0])).filter((x) => x.kcal >= 80);
}

export function renderFits(_p, rerender) {
  const today = ymd();
  if (last !== today + location.hash) { last = today + location.hash; meal = guessMeal(); shown = 12; }
  const tg = dayTargets(today), eaten = sumEntries(dayEntries(today));
  const left = tg.kcal - eaten.kcal, pLeft = tg.protein - eaten.p;
  const own = mine();
  const items = [];
  if (from !== 'ideas') {
    items.push(...own);
    for (const m of get().savedMeals) if (m.items?.length) items.push({ saved: m, count: 3, ...sumEntries(m.items) });
  }
  if (from !== 'mine') items.push(...ideas(new Set(own.map((x) => x.food.id))));
  const r = rankFits(items, { left, pLeft, meal, all, limit: 60 });
  const mealName = MEALS.find((m) => m[0] === meal)[1].toLowerCase();
  const line = r.mode === 'light'
    ? `<p>${left >= 0 ? `Only ${n0(left)} kcal left today` : `You are ${n0(-left)} kcal over today's target`}. One day like that changes very little, so don't skip meals to make up for it. Still hungry? These are lighter${pLeft > 0 ? ' and bring protein' : ''}.</p>`
    : `<p><b>${n0(left)} kcal</b> and <b>${n0(Math.max(0, pLeft))} g protein</b> to go today. ${all ? 'Showing anything that fits in all of it.' : `Showing up to ${n0(r.budget)} kcal for ${esc(mealName)}, so there is room for the rest of the day.`}</p>`;
  const row = (x, i) => `<button class="entry" data-act="pick" data-i="${i}"><span>${x.saved ? `☆ ${esc(x.saved.name)}` : esc(x.food.name)}<small class="muted">${x.saved ? `saved meal, ${x.saved.items.length} items` : `${n1(x.qty)} ${esc(x.unit)}${x.count ? ` · logged ${x.count}×` : ''}${filling(x.food) === 'high' ? ' · filling' : ''}${x.food.src?.type === 'est' ? ' · est.' : ''}`}</small></span><span>${n0(x.kcal)}<small class="muted">${n0(x.p)} g P</small></span></button>`;
  const html = `<header class="top"><a class="icon" href="#/food" aria-label="Back">‹</a><h1>What fits now</h1><span></span></header>
  <section class="card">${line}
    <div class="chips" style="flex-wrap:wrap">${MEALS.map(([k, l]) => `<button class="chip ${k === meal && !all ? 'on' : ''}" data-act="meal" data-k="${k}">${l}</button>`).join('')}<button class="chip ${all ? 'on' : ''}" data-act="all">Everything left</button></div>
    <div class="chips">${[['all', 'All'], ['mine', 'Foods I eat'], ['ideas', 'New ideas']].map(([k, l]) => `<button class="chip ${k === from ? 'on' : ''}" data-act="from" data-k="${k}">${l}</button>`).join('')}</div>
  </section>
  <section class="card">${r.list.length ? r.list.slice(0, shown).map(row).join('') : `<p class="muted">Nothing fits this filter. Try ${from === 'mine' ? '"All"' : '"Everything left"'}.</p>`}
    ${r.list.length > shown ? '<button class="btn sm" style="margin-top:10px" data-act="more">Show more</button>' : ''}
    <button class="btn sm" style="margin-top:10px" data-act="search">Search all foods</button>
    <p class="small muted">Sorted by protein first, then how well a normal portion uses the calories, how often you eat it and how filling it is. Fixed rules, not AI.</p>
  </section>`;
  const redraw = (fn) => (b) => { fn(b); shown = 12; rerender(); };
  const mount = (root) => delegate(root, {
    meal: redraw((b) => { meal = b.dataset.k; all = false; }),
    all: redraw(() => { all = true; }),
    from: redraw((b) => { from = b.dataset.k; }),
    more: () => { shown += 20; rerender(); },
    search: () => openAdd(today, meal, rerender),
    pick: (b) => {
      const x = r.list[+b.dataset.i];
      if (x.saved) { if (confirm(`Add "${x.saved.name}" to ${mealName}?`)) addEntries(today, x.saved.items, `Added "${x.saved.name}".`, rerender, meal); return; }
      openPortion(x.food, { date: today, meal, start: { qty: x.qty, unit: x.unit } }, rerender);
    },
  });
  return { html, mount };
}
