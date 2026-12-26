// Recipes: add up ingredients, split into servings. Pure (tests/fits.test.mjs).
import { sumEntries } from './calc.js';

const NUTS = ['kcal', 'p', 'c', 'f'];

// items: log-entry shape {foodId, name, qty, unit, grams, kcal, p, c, f}. weight: cooked weight in g, if weighed.
export function recipeFood({ id, name, items, servings, weight = null }) {
  const n = Math.max(0.25, +servings || 1);
  const raw = items.reduce((a, e) => a + (e.grams || 0), 0);
  const total = weight > 0 ? weight : raw;
  const g = Math.max(1, Math.round(total / n));
  const t = Object.fromEntries(NUTS.map((k) => [k, items.reduce((a, e) => a + (e[k] || 0), 0)]));
  return {
    id, name, aka: 'recipe', cui: 'MINE',
    per100: Object.fromEntries(NUTS.map((k) => [k, (t[k] / n / g) * 100])),
    units: [{ u: 'serving', g }],
    src: { type: 'recipe', label: `My recipe: ${items.length} ingredient${items.length === 1 ? '' : 's'}, ${n} serving${n === 1 ? '' : 's'}` },
    recipe: { items: items.map(({ foodId, name: nm, qty, unit, grams, kcal, p, c, f }) => ({ foodId, name: nm, qty, unit, grams, kcal, p, c, f })), servings: n, weight: weight > 0 ? weight : null },
  };
}
export const isRecipe = (f) => !!f?.recipe;
export function perServing(items, servings) {
  const t = sumEntries(items), n = Math.max(0.25, +servings || 1);
  return { kcal: Math.round(t.kcal / n), p: Math.round(t.p / n), c: Math.round(t.c / n), f: Math.round(t.f / n) };
}
