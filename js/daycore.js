// When does a day's food log count as complete? One rule for the check-in, the averages and the plateau warning.
// Pure (tests/daycore.test.mjs). XP keeps its own, simpler rule: 2+ meals.
export const FULL_DAY_SHARE = 0.6; // of formula maintenance (ESTIMATE: my cut-off for "something is missing")

export const fullDayKcal = (tdee) => Math.round(tdee * FULL_DAY_SHARE);

export function isFullDay(entries, { done = false, minKcal = 0 } = {}) {
  if (!entries?.length) return false;
  if (done) return true;
  const kcal = entries.reduce((a, e) => a + (e.kcal || 0), 0);
  return new Set(entries.map((e) => e.meal)).size >= 2 && kcal >= minKcal;
}
