// My foods (#/myfoods): everything you added yourself (labels, barcodes, quick adds), to fix or delete.
import { get, update } from './store.js';
import { esc, n0, n1, delegate, toast } from './ui.js';
import { openCustomFood, openEditFood, deleteFood } from './food.js';
import { unitsFor } from './data.js';
import { nutrientsFor } from './calc.js';
import { checkPer100 } from './foodcheck.js';
import { isQuick } from './accuracy.js';

const uses = () => {
  const n = {};
  for (const l of Object.values(get().foodLog)) for (const e of l) n[e.foodId] = (n[e.foodId] || 0) + 1;
  return n;
};

export function renderMyFoods(_p, rerender) {
  const foods = get().customFoods;
  const n = uses();
  const row = (f) => {
    const u = unitsFor(f)[0];
    const g = u.u === 'g' ? 100 : u.g;
    const nn = nutrientsFor(f, g);
    const chk = isQuick(f) ? {} : checkPer100(f.per100);
    return `<div class="row between li myfood"><button class="entry grow" data-act="edit" data-id="${esc(f.id)}"><span>${esc(f.name)}${chk.error || chk.warn ? ' <span class="flag doubt">? Check numbers</span>' : ''}<small class="muted">1 ${esc(u.u === 'g' ? '100 g' : u.u)} · P ${n1(nn.p)} C ${n1(nn.c)} F ${n1(nn.f)} · ${f.recipe ? 'recipe' : isQuick(f) ? 'quick add' : f.src?.type === 'off' ? 'barcode' : 'label'} · logged ${n[f.id] || 0}×</small></span><span>${n0(nn.kcal)}<small class="muted">kcal</small></span></button><button class="btn icon ghost sm" data-act="del" data-id="${esc(f.id)}" aria-label="Delete ${esc(f.name)}">✕</button></div>`;
  };
  const html = `<header class="top"><a class="icon" href="#/food" aria-label="Back">‹</a><h1>My foods</h1><span></span></header>
  <section class="card">
    <button class="btn sm primary" data-act="new">＋ Add from a label</button> <a class="btn sm" href="#/build">🍳 New recipe</a>
    ${foods.length ? foods.map(row).join('') : '<p class="muted small">Nothing yet. Foods you scan, quick add or copy from a label show up here.</p>'}
    <p class="small muted">Tap a food to fix its numbers. Meals you already logged keep the numbers they had.</p>
  </section>
  <a class="card cta" href="#/usual"><span>🎯 Usual foods: get the portions right</span><span>›</span></a>`;
  const mount = (root) => delegate(root, {
    new: () => openCustomFood({}, () => { toast('Food saved.'); rerender(); }),
    edit: (b) => { const f = foods.find((x) => x.id === b.dataset.id); if (f) openEditFood(f, rerender); },
    del: (b) => {
      const s0 = get();
      const i = s0.customFoods.findIndex((x) => x.id === b.dataset.id);
      const f = s0.customFoods[i];
      const own = s0.unitGrams[f?.id], ck = s0.checked[f?.id];
      if (!f || !deleteFood(f)) return;
      toast(`Deleted ${f.name}.`, 0, { label: 'Undo', fn: () => {
        update((s) => { s.customFoods.splice(i, 0, f); if (own) s.unitGrams[f.id] = own; if (ck) s.checked[f.id] = ck; });
        rerender();
      } });
      rerender();
    },
  });
  return { html, mount };
}
