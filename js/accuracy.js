// How sure is a day's calorie total? Rough error sizes per item, combined into a range. Pure (tests/accuracy.test.mjs).
// All percentages are assumptions, not measurements: they only show which entries are soft.
import { kcalMismatch } from './flags.js';

export const SOURCE_ERR = { label: 0.05, off: 0.05, tkpi: 0.1, usda: 0.1, official: 0.1, lab: 0.1, est: 0.2, recipe: 0.1 };
export const QUICK_ERR = 0.25; // your own guess for the whole item
export const PORTION_ERR = { weighed: 0.05, household: 0.15 };

export const isQuick = (food) => food?.aka === 'quick' && String(food.id).startsWith('my_');

// checked: foods whose usual portion was weighed (state.checked).
export function entryError(e, food, checked = {}) {
  if (!food) return 0.25;
  if (isQuick(food)) return QUICK_ERR;
  const src = kcalMismatch(food) ? 0.25 : SOURCE_ERR[food.src?.type] ?? 0.15;
  const ck = checked[food.id];
  const portion = e.unit === 'g' || (ck && (!ck.unit || ck.unit === e.unit)) ? PORTION_ERR.weighed : PORTION_ERR.household;
  return Math.hypot(src, portion);
}

// Errors partly cancel out over a day (some items high, some low) but not fully, because the same habits repeat:
// halfway between "all wrong the same way" and "all independent".
export function dayRange(entries, foodById, checked = {}) {
  let total = 0, linear = 0, sq = 0, est = 0;
  for (const e of entries || []) {
    const k = e.kcal || 0;
    const food = foodById(e.foodId);
    const err = k * entryError(e, food, checked);
    total += k; linear += err; sq += err * err;
    if (!food || food.src?.type === 'est') est += k;
  }
  if (!(total > 0)) return null;
  const err = (linear + Math.sqrt(sq)) / 2;
  const r = (x) => Math.round(x / 10) * 10;
  return { lo: r(total - err), hi: r(total + err), pct: Math.round((err / total) * 100), estShare: Math.round((est / total) * 100) };
}

// Foods worth measuring: how much uncertain kcal each one put in the log. Most first.
export function usualFoods(foodLog, foodById, checked = {}, limit = 30) {
  const by = new Map();
  for (const l of Object.values(foodLog || {})) for (const e of l) {
    const food = foodById(e.foodId);
    if (!food) continue;
    const x = by.get(food.id) || { food, count: 0, kcal: 0, soft: 0, units: {} };
    x.count++; x.kcal += e.kcal || 0; x.soft += (e.kcal || 0) * entryError(e, food, checked);
    if (e.unit !== 'g') x.units[e.unit] = (x.units[e.unit] || 0) + 1;
    by.set(food.id, x);
  }
  return [...by.values()].map((x) => ({ ...x, unit: Object.entries(x.units).sort((a, b) => b[1] - a[1])[0]?.[0] || null }))
    .sort((a, b) => b.soft - a.soft || b.count - a.count).slice(0, limit);
}
