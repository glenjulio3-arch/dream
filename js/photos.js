// Photos (meal diary + progress photos). Stored only on this phone in IndexedDB as compressed JPEGs.
// They are never uploaded by the app; they leave the phone only in files you share yourself
// (the weekly AI-review PDF, or your backup).
import { addDays, ymd } from './calc.js';
import { cleanPhoto } from './backupcore.js';

const DB = 'dream-photos', STORE = 'p';
export const MEAL_PHOTO_DAYS = 21; // meal photos older than this are deleted automatically
export const MEAL_MAX = 1024, MEAL_Q = 0.7; // ~100-200 KB each (ESTIMATE)
export const PROGRESS_MAX = 1600, PROGRESS_Q = 0.82;
export const POSES = [['front', 'Front'], ['side', 'Side'], ['back', 'Back']];

let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}

async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => res(out?.result ?? out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('Photo storage is full.'));
  });
}

// rec: {id, kind:'meal'|'progress', date, meal?, pose?, blob, w, h, created}
export const putPhoto = (rec) => tx('readwrite', (s) => s.put(rec));
export const deletePhoto = (id) => tx('readwrite', (s) => s.delete(id));
export const getPhoto = (id) => tx('readonly', (s) => s.get(id));
export async function allPhotos() {
  const list = await tx('readonly', (s) => s.getAll());
  return (list || []).sort((a, b) => (a.date + a.created < b.date + b.created ? -1 : 1));
}
export async function photosFor({ kind, from = '0000', to = '9999' }) {
  return (await allPhotos()).filter((p) => p.kind === kind && p.date >= from && p.date <= to);
}

// Pure: ids of meal photos that are too old to keep.
export function expiredMealIds(list, today = ymd(), days = MEAL_PHOTO_DAYS) {
  const cut = addDays(today, -days);
  return list.filter((p) => p.kind === 'meal' && p.date < cut).map((p) => p.id);
}

export async function pruneMealPhotos() {
  try {
    const ids = expiredMealIds(await allPhotos());
    for (const id of ids) await deletePhoto(id);
    return ids.length;
  } catch (e) { console.warn('photo prune failed', e); return 0; }
}

// Pure: fit (w, h) inside max x max, never upscaling.
export function fitSize(w, h, max) {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

// Camera/gallery file -> compressed JPEG blob (EXIF rotation applied by createImageBitmap).
export async function compress(file, max = MEAL_MAX, q = MEAL_Q) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { bmp = await createImageBitmap(file); }
  const { w, h } = fitSize(bmp.width, bmp.height, max);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', q));
  if (!blob) throw new Error('Could not read that picture.');
  return { blob, w, h };
}

export async function addPhoto(file, meta) {
  const big = meta.kind === 'progress';
  const { blob, w, h } = await compress(file, big ? PROGRESS_MAX : MEAL_MAX, big ? PROGRESS_Q : MEAL_Q);
  const rec = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), created: new Date().toISOString(), ...meta, blob, w, h };
  await putPhoto(rec);
  return rec;
}

// Object URLs for <img>, revoked when the screen changes.
let urls = [];
export function photoUrl(p) { const u = URL.createObjectURL(p.blob); urls.push(u); return u; }
export function releaseUrls() { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; }

// Opens the camera (or gallery) and resolves with the chosen File, or null.
export function pickImage({ camera = true } = {}) {
  return new Promise((res) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = 'image/*';
    if (camera) i.setAttribute('capture', 'environment');
    i.style.display = 'none';
    i.onchange = () => { res(i.files?.[0] || null); i.remove(); };
    i.oncancel = () => { res(null); i.remove(); };
    document.body.appendChild(i);
    i.click();
  });
}

// ---------- photos in backup files ----------
const b64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });

// Every photo as text ({...record, jpeg}), for the backup file.
export async function photosForBackup() {
  const out = [];
  for (const { blob, ...rest } of await allPhotos()) out.push({ ...rest, jpeg: await b64(blob) });
  return out;
}

export async function photoStats() {
  try {
    const list = await allPhotos();
    const n = (k) => list.filter((p) => p.kind === k).length;
    return { meal: n('meal'), progress: n('progress'), bytes: list.reduce((a, p) => a + (p.blob?.size || 0), 0) };
  } catch { return null; }
}

// Adds the photos this phone doesn't have yet. -> {added, had, bad}
export async function restorePhotos(photos) {
  const have = new Set((await allPhotos()).map((p) => p.id));
  const r = { added: 0, had: 0, bad: 0 };
  for (const raw of photos) {
    const p = cleanPhoto(raw);
    if (!p) { r.bad++; continue; }
    if (have.has(p.id)) { r.had++; continue; }
    const { jpeg, ...rest } = p;
    await putPhoto({ ...rest, blob: new Blob([Uint8Array.from(atob(jpeg), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }) });
    have.add(p.id);
    r.added++;
  }
  return r;
}
