// All data lives on the phone (localStorage). Nothing is sent anywhere except barcode lookups.
const KEY = 'dream.v1';
export const SCHEMA = 1;

export function blankState() {
  return {
    schema: SCHEMA,
    profile: null, // {sex, age, heightCm, goalKg, goalBf, activity, ratePct, proteinMin, days}
    tdee: null, // {value, source: 'formula'|'trend', date}
    foodLog: {}, // 'YYYY-MM-DD' -> [{id, meal, foodId, name, qty, unit, grams, kcal, p, c, f}]
    customFoods: [], // same shape as data/foods.json entries, plus barcode
    unitGrams: {}, // foodId -> {unitLabel: grams} user overrides
    recent: [], // foodIds, most recent first
    savedMeals: [], // {id, name, items:[entry without id/meal]}
    weights: [], // {date, v} kg
    waists: [], // {date, v} cm
    program: { style: 'machine', days: 4, next: 0, blockStart: null, deloadUntil: null },
    swaps: {}, // '[style:]days:dayIdx:slotIdx' -> exercise id (no prefix = original mixed plan)
    sessions: [], // {id, date, days, dayIdx, name, deload, items:[{ex, slot, sets:[{w,reps,done}]}], cardio:[{ex,min}]}
    active: null, // workout in progress
    videos: {}, // exercise id -> YouTube video id pasted by the user
    lastBackup: null,
    reminders: null, // {list:[{k,t,d,on}], vapid:{pub,priv}, sub, copiedAt, changedAt}
    gym: null, // {plates:[kg...], base:{exId: bar/sled kg}} for the plate calculator
    trackStart: null, // Monday tracking officially starts (weeks before it are ignored); null = Monday after profile start
    reviewSeen: null, // Monday of the last weekly review opened (hides the Today banner)
    diary: [], // {id, date, type, text, rest:{from,days}|null, created}: daily diary, used in the weekly review
    diaryInPdf: true, // print diary entries on the AI-review PDF
    aiNotes: '', // optional context printed on the weekly AI-review PDF
    targetLog: {}, // 'YYYY-MM-DD' -> {kcal, protein}: the targets that applied that day (so old XP never changes)
    rpg: { off: false, pausedWeeks: [], seenLevel: null, seenXp: null, seenBadges: null, opSwaps: {}, equip: {}, seenLoot: null, seenStats: null }, // game layer settings
    haptics: true, // short vibrations on set done, XP and promotion
    skin: 'subtle', // look: plain | subtle | full
    theme: null, // personal theme pack text (pictures live in IndexedDB); null = default theme
    created: new Date().toISOString(),
  };
}

let state = load();
const listeners = new Set();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blankState();
    return migrate(JSON.parse(raw));
  } catch (e) {
    console.error('Failed to load state', e);
    return blankState();
  }
}

export function migrate(s) {
  const base = blankState();
  const out = { ...base, ...s };
  out.program = { ...base.program, ...(s.program || {}) };
  out.rpg = { ...base.rpg, ...(s.rpg || {}) };
  out.targetLog = s.targetLog || {};
  return out;
}

export function get() { return state; }

export function update(fn) {
  fn(state);
  save();
  listeners.forEach((l) => l(state));
}

export function replaceAll(next) {
  state = migrate(next);
  save();
  listeners.forEach((l) => l(state));
}

export function onChange(fn) { listeners.add(fn); }

export class StorageFullError extends Error {}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.error(e);
    throw new StorageFullError('Could not save: phone storage for this app is full. Export a backup now.');
  }
}

export function snapshotBeforeImport() {
  try { localStorage.setItem(KEY + '.preimport', JSON.stringify(state)); } catch {}
}

export async function requestPersistence() {
  if (!navigator.storage || !navigator.storage.persist) return 'unsupported';
  if (await navigator.storage.persisted()) return 'granted';
  return (await navigator.storage.persist()) ? 'granted' : 'denied';
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
