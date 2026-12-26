// Automatic backup, two layers:
// 1. A daily copy of the app data inside the phone's browser storage (last 7 days). Covers mistakes and damaged data, not a lost phone.
// 2. Optional: a backup file you choose once (photos included), rewritten about once a day when Chrome allows it.
import { get, update, brokenData, replaceAll, snapshotBeforeImport, stateProblem } from './store.js';
import { ymd, daysBetween } from './calc.js';
import { keepDates } from './backupcore.js';
import { buildBackup } from './backup.js';
import { toast } from './ui.js';

const DB = 'dream-auto';
let dbp = null;
function db() {
  dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('snap', { keyPath: 'date' }); r.result.createObjectStore('meta'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => { dbp = null; rej(r.error); };
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => res(out?.result);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('Storage is full.'));
  });
}

// ---------- daily copies on the phone ----------
export async function takeSnapshot(today = ymd()) {
  if (brokenData() || !get().profile) return; // never save an empty or unreadable state over a good copy
  const st = get();
  try {
    await tx('snap', 'readwrite', (s) => s.put({ date: today, at: new Date().toISOString(), raw: JSON.stringify(st), foodDays: Object.keys(st.foodLog).length, workouts: st.sessions.length }));
    const dates = await tx('snap', 'readonly', (s) => s.getAllKeys());
    const keep = new Set(keepDates(dates));
    for (const d of dates) if (!keep.has(d)) await tx('snap', 'readwrite', (s) => s.delete(d));
  } catch (e) { console.warn('daily copy failed', e); }
}
export async function snapshots() {
  try { return (await tx('snap', 'readonly', (s) => s.getAll())).reverse(); } catch { return []; }
}
export async function restoreSnapshot(date) {
  const snap = await tx('snap', 'readonly', (s) => s.get(date));
  if (!snap) return toast('That copy is gone.');
  const data = JSON.parse(snap.raw);
  const bad = stateProblem(data);
  if (bad) return toast(`That copy is damaged: ${bad}. Nothing was changed.`, 5000);
  if (!confirm(`Go back to the copy from ${date}? (${snap.foodDays} food days, ${snap.workouts} workouts.) Anything logged after it goes away.${brokenData() ? '' : ' You can undo it under More.'}`)) return;
  snapshotBeforeImport();
  replaceAll(data);
  toast('Copy restored.');
  setTimeout(() => location.reload(), 600);
}

// ---------- one backup file, rewritten automatically ----------
export const fileSupported = () => typeof window !== 'undefined' && 'showSaveFilePicker' in window;
let file = null; // {handle, name, last, error}
let allowed = false; // Chrome still lets us write without asking
let busy = false;

const saveMeta = () => tx('meta', 'readwrite', (s) => s.put(file, 'file'));
export async function loadAutoBackup() {
  if (!fileSupported()) return;
  try {
    file = (await tx('meta', 'readonly', (s) => s.get('file'))) || null;
    allowed = !!file && (await file.handle.queryPermission({ mode: 'readwrite' })) === 'granted';
  } catch (e) { console.warn('automatic backup', e); }
}
export const autoFile = () => (file ? { name: file.name, last: file.last, error: file.error, allowed } : null);

const amount = () => Object.keys(get().foodLog).length + get().weights.length + get().sessions.length;
async function write({ force = false } = {}) {
  if (brokenData() || !get().profile) throw new Error('there is no readable data to back up');
  // After starting over, don't quietly replace a full backup with a nearly empty one.
  if (!force && file.amount >= 10 && amount() < file.amount / 2) throw new Error('the app now holds much less than this file, so it was left alone. Save now replaces it');
  const { blob, photos, photosFailed } = await buildBackup();
  const w = await file.handle.createWritable(); // the old file stays until close() succeeds
  try { await w.write(blob); await w.close(); } catch (e) { try { await w.abort(); } catch {} throw e; }
  if ((await file.handle.getFile()).size !== blob.size) throw new Error('the file came out incomplete');
  file.last = new Date().toISOString();
  file.amount = amount();
  file.error = photosFailed ? 'the photos could not be read' : null;
  await saveMeta();
  if (!photosFailed) update((s) => { s.lastBackup = file.last; });
  return photos;
}

// Must run from a tap.
export async function chooseAutoFile() {
  let handle;
  try {
    handle = await window.showSaveFilePicker({ suggestedName: 'dream-auto-backup.json', types: [{ description: 'Backup', accept: { 'application/json': ['.json'] } }] });
  } catch (e) { if (e.name !== 'AbortError') toast('Could not open the file picker: ' + e.message, 5000); return false; }
  file = { handle, name: handle.name, last: null, error: null };
  allowed = true;
  return writeNow();
}
// From a tap: asks for permission again if Chrome dropped it.
export async function writeNow() {
  if (!file || busy) return false;
  busy = true;
  try {
    if ((await file.handle.requestPermission({ mode: 'readwrite' })) !== 'granted') { allowed = false; toast('Chrome did not allow it, so nothing was saved.', 5000); return false; }
    allowed = true;
    if (file.amount >= 10 && amount() < file.amount / 2 && !confirm(`${file.name} holds much more data than the app does now. Replace it anyway?`)) return false;
    const n = await write({ force: true });
    toast(file.error ? `Saved to ${file.name}, but ${file.error}.` : `Saved to ${file.name}${n ? ` with ${n} photo${n === 1 ? '' : 's'}` : ''}.`, 4500);
    return true;
  } catch (e) { await failed(e); toast(`Could not write the backup file: ${e.message}`, 6000); return false; } finally { busy = false; }
}
async function failed(e) {
  file.error = e.message;
  try { await saveMeta(); } catch {}
}
// In the background, without asking anything.
export async function autoWrite() {
  if (!file || !allowed || busy || (file.last && ymd(new Date(file.last)) === ymd())) return;
  busy = true;
  try {
    allowed = (await file.handle.queryPermission({ mode: 'readwrite' })) === 'granted';
    if (allowed) await write();
  } catch (e) { console.warn('automatic backup', e); await failed(e); } finally { busy = false; }
}
export async function stopAutoFile() { file = null; allowed = false; try { await tx('meta', 'readwrite', (s) => s.delete('file')); } catch {} }

// Automatic file set up, but not written for 3+ days: the Today screen offers one tap to fix it.
export function autoStuck() {
  return !!file && (!file.last || daysBetween(ymd(new Date(file.last)), ymd()) >= 3);
}
