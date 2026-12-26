// Usual foods (#/usual): the foods that put the most uncertain calories in your log. Weigh your usual portion
// once or twice and the app uses your own grams from then on.
import { get, update } from './store.js';
import { esc, n0, delegate, sheet, toast, field, bar } from './ui.js';
import { foodById, unitsFor } from './data.js';
import { usualFoods, isQuick } from './accuracy.js';
import { openEditFood } from './food.js';
import { ymd } from './calc.js';

// "1 porsi", but units that already start with a number ("1 cup") stay as they are.
const one = (u) => (/^\d/.test(u) ? u : `1 ${u}`);

export function renderUsual(_p, rerender) {
  const st = get();
  const list = usualFoods(st.foodLog, foodById, st.checked);
  // Quick adds and gram entries have no portion to weigh.
  const weighable = list.filter((x) => x.unit && !isQuick(x.food));
  const done = weighable.filter((x) => st.checked[x.food.id]).length;
  const row = (x) => {
    const quick = isQuick(x.food);
    const ck = st.checked[x.food.id];
    const g = !quick && x.unit ? unitsFor(x.food).find((u) => u.u === x.unit)?.g : null;
    return `<button class="entry" data-act="${quick ? 'edit' : 'weigh'}" data-id="${esc(x.food.id)}" data-u="${esc(x.unit || '')}" ${quick || g ? '' : 'disabled'}><span>${ck ? '✓ ' : ''}${esc(x.food.name)}<small class="muted">logged ${x.count}× · ${n0(x.kcal)} kcal in total${quick ? ' · your own guess: tap to refine it' : g ? ` · ${esc(one(x.unit))} = ${n0(g)} g ${ck ? '(weighed)' : '(assumed)'}` : ' · logged in grams'}</small></span><span>›</span></button>`;
  };
  const html = `<header class="top"><a class="icon" href="#/food" aria-label="Back">‹</a><h1>Usual foods</h1><span></span></header>
  <section class="card"><h2>Get your portions right</h2>
    <p class="small">Your calories are only as good as the portion sizes behind them. These are the foods that matter most in your log, biggest effect first. Next time you eat one, put your normal portion on a kitchen scale and type the grams here. One or two weighings per food is enough.</p>
    ${weighable.length ? `${bar(done, weighable.length)}<p class="small muted">${done} of ${weighable.length} weighed. The first 5 to 10 bring most of the gain.</p>` : ''}
  </section>
  <section class="card">${list.length ? list.map(row).join('') : '<p class="muted small">Log food for a few days first. Your most used foods then show up here.</p>'}</section>
  <p class="small muted pad">Days already logged keep their numbers.</p>`;
  const mount = (root) => delegate(root, {
    edit: (b) => { const f = foodById(b.dataset.id); if (f) openEditFood(f, rerender); },
    weigh: (b) => openWeigh(foodById(b.dataset.id), b.dataset.u, rerender),
  });
  return { html, mount };
}

function openWeigh(food, unit, rerender) {
  const u = unitsFor(food).find((x) => x.u === unit);
  const ck = get().checked[food.id];
  sheet(`<h2>${esc(food.name)}</h2>
    <p class="small">How many grams is <b>${esc(one(unit))}</b> the way you eat it? The app uses ${n0(u.g)} g now${ck ? ' (weighed)' : ''}.</p>
    <p class="small muted">Weigh the food without the plate: put the empty plate on the scale, press tare, then add the food. A second weighing on another day makes it better.</p>
    <div class="grid3">${[1, 2, 3].map((i) => field(`Weighing ${i}`, `<input class="wg" type="number" inputmode="decimal" placeholder="${i === 1 ? 'grams' : 'optional'}">`)).join('')}</div>
    <p class="small wout" aria-live="polite"></p>
    <div class="row gap"><button class="btn primary grow" data-act="save">Save</button>${u.edited ? '<button class="btn ghost" data-act="reset">Back to the default</button>' : ''}</div>`,
  (el, close) => {
    const avg = () => {
      const v = [...el.querySelectorAll('.wg')].map((i) => parseFloat(i.value)).filter((x) => x > 0);
      return { n: v.length, g: v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null };
    };
    el.oninput = () => {
      const a = avg();
      const diff = a.g ? Math.round(((a.g - u.g) * food.per100.kcal) / 100) : 0;
      el.querySelector('.wout').textContent = a.g ? `Average ${a.g} g for ${one(unit)}: ${diff ? `${n0(Math.abs(diff))} kcal ${diff > 0 ? 'more' : 'less'} than the app counts now.` : 'the same as the app counts now.'}` : '';
    };
    delegate(el, {
      save: () => {
        const a = avg();
        if (!a.g) return toast('Enter at least one weighing.');
        if ((a.g > u.g * 4 || a.g < u.g / 4) && !confirm(`${a.g} g is very different from ${n0(u.g)} g. Is that for ${one(unit)}?`)) return;
        update((s) => {
          s.unitGrams[food.id] = { ...(s.unitGrams[food.id] || {}), [unit]: a.g };
          s.checked[food.id] = { unit, n: a.n, date: ymd() };
        });
        close(); toast(`Saved: ${one(unit)} = ${a.g} g from now on.`); rerender();
      },
      reset: () => {
        update((s) => { if (s.unitGrams[food.id]) delete s.unitGrams[food.id][unit]; delete s.checked[food.id]; });
        close(); rerender();
      },
    });
  });
}
