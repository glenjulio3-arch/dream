import { get } from './store.js';

let FOODS = [];
let EXERCISES = [];
let EX_BY_ID = new Map();

export async function loadData() {
  const [f, e] = await Promise.all([
    fetch('data/foods.json').then((r) => r.json()),
    fetch('data/exercises.json').then((r) => r.json()),
  ]);
  FOODS = f;
  EXERCISES = e;
  EX_BY_ID = new Map(e.map((x) => [x.id, x]));
}

export const CUISINES = { ID: 'Indonesian', WEST: 'Western', JP: 'Japanese', KR: 'Korean', CN: 'Chinese', IN: 'Indian', SNACK: 'Snacks', DRINK: 'Drinks', BASIC: 'Basics', MINE: 'My foods' };

export function allFoods() {
  return [...get().customFoods, ...FOODS];
}
export function foodById(id) {
  return get().customFoods.find((f) => f.id === id) || FOODS.find((f) => f.id === id);
}
export function exercises() { return EXERCISES; }
export function exById(id) { return EX_BY_ID.get(id); }

// Units for a food, with the user's own gram overrides applied. Grams are always offered.
export function unitsFor(food) {
  const over = get().unitGrams[food.id] || {};
  return [...food.units.map((u) => ({ u: u.u, g: over[u.u] ?? u.g, edited: over[u.u] != null })), { u: 'g', g: 1 }];
}

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function searchFoods(q, cuisine = '') {
  const qs = norm(q).split(/\s+/).filter(Boolean);
  let list = allFoods();
  if (cuisine === 'MINE') list = get().customFoods;
  else if (cuisine) list = list.filter((f) => f.cui === cuisine);
  if (!qs.length) {
    const recent = get().recent.map(foodById).filter(Boolean);
    return cuisine ? list : [...recent, ...list.filter((f) => !get().recent.includes(f.id))];
  }
  const scored = [];
  for (const f of list) {
    const hay = norm(`${f.name} ${f.aka || ''} ${f.brand || ''}`);
    if (!qs.every((w) => hay.includes(w))) continue;
    let s = 0;
    if (norm(f.name).startsWith(qs[0])) s += 3;
    if (get().recent.includes(f.id)) s += 2;
    scored.push([s, f]);
  }
  return scored.sort((a, b) => b[0] - a[0]).map((x) => x[1]);
}
