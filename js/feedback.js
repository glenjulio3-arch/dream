// Rule-based food feedback. Pure, no AI, no DOM: unit-tested in tests/feedback.test.mjs.
// Each rule returns {tone: 'good'|'tip'|'warn', text}. Rules never praise eating less.

export const PROTEIN_PICKS = ['dada_ayam', 'ikan_tuna_kaleng', 'telur_rebus', 'tempe_mentah', 'tahu_mentah', 'udang_rebus', 'whey'];

export function isSweetDrink(food) {
  return !!food && food.cui === 'DRINK' && food.per100.c >= 5 && food.per100.p < 4;
}

const r0 = (x) => Math.round(x);

// picks: [{id, name, unit, p, kcal}] per one household unit.
export function proteinPicks(foodById, ids = PROTEIN_PICKS) {
  return ids.map(foodById).filter(Boolean).map((f) => {
    const u = f.units[0];
    return { id: f.id, name: f.name, unit: u.u, p: r0((f.per100.p * u.g) / 100), kcal: r0((f.per100.kcal * u.g) / 100) };
  });
}

const MEAL_NAMES = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks' };

/**
 * entries: the day's log entries. target: {kcal, protein, carbs, fat}. floor: resting energy (kcal).
 * isToday/hour: today is still open before 20:00. trained: a workout was logged that day.
 * foodById: id -> food (for drink detection).
 */
export function dayFeedback({ entries = [], target, floor = 0, isToday = false, hour = 12, trained = false, foodById = () => null }) {
  const out = [];
  if (!target) return out;
  if (!entries.length) {
    out.push({ tone: 'tip', text: isToday ? 'Nothing logged yet today. Log as you eat; it is easier than remembering later.' : 'Nothing logged this day.' });
    return out;
  }
  const t = entries.reduce((a, e) => ({ kcal: a.kcal + (e.kcal || 0), p: a.p + (e.p || 0), c: a.c + (e.c || 0), f: a.f + (e.f || 0) }), { kcal: 0, p: 0, c: 0, f: 0 });
  const closed = !isToday || hour >= 20;
  const meals = new Set(entries.map((e) => e.meal)).size;

  // protein
  const pShort = r0(target.protein - t.p);
  if (pShort <= 0) out.push({ tone: 'good', text: `Protein minimum reached: ${r0(t.p)} of ${target.protein} g.` });
  else if (!closed) out.push({ tone: 'tip', text: `${pShort} g protein to go. Easy adds below.`, picks: true });
  else out.push({ tone: 'warn', text: `Protein ended ${pShort} g short of ${target.protein} g. A protein side at each meal closes this gap.`, picks: true });

  // calories
  const hi = target.kcal * 1.1, lo = target.kcal * 0.9;
  if (t.kcal > hi) {
    out.push({ tone: 'warn', text: `${r0(t.kcal - target.kcal)} kcal over target. One day doesn't decide anything: the weekly average does. Don't eat below target tomorrow to make up for it; just go back to normal.` });
  } else if (closed && floor && t.kcal < floor) {
    out.push({ tone: 'warn', text: `Only ${r0(t.kcal)} kcal, below your resting energy (~${r0(floor)}). Very low days make hunger, training and recovery worse and don't make fat loss meaningfully faster. If something wasn't logged, add it; if not, eat a proper meal.` });
  } else if (closed && t.kcal < lo) {
    out.push({ tone: 'tip', text: `${r0(target.kcal - t.kcal)} kcal under target. Fine now and then, but eating less than planned isn't the goal. Check for unlogged drinks, sauces or snacks.` });
  } else if (closed && meals >= 2) {
    out.push({ tone: 'good', text: 'Calories on target (within ±10%).' });
  } else if (!closed && hour >= 16 && target.kcal - t.kcal > target.kcal * 0.45) {
    out.push({ tone: 'tip', text: `${r0(target.kcal - t.kcal)} kcal still left today. Plan a real dinner with a protein source rather than skipping it.` });
  }

  // macro balance (only once enough is logged to mean something)
  if (t.kcal >= 800) {
    const fatPct = (t.f * 9) / t.kcal;
    if (fatPct > 0.4) out.push({ tone: 'tip', text: `Fat is ${r0(fatPct * 100)}% of calories. Usual sources: fried food (gorengan), santan, fatty meat, sauces. Bakar, rebus or kukus versions of the same dish save a lot.` });
    if (trained && closed && target.carbs && t.c < target.carbs * 0.5) out.push({ tone: 'tip', text: `Low carbs (${r0(t.c)} g) on a training day. Some rice, potato, bread or fruit around the workout helps you train and recover.` });
  }

  // per-meal protein: the biggest meal with little protein
  const byMeal = {};
  for (const e of entries) { const m = (byMeal[e.meal] ||= { kcal: 0, p: 0 }); m.kcal += e.kcal || 0; m.p += e.p || 0; }
  const weak = Object.entries(byMeal).filter(([, m]) => m.kcal >= 400 && m.p < 20).sort((a, b) => b[1].kcal - a[1].kcal)[0];
  if (weak && pShort > 0) out.push({ tone: 'tip', text: `${MEAL_NAMES[weak[0]] || weak[0]}: ${r0(weak[1].kcal)} kcal but only ${r0(weak[1].p)} g protein. Add an egg, tempe, tahu or chicken to meals like this.` });

  // sweet drinks
  const drinkKcal = entries.filter((e) => isSweetDrink(foodById(e.foodId))).reduce((a, e) => a + (e.kcal || 0), 0);
  if (drinkKcal >= 150) out.push({ tone: 'tip', text: `Sweet drinks: ${r0(drinkKcal)} kcal today. Less-sugar or zero-sugar versions leave those calories for food that fills you up.` });

  return out;
}

/**
 * days: [{date, kcal, p, meals}] for the 7 days before today. target: {kcal, protein}.
 * Uses only fully logged days (d.full from js/daycore.js; without it, 2+ meals).
 */
export function weekFeedback(days, target) {
  const full = days.filter((d) => d.full ?? d.meals >= 2);
  if (!target || full.length < 3) return null;
  const avg = full.reduce((a, d) => a + d.kcal, 0) / full.length;
  const pDays = full.filter((d) => d.p >= target.protein).length;
  const diff = avg - target.kcal;
  let tone = 'good', text;
  if (diff > target.kcal * 0.1) { tone = 'warn'; text = `Last 7 days averaged ${r0(avg)} kcal, ${r0(diff)} above target. Look for the one or two habits that add most (drinks, gorengan, late snacks).`; }
  else if (diff < -target.kcal * 0.15) { tone = 'tip'; text = `Last 7 days averaged ${r0(avg)} kcal, ${r0(-diff)} below target. Eating this much less than planned usually backfires; eat up to target.`; }
  else text = `Last 7 days averaged ${r0(avg)} kcal (target ${target.kcal}). Right where it should be.`;
  return { tone, text, protein: `Protein minimum hit on ${pDays} of ${full.length} fully logged days.`, logged: full.length };
}
