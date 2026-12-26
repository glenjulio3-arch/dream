// Sanity checks for food numbers typed by hand or read from Open Food Facts. Pure (tests/foodcheck.test.mjs).
const ok = (x) => x === undefined || x === null || (Number.isFinite(x) && x >= 0);

/**
 * per100: {kcal, p, c, f} per 100 g or ml; a missing number is null/undefined/NaN.
 * -> {error} (can't be right, don't save), {warn} (ask first) or {} (fine).
 */
export function checkPer100({ kcal, p, c, f }) {
  const blank = (x) => x == null || Number.isNaN(x);
  if (blank(kcal)) return { error: 'Calories are missing.' };
  if (![kcal, ...[p, c, f].filter((x) => !blank(x))].every(ok)) return { error: 'Numbers can\'t be negative.' };
  // Pure fat is about 900 kcal per 100 g, so nothing edible is higher.
  if (kcal > 905) return { error: `That's ${Math.round(kcal)} kcal per 100 g, more than pure oil (900). Check the serving size and whether the label says kJ.` };
  const macros = (p || 0) + (c || 0) + (f || 0);
  if (macros > 105) return { error: `Protein, carbs and fat add up to ${Math.round(macros)} g per 100 g. Check the serving size.` };
  const missing = [['protein', p], ['carbs', c], ['fat', f]].filter(([, v]) => blank(v)).map(([n]) => n);
  if (missing.length && kcal >= 5) return { warn: `No number for ${missing.join(' and ')}. It would count as 0 g.`, missing };
  const sum = 4 * (p || 0) + 4 * (c || 0) + 9 * (f || 0);
  const gap = Math.abs(kcal - sum);
  if (gap >= 20 && gap / Math.max(kcal, sum) > 0.25) return { warn: `The macros add up to about ${Math.round(sum)} kcal per 100 g, but calories say ${Math.round(kcal)}. One of them may be a typo.` };
  return {};
}
