// "Filling" label: High / Medium / Low fullness per calorie for solid foods. No AI, no DOM (unit-tested).
// An estimate for choosing between foods, not a measured value. Information only: no XP effect.
//
// Base: the "Fullness Factor" equation (US patent 7620531) without its fibre term, because the food list has no fibre.
// Checked against 31 foods from Holt et al. 1995 (Eur J Clin Nutr 49:675-90): rank correlation 0.65.
// The cut-offs below are our own choice, not from a study.
import { foodFlag } from './flags.js';

export const FILLING_LABEL = { high: 'High', medium: 'Medium', low: 'Low' };
export const FILLING_WHY = {
  high: 'Fills you up well for its calories.',
  medium: 'Average fullness for its calories.',
  low: 'Not very filling for its calories.',
};
const HIGH = 2.5, MEDIUM = 1.8;
const RANK = { high: 3, medium: 2, low: 1 };

// Fullness estimate from values per 100 g, about 0.5 (least) to 5 (most).
export function fullness({ kcal, p = 0, f = 0 }) {
  const raw = 37 / 60 + (2500 / 60) * Math.max(30, kcal) ** -0.7 + 0.05 * Math.min(30, p) - Math.min(50, f) ** 3 / 138000;
  return Math.max(0.5, Math.min(5, raw));
}

// Liquids: the equation rates sugary drinks as very filling, which is wrong, so they get no label.
const LIQUID = /\bjus\b|\bjuice\b(?! (pack|bar))|\bes (?!krim)|\bbir\b|ca phe|^sirup\b|(?<!in )\bsyrup$|creamer|condensed|kental manis|\bsusu (sapi|kambing|kerbau|kuda|skim|segar|asam|kedelai)|^(milk|soy ?milk|human milk)\b|smoothie|milkshake/;
// The user's own and scanned foods have no category, so be stricter with the name. No label beats a wrong one.
const MY_LIQUID = /\b(teh|tea|kopi|coffee|latte|susu|milk|jus|juice|soda|cola|coke|sprite|fanta|minuman|drink|beverage|isotonic|boba|smoothie|shake|sirup|syrup|water|air|beer|wine|yakult)\b/;
// Eaten by the spoonful, or listed by dry weight and eaten after adding water.
const SIDE_CAT = /condiment|sauces|dressings|\boils?\b|\bfats\b|margarine|mayonnaise|\bsugars?\b(?! \()|substitutes|syrups|minyak|bumbu|^cream|whipped cream/;
const SIDE = /^(sambal(?! goreng)|kecap|saus|santan|minyak|mentega|gula|madu|garam|mayones|tepung|flour|beras|ragi|terasi|petis|lard|gochujang|ssamjang|gireumjang|goma dressing|spicy mayo|mentai sauce|teriyaki \/ unagi|bulgogi marinade|gari)\b|, tepung\b|\(beras\b|\b(whey|powder|bubuk)\b/;
const DRY = /\b(oat|havermut) ?(kering|dry|mentah)|mie instan|mi instan|indomie|instant noodle|ramyeon|ramyun|, dry\b(?! (roast|grated))|\bnot reconstituted\b|\buncooked\b|\b(mie|mi|bihun|soun|makaroni|misoa|kwetiau|spaghetti)\b.*\b(kering|mentah)\b/;

// Three foods where the study clearly disagrees with the equation.
function measured(name) {
  if (/(potato|kentang)/.test(name) && !/sweet potato/.test(name) && /boiled|rebus/.test(name) && !/salad|with|cheese|cream|fried|goreng/.test(name)) return 'high';
  if (/popcorn/.test(name) && !/caramel|sugar|candy|butter|cheese|chocolate|cake|chicken|shrimp|udang/.test(name)) return 'medium';
  if (/yog(h)?urt/.test(name) && /fruit|flavor|strawberry|blueberry|vanilla|chocolate/.test(name)) return 'medium';
  return null;
}

/** 'high' | 'medium' | 'low', or null when a label would mislead (drinks, condiments, dry-weight foods, quick adds). */
export function filling(food) {
  const m = food?.per100;
  if (!m || !(m.kcal > 0)) return null;
  if (food.cui === 'DRINK' || food.aka === 'quick') return null; // quick adds have a made-up 100 g weight
  const name = (food.name || '').toLowerCase();
  const aka = (food.aka || '').toLowerCase();
  if (LIQUID.test(name) || SIDE.test(name) || DRY.test(name) || food.id === 'oat') return null;
  if (food.src?.type === 'usda' || food.src?.type === 'tkpi') { if (SIDE_CAT.test(aka)) return null; }
  if (food.cui === 'PACK') return null; // powders, dry noodles and drinks are mixed in, by dry weight
  if (food.cui === 'MINE' && (MY_LIQUID.test(name) || (food.units || []).some((u) => /\d\s*(ml|cl|l)\b/i.test(u.u)))) return null;
  const known = measured(name);
  if (known) return known;
  const x = fullness(m);
  if (x < MEDIUM) return 'low';
  // "Low value" and "Watch" foods are easy to overeat, so never call them highly filling.
  return x >= HIGH && !foodFlag(food) ? 'high' : 'medium';
}

/** Most filling first; the search order is kept within each group, and foods without a label go last. */
export function sortByFilling(list) {
  return list.map((f) => [RANK[filling(f)] || 0, f]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
}
