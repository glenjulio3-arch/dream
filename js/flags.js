// Food flags: rule-based "Low value" / "Watch" labels with a swap tip. No AI, no DOM (unit-tested).
// Flags are information only: logging stays allowed and nothing changes XP.
//
// low   = lots of calories for little protein (sugary drinks, gorengan, pastries, chips, fries, sweets)
// watch = fine in a normal portion but easy to overdo (fried mains, santan dishes, instant noodles, nuts, cheese)

const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Curated list, checked in order; first match wins. swap.to = food id used to estimate the saving.
export const CURATED = [
  { rx: /\b(teh|tea)\b.*(manis|sweet|botol|kotak|lemon|tarik|thai)|\bes teh\b|iced tea|lemon tea|teh tarik/, level: 'low', why: 'Sugary drink: calories that don\'t fill you up.', swap: { text: 'Teh tawar or "kurang manis".', to: 'teh_tawar' } },
  { rx: /boba|bubble|milk tea|pearl(?! (onion|barley|millet|couscous))|frappuccino|chocolate milk|hot chocolate|susu coklat|krushers|mcflurry|float|milkshake|milk shake|smoothie, fruit|boba shake/, level: 'low', why: 'Sweet drink/dessert in a cup: often 300+ kcal with little protein.', swap: { text: 'Less sugar (25-50%), no topping, or small size.' } },
  { rx: /kopi susu|\baren\b|caramel|mocha|macchiato|dolce|3-in-1|sachet|kopi kenangan mantan|susu tetangga/, level: 'low', why: 'Sweetened coffee: sugar and milk add up fast.', swap: { text: 'Americano/kopi hitam, or "less sugar" with fresh milk.', to: 'kopi_hitam' } },
  { rx: /soft drink|\bcola\b|coca-?cola|sprite|fanta|soda\b|root beer|lemonade|melon soda|ginger ale|100plus|energy drink|sport drink/, level: 'low', why: 'Sugary soft drink.', swap: { text: 'Zero-sugar version or air putih.' } },
  { rx: /\bjus\b|juice|es (cendol|dawet|doger|teler|campur|buah|pisang ijo)|cendol|kolak|bubur sumsum|sirup|syrup|kental manis|condensed/, level: 'low', why: 'Mostly sugar; little protein or fibre.', swap: { text: 'Whole fruit instead of juice, or a smaller glass without syrup/SKM.' } },
  { rx: /gorengan|bakwan|bala-bala|pisang goreng|molen|bolen|tahu isi|mendoan|cireng|cimol|risol|pastel|combro|misro|ubi goreng|singkong goreng|lumpia goreng|cha gio|(?<!fresh )spring rolls?\b|tahu goreng tepung|onde|pangsit goreng|fried wonton|perkedel|kroket|bitterballen|udang keju/, level: 'low', why: 'Deep-fried snack: mostly oil and flour.', swap: { text: 'Tahu/tempe bacem, boiled peanuts or edamame.', to: 'tempe_bacem' } },
  { rx: /kerupuk|krupuk|emping|keripik|rempeyek|peyek|chips|crisps|kripik|potato chip|tortilla chip|popcorn(?! (shrimp|chicken))|pretzel|kue bawang/, level: 'low', why: 'Crackers/chips: easy calories, almost no protein.', swap: { text: 'Skip it, or one piece instead of a handful.' } },
  { rx: /french fries|fries|kentang goreng|hash brown|onion ring|curly/, level: 'low', why: 'Fried potatoes: oil-heavy side.', swap: { text: 'Corn cup, salad or a smaller rice portion.', to: 'kentang_rebus' } },
  { rx: /martabak manis|terang bulan|donut|donat|doughnut|croffle|croissant|danish|pastry|pastries|eclair|cream puff|kue sus|brownie|(?<!(rice|fish|crab|potato|corn) )cakes?\b|pancake|bolu|cookie|biscuit|wafer|bokkenpootjes|kaastengel|nastar|putri salju|lidah kucing|semprit|sagu keju|stroopwafel|speculaas|spekkoek|lapis|klappertaart|pie\b|pie susu|apple pie|choco ?top|\bcone\b|sundae|es krim|ice cream|pudding|candy|permen|coklat batang|chocolate bar|roti (coklat|keju|sosis|abon|bakar)|flosss|rotiboy|roti o\b|alcapone|glazzy|j\.co|pukis|serabi|surabi|kue (cubit|pancong|lumpur|rangi)|bika ambon|pisang epe|dodol|bakpia|gula\b|sugar\b|honey|madu\b|jam\b|selai/, level: 'low', why: 'Sweet bakery/dessert: sugar and fat with little protein.', swap: { text: 'Half portion, or fruit + Greek yogurt.' } },
  { rx: /goreng tepung|crispy|fried chicken|ayam goreng|ayam (geprek|penyet|kremes)|hot & crispy|original recipe|red hot chicken|hot & spicy chicken|green hot wing|fire (chicken|wings)|ayam bk|nugget|katsu(?!o)|karaage|tempura|kakiage|chicken (strip|tender)|fish and chips|cordon bleu|wings|lele goreng|bebek goreng|cumi goreng/, level: 'watch', why: 'Deep-fried main: the coating soaks up oil.', swap: { text: 'Ayam bakar/grilled, or peel off skin and coating.', to: 'ayam_bakar' } },
  { rx: /nasi goreng|mie goreng|mi goreng|kwetiau goreng|bihun goreng|bakmi goreng|ifumie|fried rice|fried noodle/, level: 'watch', why: 'Fried rice/noodles: oil and a big carb portion.', swap: { text: 'Nasi putih + lauk + sayur, or ask for half rice/noodles.' } },
  { rx: /indomie|mie instan|mi instan|instant noodle|ramyeon|ramyun|ramen, instant|cup noodle|pop mie/, level: 'watch', why: 'Instant noodles: refined carbs and oil, little protein.', swap: { text: 'Add 2 eggs and vegetables, use half the oil sachet.' } },
  { rx: /gulai|rendang|opor|\bkari\b|lodeh|santan|tongseng|tengkleng|kalio|sayur nangka|laksa|soto betawi|soto tangkar|pallubasa|coto/, level: 'watch', why: 'Coconut-milk (santan) dish: calorie-dense kuah.', swap: { text: 'Take the meat, go light on the kuah.' } },
  { rx: /martabak telur|pizza|burger(?! (bun|roll))|whopper|big mac|mcchicken|mcdeluxe|mcmuffin|big breakfast|hot dog|coney|lasagna|lasagne|carbonara|mac and cheese|nachos|kebab|shawarma|roti (maryam|canai|cane)|sate padang|babi guling|bebek peking|kambing guling|nasi (mandi|kebuli|padang|uduk komplit)|biryani/, level: 'watch', why: 'Big, rich portion: easy to go 700+ kcal.', swap: { text: 'Share it, skip the extra cheese/sauce/side, or pick the smaller size.' } },
];

const pShare = (f) => (f.per100.kcal > 0 ? (4 * f.per100.p) / f.per100.kcal : 0);

/** Returns null or { level: 'low'|'watch', why, swap: {text, to?} }. */
export function foodFlag(food) {
  if (!food?.per100) return null;
  const { kcal } = food.per100;
  if (!(kcal > 0)) return null;
  const hay = norm(`${food.name} ${food.aka || ''} ${food.brand || ''}`);
  const share = pShare(food);
  for (const c of CURATED) {
    if (!c.rx.test(hay)) continue;
    // a curated "low" only for things that really are energy for little protein (a zero-sugar drink is not)
    if (c.level === 'low' && (share >= 0.25 || kcal < 25)) continue;
    if (c.level === 'watch' && kcal < 90) continue;
    return { level: c.level, why: c.why, swap: c.swap };
  }
  // Generic rules for everything else (most of the USDA/TKPI packs).
  if (share >= 0.3) return null; // protein-rich foods (whey, chicken breast, eggs) are never flagged
  if (food.cui !== 'BASIC' && kcal >= 250 && share < 0.08) {
    return { level: 'low', why: 'Energy-dense with little protein.', swap: { text: 'A smaller portion, or a protein food alongside.' } };
  }
  const fatShare = (9 * food.per100.f) / kcal;
  if (food.cui === 'BASIC' ? kcal >= 350 && fatShare >= 0.6 : kcal >= 350 || (kcal >= 220 && share < 0.12)) {
    return { level: 'watch', why: 'Calorie-dense: easy to overdo.', swap: { text: 'Measure the portion.' } };
  }
  return null;
}

/**
 * TKPI rows whose published calories disagree with their own protein, fat and carbs (4/9/4 kcal per g).
 * Returns null or { kcal, macros } per 100 g. TKPI only: elsewhere a gap has a real cause (alcohol, sweeteners).
 */
export function kcalMismatch(food) {
  if (food?.src?.type !== 'tkpi') return null;
  const { kcal, p, f, c } = food.per100;
  const macros = 4 * p + 9 * f + 4 * c;
  const gap = Math.abs(kcal - macros);
  return gap >= 20 && gap / Math.max(kcal, macros) > 0.25 ? { kcal, macros: Math.round(macros) } : null;
}

/** Estimated kcal saved per serving by the swap (first unit of each food). null if unknown or not a saving. */
export function swapSaving(food, flag, foodById) {
  const to = flag?.swap?.to && foodById(flag.swap.to);
  if (!to || !food.units?.length || !to.units?.length) return null;
  const a = (food.per100.kcal * food.units[0].g) / 100;
  const b = (to.per100.kcal * to.units[0].g) / 100;
  const d = Math.round(a - b);
  return d >= 20 ? { kcal: d, unit: food.units[0].u, toName: to.name, toUnit: to.units[0].u } : null;
}

export const MISMATCH_LABEL = '? Check numbers';
export const FLAG_LABEL = { low: '⚠ Low value', watch: '◐ Watch' };

/** Week summary: entries -> low-value kcal total, share of all kcal, top foods. */
export function flaggedSummary(entries, foodById, top = 3) {
  let total = 0, low = 0, watch = 0;
  const by = new Map();
  for (const e of entries) {
    const k = e.kcal || 0;
    total += k;
    const f = foodById(e.foodId);
    const fl = f ? foodFlag(f) : null;
    if (!fl) continue;
    if (fl.level === 'low') low += k; else watch += k;
    const key = f.id;
    const cur = by.get(key) || { id: key, name: f.name, level: fl.level, kcal: 0, count: 0, swap: fl.swap?.text || '' };
    cur.kcal += k; cur.count += 1;
    by.set(key, cur);
  }
  const items = [...by.values()].sort((a, b) => (a.level === b.level ? b.kcal - a.kcal : a.level === 'low' ? -1 : 1));
  return { total: Math.round(total), low: Math.round(low), watch: Math.round(watch), lowShare: total ? low / total : 0, top: items.slice(0, top).map((x) => ({ ...x, kcal: Math.round(x.kcal) })) };
}
