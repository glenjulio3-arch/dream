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
    tuneLog: [], // [{from: Monday, style, days, adj: {'day:slot': extra sets}, cardio: extra min, changes, added, off?}] weekly plan tuning (js/tunecore.js)
    active: null, // workout in progress
    videos: {}, // exercise id -> YouTube video id pasted by the user
    lastBackup: null,
    reminders: null, // {list:[{k,t,d,on}], vapid:{pub,priv}, sub, copiedAt, changedAt}
    gym: null, // {plates:[kg...], base:{exId: bar/sled kg}} for the plate calculator
    trackStart: null, // Monday tracking officially starts (weeks before it are ignored); null = Monday after profile start
    reviewSeen: null, // Monday of the last weekly review opened (hides the Today banner)
    diary: [], // {id, date, type, text, rest:{from,days}|null, created}: daily diary, used in the weekly review
    dayDone: {}, // 'YYYY-MM-DD' -> true: "done logging" ticked, so the day counts as complete
    checked: {}, // foodId -> {unit, n, date}: portion weighed by the user (js/usual.js), so its grams are trusted
    exNotes: {}, // exercise id -> own note, e.g. "seat 4, pin 6"
    planLog: [], // [{from: Monday, days}] oldest first: training days per week over time, so past weeks keep their goal
    restSec: 90, // rest timer after each set; 0 = off
    plans: [], // [{id, date, extra, cuts: {date: kcal}}]: planned bigger days (js/plancore.js)
    maint: [], // [{from: Monday, weeks}]: planned maintenance weeks
    draft: null, // plate or recipe being built {name, items, servings, weight, id?}
    edit: null, // finished or missed workout being edited (same shape as active)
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

let lastRaw = null; // the exact text last read from or written to storage
let broken = null; // {raw, reason}: saved data could not be read. Nothing is saved until the user picks a way out.
const listeners = new Set();
const externalListeners = new Set();
let state = load();

function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (!raw) return blankState();
    const parsed = JSON.parse(raw);
    const problem = stateProblem(parsed);
    if (problem) throw new Error(problem);
    lastRaw = raw;
    return migrate(parsed);
  } catch (e) {
    console.error('Failed to load state', e);
    if (raw) {
      broken = { raw, reason: e.message };
      try { localStorage.setItem(KEY + '.corrupt', raw); } catch {}
    }
    return blankState();
  }
}

// Reason why this data would break the app, or null. Missing parts are fine (migrate fills them in).
export function stateProblem(d) {
  const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const day = (x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
  if (!obj(d)) return 'not app data';
  if (d.profile != null && !(obj(d.profile) && d.profile.heightCm > 0 && d.profile.age > 0 && d.profile.goalKg > 0)) return 'the profile is damaged';
  for (const k of ['weights', 'waists']) if (d[k] != null && !(Array.isArray(d[k]) && d[k].every((w) => obj(w) && day(w.date) && Number.isFinite(w.v)))) return `the ${k} list is damaged`;
  if (d.foodLog != null && !(obj(d.foodLog) && Object.entries(d.foodLog).every(([k, l]) => day(k) && Array.isArray(l) && l.every((e) => obj(e) && Number.isFinite(e.kcal))))) return 'the food log is damaged';
  const workout = (s) => obj(s) && day(s.date) && Array.isArray(s.items) && s.items.every((it) => obj(it) && (it.cardio || Array.isArray(it.sets)));
  if (d.sessions != null && !(Array.isArray(d.sessions) && d.sessions.every(workout))) return 'the workout list is damaged';
  for (const k of ['active', 'edit']) if (d[k] != null && !workout(d[k])) return 'the workout in progress is damaged';
  if (d.customFoods != null && !(Array.isArray(d.customFoods) && d.customFoods.every((f) => obj(f) && f.id && typeof f.name === 'string' && obj(f.per100) && Array.isArray(f.units)))) return 'the custom foods are damaged';
  if (d.savedMeals != null && !(Array.isArray(d.savedMeals) && d.savedMeals.every((m) => obj(m) && Array.isArray(m.items)))) return 'the saved meals are damaged';
  if (d.diary != null && !(Array.isArray(d.diary) && d.diary.every((e) => obj(e) && day(e.date) && (e.rest == null || (day(e.rest.from) && e.rest.days > 0))))) return 'the diary is damaged';
  if (d.plans != null && !(Array.isArray(d.plans) && d.plans.every((p) => obj(p) && day(p.date) && Number.isFinite(p.extra) && obj(p.cuts) && Object.entries(p.cuts).every(([k, v]) => day(k) && Number.isFinite(v))))) return 'the planned days are damaged';
  if (d.maint != null && !(Array.isArray(d.maint) && d.maint.every((m) => obj(m) && day(m.from) && m.weeks > 0))) return 'the maintenance weeks are damaged';
  if (d.tuneLog != null && !(Array.isArray(d.tuneLog) && d.tuneLog.every((t) => obj(t) && day(t.from) && obj(t.adj) && Object.values(t.adj).every(Number.isFinite) && Number.isFinite(t.cardio) && Array.isArray(t.changes)))) return 'the weekly plan changes are damaged';
  if (d.draft != null && !(obj(d.draft) && Array.isArray(d.draft.items) && d.draft.items.every((e) => obj(e) && Number.isFinite(e.kcal)))) return 'the recipe in progress is damaged';
  return null;
}

export function migrate(s) {
  const base = blankState();
  const out = { ...base, ...s };
  out.program = { ...base.program, ...(s.program || {}) };
  out.rpg = { ...base.rpg, ...(s.rpg || {}) };
  for (const [k, v] of Object.entries(base)) if (v && typeof v === 'object' && out[k] == null) out[k] = v; // null where a list or map is expected
  if (out.profile && !out.profile.startDate) out.profile = { ...out.profile, startDate: out.weights[0]?.date || ymdLocal() };
  return out;
}

function ymdLocal(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function get() { return state; }
export function brokenData() { return broken; }

export function update(fn) {
  if (broken) return; // never write over data we could not read
  syncFromDisk(); // another window may have saved since we last looked
  fn(state);
  save();
  listeners.forEach((l) => l(state));
}

export function replaceAll(next) {
  broken = null;
  state = migrate(next);
  save();
  listeners.forEach((l) => l(state));
}

export function onChange(fn) { listeners.add(fn); }
// Called when another window or tab saved something newer.
export function onExternalChange(fn) { externalListeners.add(fn); }

// Load what another window saved. Returns true if something changed.
export function syncFromDisk() {
  if (broken) return false;
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { return false; }
  if (!raw || raw === lastRaw) return false;
  try {
    const parsed = JSON.parse(raw);
    if (stateProblem(parsed)) return false;
    state = migrate(parsed);
    lastRaw = raw;
    return true;
  } catch { return false; }
}

if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('storage', (e) => { if (e.key === KEY && syncFromDisk()) externalListeners.forEach((l) => l(state)); });
}

export class StorageFullError extends Error {}

function save() {
  const raw = JSON.stringify(state);
  try {
    localStorage.setItem(KEY, raw);
  } catch {
    // Safety copies are the first thing to give up when storage is full.
    try {
      localStorage.removeItem(KEY + '.corrupt');
      localStorage.removeItem(KEY + '.preimport');
      localStorage.setItem(KEY, raw);
    } catch (e) {
      console.error(e);
      // Go back to what is really saved, so the screen never shows something that isn't.
      state = lastRaw ? migrate(JSON.parse(lastRaw)) : blankState();
      throw new StorageFullError('Not saved: phone storage for this app is full. Export a backup under More.');
    }
  }
  lastRaw = raw;
}

export function snapshotBeforeImport() {
  if (broken) return; // the unreadable copy is already kept
  try { localStorage.setItem(KEY + '.preimport', JSON.stringify(state)); } catch {}
}
export function hasUndoRestore() {
  try { return !!localStorage.getItem(KEY + '.preimport'); } catch { return false; }
}
// Swap the data from before the last restore back in. The current data takes its place, so this can be undone too.
export function undoRestore() {
  const raw = localStorage.getItem(KEY + '.preimport');
  const prev = raw && JSON.parse(raw);
  if (!prev || stateProblem(prev)) return false;
  const cur = broken ? null : JSON.stringify(state);
  replaceAll(prev);
  try { if (cur) localStorage.setItem(KEY + '.preimport', cur); else localStorage.removeItem(KEY + '.preimport'); } catch {}
  return true;
}

export async function requestPersistence() {
  if (!navigator.storage || !navigator.storage.persist) return 'unsupported';
  if (await navigator.storage.persisted()) return 'granted';
  return (await navigator.storage.persist()) ? 'granted' : 'denied';
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
