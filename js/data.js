import { get } from './store.js';

let FOODS = [];
const NO_PIC = 'img/ex/none.svg';
let EXERCISES = [];
let EX_BY_ID = new Map();
let FOOD_BY_ID = new Map();
// Duplicate foods: {hidden id: id to use instead}. Hidden ones leave search but still open from old diary entries.
let RETIRED = {};

// Extra food packs load after the app is up, so start-up stays fast. Order = search tie-break priority.
export const PACKS = ['data/foods-menus.json', 'data/foods-chains.json', 'data/foods-tkpi.json', 'data/foods-usda.json', 'data/foods-packaged.json'];
const PACK_RANK = [2.7, 2.5, 1.5, 0, 1]; // core list is 3
let packsReady = false;
let packsPromise = null;

export async function loadData() {
  const [f, e, r] = await Promise.all([
    fetch('data/foods.json').then((x) => x.json()),
    fetch('data/exercises.json').then((x) => x.json()),
    fetch('data/retired.json').then((x) => x.json()).catch(() => ({})),
  ]);
  RETIRED = r;
  setFoods(f.map((x) => ({ ...x, _rank: 3 })));
  EXERCISES = e.map((x) => (x.imgs?.length ? x : { ...x, imgs: [NO_PIC], noPic: true })); // a few cardio options have no open-licence picture
  EX_BY_ID = new Map(EXERCISES.map((x) => [x.id, x]));
  loadPacks();
}

function setFoods(list) {
  FOOD_BY_ID = new Map(list.map((x) => [x.id, x]));
  FOODS = list.filter((x) => !RETIRED[x.id]);
}

// Pack file -> food objects. Accepts a plain array of foods or the compact row format from tools/build_foods.py.
export function expandPack(data, rank = 0) {
  if (Array.isArray(data)) return data.map((f) => ({ ...f, _rank: rank }));
  const { type, label } = data.src;
  return data.rows.map(([id, name, aka, cui, kcal, p, f, c, units, code, note]) => ({
    id, name, aka, cui, per100: { kcal, p, f, c }, units: units.map(([u, g]) => ({ u, g })),
    src: { type, code, label: label.replace('{code}', code) + (note ? `, ${note}` : '') }, _rank: rank,
  }));
}

export function loadPacks(fetcher = (u) => fetch(u).then((r) => r.json())) {
  if (packsPromise) return packsPromise;
  packsPromise = Promise.all(PACKS.map((u, i) => fetcher(u).then((d) => expandPack(d, PACK_RANK[i])).catch(() => [])))
    .then((packs) => {
      const seen = new Set(FOOD_BY_ID.keys());
      const extra = packs.flat().filter((x) => !seen.has(x.id) && seen.add(x.id));
      setFoods([...FOOD_BY_ID.values(), ...extra]);
      packsReady = true;
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('foods-loaded'));
      return FOODS.length;
    });
  return packsPromise;
}
export function foodsLoaded() { return packsReady; }
export function foodCount() { return FOODS.length; }

export const CUISINES = { CHAIN: 'Restaurants', ID: 'Indonesian', WEST: 'Western', JP: 'Japanese', KR: 'Korean', CN: 'Chinese', IN: 'Indian', ASIA: 'Other Asian', SNACK: 'Snacks', DRINK: 'Drinks', BASIC: 'Basics', PACK: 'Packaged', MINE: 'My foods' };

export function allFoods() {
  return [...get().customFoods, ...FOODS];
}
export function foodById(id) {
  return get().customFoods.find((f) => f.id === id) || FOOD_BY_ID.get(id);
}

// Short source tag for result lists.
export function srcTag(f) {
  const s = f.src || {};
  if (s.tag) return s.tag;
  if (s.type === 'est') return 'est.';
  if (s.type === 'official') return `official ${s.country || ''}`.trim();
  if (s.type === 'usda') return 'USDA';
  if (s.type === 'tkpi') return 'TKPI';
  if (s.type === 'off') return 'label (OFF)';
  if (s.type === 'recipe') return 'recipe';
  return '';
}
export function exercises() { return EXERCISES; }
export function exById(id) { return EX_BY_ID.get(id); }

// Units for a food, with the user's own gram overrides applied. Grams are always offered.
export function unitsFor(food) {
  // Quick adds are "1 serving = your guess": they have no real weight, so grams would only mislead.
  if (food.aka === 'quick' && food.id.startsWith('my_')) return [{ u: 'serving', g: 100, edited: false }];
  const over = get().unitGrams[food.id] || {};
  return [...food.units.map((u) => ({ u: u.u, g: over[u.u] ?? u.g, edited: over[u.u] != null })), { u: 'g', g: 1 }];
}

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Normalised search text, computed once per food (thousands of foods, typed on every keystroke).
const HAY = new WeakMap();
function hayOf(f) {
  let h = HAY.get(f);
  if (!h) {
    const name = norm(f.name);
    const all = ` ${name} ${norm(`${f.brand || ''} ${f.aka || ''}`)}`.replace(/[(),/;:]/g, ' ');
    h = { name, all, keys: null };
    HAY.set(f, h);
  }
  return h;
}

// Words that mean the same thing (Indonesian/English, spelling variants). A query word matches any of its group.
const SYN_GROUPS = [
  ['ayam', 'chicken'], ['sapi', 'beef'], ['kambing', 'goat', 'lamb', 'mutton', 'domba'], ['ikan', 'fish'],
  ['udang', 'shrimp', 'prawn'], ['cumi', 'squid', 'calamari', 'sotong'], ['telur', 'telor', 'egg'], ['nasi', 'rice'],
  ['mie', 'mi', 'mee', 'bakmi', 'noodle'], ['babi', 'pork'], ['iga', 'rib'], ['bbq', 'barbecue', 'barbeque'], ['unagi', 'eel'], ['gimbap', 'kimbap'], ['samgyeopsal', 'samgyupsal', 'samgyopsal'], ['tteokbokki', 'topokki', 'dukboki'], ['siobak', 'siu yuk', 'sio bak'], ['chasiu', 'char siu', 'charsiu', 'chasio'], ['bebek', 'duck'], ['tahu', 'tofu'], ['kentang', 'potato'],
  ['sup', 'sop', 'soup'], ['goreng', 'fried'], ['bakar', 'grilled', 'panggang'], ['rebus', 'boiled'], ['kukus', 'steamed'],
  ['biryani', 'briyani', 'beriani'], ['mandi', 'mandhi'], ['kebuli', 'kabuli'], ['sate', 'satay', 'satai'],
  ['kopi', 'coffee'], ['teh', 'tea'], ['susu', 'milk'], ['jus', 'juice'], ['pisang', 'banana'], ['keju', 'cheese'],
  ['roti', 'bread'], ['sayur', 'vegetable'], ['jagung', 'corn'], ['bubur', 'porridge', 'congee'], ['kepiting', 'crab', 'kani'],
  ['kerang', 'clam', 'mussel'], ['serabi', 'surabi'], ['kwetiau', 'kwetiaw', 'kway teow'], ['bakso', 'baso', 'meatball'],
  ['dimsum', 'dim sum'], ['shawarma', 'syawarma'], ['tempe', 'tempeh'], ['kari', 'curry'], ['manis', 'sweet'],
  ['shihlin', 'shilin', 'shillin'], ['chateraise', 'chateriase', 'chatraise', 'chateraize'], ['aromasop', 'bandar'], ['kopken', 'kenangan'],
  ['gurame', 'gurami', 'gourami'], ['kerapu', 'grouper'], ['kakap', 'snapper'], ['toge', 'tauge', 'taoge'], ['kangkung', 'kangkong'],
];
const SYN = new Map();
for (const g of SYN_GROUPS) for (const w of g) SYN.set(w, g);
// Too common to decide a match on their own when falling back to partial matches.
const WEAK = new Set(['nasi', 'rice', 'ayam', 'chicken', 'es', 'kue', 'sup', 'sop', 'soup', 'goreng', 'fried', 'mie', 'mi', 'dan', 'with', 'pakai', 'porsi']);

function hit(all, w) {
  const i = all.indexOf(w);
  if (i >= 0) return all[i - 1] === ' ' ? 2 : 1;
  // synonyms only count at a word start ("tea" must not match "steak")
  for (const alt of SYN.get(w) || []) if (alt !== w && all.includes(' ' + alt)) return 2;
  return 0;
}

export function searchFoods(q, cuisine = '', limit = 60) {
  const qs = norm(q).split(/\s+/).filter(Boolean);
  const recentIds = [...new Set(get().recent.map((id) => RETIRED[id] || id))];
  let list = allFoods();
  if (cuisine === 'MINE') list = get().customFoods;
  else if (cuisine === 'CHAIN') list = list.filter((f) => f.brand && f._rank != null);
  else if (cuisine) list = list.filter((f) => f.cui === cuisine);
  if (!qs.length) {
    if (cuisine) return list.slice(0, limit);
    const recent = recentIds.map(foodById).filter(Boolean);
    const rs = new Set(recentIds);
    return [...recent, ...list.filter((f) => !rs.has(f.id) && (f._rank ?? 3) >= 3)].slice(0, limit);
  }
  const recent = new Set(recentIds);
  const scored = [];
  for (const f of list) {
    const h = hayOf(f);
    let s = 0;
    let ok = true;
    for (const w of qs) {
      const m = hit(h.all, w);
      if (!m) { ok = false; break; }
      if (m === 2) s += 1; // word start
    }
    if (!ok) continue;
    if ((SYN.get(qs[0]) || [qs[0]]).some((a) => h.name.startsWith(a))) s += 3;
    if (recent.has(f.id)) s += 4;
    s += f._rank ?? 3; // my foods / core list first, then chains, TKPI, USDA
    s -= Math.min(h.name.length, 80) / 40; // shorter, more generic names first
    scored.push([s, f]);
  }
  const exact = scored.length > 0;
  if (!scored.length && qs.length > 1) scored.push(...partial(list, qs));
  if (!scored.length) scored.push(...fuzzy(list, qs, new Set(scored.map((x) => x[1]))));
  scored.sort((a, b) => b[0] - a[0]);
  const out = scored.slice(0, limit).map((x) => x[1]);
  if (!exact) out.loose = true; // similar foods only: the screen says so
  return out;
}

// ---- No food has every word: show the ones missing only one word, as long as a distinctive word matched
// (e.g. "nasi rawon" -> Rawon, "nasi briyani ayam" -> Chicken biryani). ----
function partial(list, qs) {
  const out = [];
  for (const f of list) {
    const h = hayOf(f);
    let n = 0, strong = false;
    for (const w of qs) if (hit(h.all, w)) { n++; if (!WEAK.has(w)) strong = true; }
    if (strong && n >= qs.length - 1) out.push([n - qs.length + (f._rank ?? 3) - Math.min(h.name.length, 80) / 40, f]);
  }
  return out;
}

// ---- Misspelling-tolerant fallback (e.g. "bookenpoetjes" -> "bokkenpootjes") ----
// Sound-alike key: Dutch/Indonesian spelling variants folded, doubled letters collapsed.
export function soundKey(w) {
  return w.replace(/oe/g, 'u').replace(/ou/g, 'u').replace(/ij/g, 'y').replace(/dj/g, 'j').replace(/tj/g, 'c')
    .replace(/ch/g, 'c').replace(/ph/g, 'f').replace(/[^a-z0-9]/g, '').replace(/(.)\1+/g, '$1');
}

// Levenshtein distance, giving up early once it exceeds max.
export function editDistance(a, b, max = 3) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < best) best = cur[j];
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

const allowed = (len) => (len <= 4 ? 0 : len <= 7 ? 1 : 2);

function fuzzy(list, qs, skip) {
  const qk = qs.map(soundKey).filter(Boolean);
  if (!qk.length || qk.every((k) => k.length < 4)) return [];
  const out = [];
  for (const f of list) {
    if (skip.has(f)) continue;
    const h = hayOf(f);
    if (!h.keys) h.keys = [...new Set(h.all.split(/\s+/).filter((t) => t.length > 2).map(soundKey))];
    let miss = 0;
    for (const k of qk) {
      const max = allowed(k.length);
      let best = max + 1;
      for (const t of h.keys) {
        if (t.startsWith(k) && k.length >= 4) { best = 0; break; }
        const d = editDistance(k, t, max);
        if (d < best) best = d;
        if (!best) break;
      }
      if (best > max) { miss = -1; break; }
      miss += best;
    }
    if (miss < 0) continue;
    out.push([(f._rank ?? 3) - miss - 2, f]);
  }
  return out;
}
