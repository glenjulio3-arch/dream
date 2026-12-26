// "What fits now": rank foods by how well one portion fits what is left today. Pure (tests/fits.test.mjs).
import { foodFlag } from './flags.js';
import { filling } from './filling.js';

export const MIN_BUDGET = 150; // below this there is nothing to plan: show lighter options instead
const LIGHT_MAX = 350;

// How much of what is left to spend on this meal. Breakfast and lunch leave room for later meals.
export const MEAL_SHARE = { breakfast: 0.3, lunch: 0.5, dinner: 0.85, snack: 0.4 };

/**
 * items: [{food, kcal, p, count}] = one portion each. left/pLeft: kcal and protein still to go today.
 * -> {mode: 'fits' | 'light', budget, list}. 'light' = the target is (nearly) reached: smaller, protein-rich choices,
 * so there is always something to eat.
 */
export function rankFits(items, { left, pLeft, meal, all = false, limit = 40 }) {
  const share = all ? 1 : MEAL_SHARE[meal] ?? 0.5;
  const light = left < MIN_BUDGET;
  const budget = light ? LIGHT_MAX : Math.round(left * share);
  const wantP = Math.max(15, Math.max(0, pLeft) * share);
  const scored = [];
  for (const it of items) {
    if (!(it.kcal > 0) || it.kcal > budget) continue;
    let s = 2 * Math.min(1, it.p / wantP); // protein first
    if (light) s += 1 - it.kcal / budget; // smaller is better here
    else s += Math.min(1, it.kcal / (budget * 0.8)); // a real portion, not a crumb: nobody should end far under target
    s += Math.min(it.count || 0, 5) * 0.12; // you know and like it
    const fl = it.food ? foodFlag(it.food) : null;
    if (fl) s -= fl.level === 'low' ? 0.8 : 0.3;
    if (it.food && filling(it.food) === 'high') s += 0.25;
    scored.push({ ...it, score: s });
  }
  scored.sort((a, b) => b.score - a.score);
  return { mode: light ? 'light' : 'fits', budget, wantP: Math.round(wantP), list: scored.slice(0, limit) };
}
