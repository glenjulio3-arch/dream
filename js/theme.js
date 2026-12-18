// Game-layer theme. The default theme is original (covert serpent cell). A personal theme pack
// (names, quotes, pictures) can be loaded on the phone: text lives in app state, pictures in
// IndexedDB. Nothing from a theme pack is ever uploaded or committed; it only travels inside
// your own backup files.
import { get, update } from './store.js';
import { RANKS, BADGES } from './rpgcore.js';

export const DEFAULT_THEME = {
  name: 'Serpent Cell (default)',
  title: 'Operative',
  labels: {
    xp: 'XP', level: 'Level', streak: 'Week streak', shields: 'Shields', missions: "Today's missions", thisWeek: 'This week',
    badges: 'Commendations', record: 'Service record', log: 'Supply log', protein: 'Protein ration', onTarget: 'On target',
    weigh: 'Recon', workout: 'Field op', workout2: 'Extra op', cardio: 'Long march (20+ min cardio)', pr: 'New best lift',
    week: 'Week held', levelUp: 'Promotion', sweep: 'Clean sweep', cache: 'Supply cache', campaign: 'Campaign', newBadge: 'Commendation earned',
  },
  ranks: RANKS,
  quotes: [
    'Many heads, one purpose.',
    'Unseen work wins the long war.',
    'The serpent does not rush. It strikes when ready.',
    'Discipline is a quiet weapon.',
    'Every logged meal is intelligence gathered.',
    'Shed the old skin, one week at a time.',
    'The mission is long. Supply lines matter.',
    'No one sees the training. Everyone sees the result.',
  ],
  badges: {}, // badge id -> custom name
};

// Image slots a pack can fill. rank_<minLevel> slots come from the rank list.
export const IMAGE_SLOTS = [['avatar', 'Avatar / portrait'], ['banner', 'Card background'], ['levelup', 'Promotion picture']];

// ---------- text part (small, kept in state so it is in every backup) ----------
export function theme() {
  const t = get().theme;
  if (!t) return DEFAULT_THEME;
  return {
    ...DEFAULT_THEME, ...t,
    labels: { ...DEFAULT_THEME.labels, ...(t.labels || {}) },
    ranks: t.ranks && t.ranks.length ? t.ranks : DEFAULT_THEME.ranks,
    quotes: t.quotes && t.quotes.length ? t.quotes : DEFAULT_THEME.quotes,
  };
}

export const label = (k) => theme().labels[k] || DEFAULT_THEME.labels[k] || k;
export const badgeName = (b) => theme().badges?.[b.id] || b.name;

export function quoteFor(date) {
  const q = theme().quotes;
  let h = 0;
  for (const ch of date) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return q[h % q.length];
}

export function saveThemeText(t) { update((s) => { s.theme = t; }); }

// "3 Initiate" lines -> [[3, 'Initiate']]
export function parseRanks(text) {
  const out = [];
  for (const line of String(text || '').split('\n')) {
    const m = line.trim().match(/^(\d+)\s*[:.\-)]?\s*(.+)$/);
    if (m) out.push([+m[1], m[2].trim().slice(0, 60)]);
  }
  out.sort((a, b) => a[0] - b[0]);
  if (out.length && out[0][0] > 1) out.unshift([1, out[0][1]]);
  return out;
}
export const ranksToText = (r) => r.map(([l, n]) => `${l} ${n}`).join('\n');

// ---------- pictures (IndexedDB) ----------
const DB = 'dream-theme', STORE = 'img';
let cache = {}; // slot -> dataURL

function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode);
    const st = t.objectStore(STORE);
    const out = fn(st);
    t.oncomplete = () => res(out?.result ?? out);
    t.onerror = () => rej(t.error);
  });
}

export async function loadImages() {
  if (typeof indexedDB === 'undefined') return;
  try {
    const all = {};
    await tx('readonly', (st) => {
      const req = st.openCursor();
      req.onsuccess = () => { const c = req.result; if (c) { all[c.key] = c.value; c.continue(); } };
      return null;
    });
    cache = all;
  } catch (e) { console.warn('theme images unavailable', e); }
}

export const image = (slot) => cache[slot] || null;
export const allImages = () => ({ ...cache });

export async function setImage(slot, dataUrl) {
  await tx('readwrite', (st) => (dataUrl ? st.put(dataUrl, slot) : st.delete(slot)));
  if (dataUrl) cache[slot] = dataUrl; else delete cache[slot];
}

// Only plain base64 pictures under known slot names are accepted from files.
export const SAFE_IMG = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
export const SAFE_SLOT = /^(avatar|banner|levelup|rank_\d{1,3})$/;

export async function replaceImages(map) {
  const ok = Object.entries(map || {}).filter(([k, v]) => SAFE_SLOT.test(k) && typeof v === 'string' && SAFE_IMG.test(v));
  await tx('readwrite', (st) => { st.clear(); for (const [k, v] of ok) st.put(v, k); return null; });
  cache = Object.fromEntries(ok);
}

// Shrink a picked photo so the pack stays small (longest side 512 px, JPEG/WebP).
export function fileToDataUrl(file, max = 512) {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const webp = c.toDataURL('image/webp', 0.82);
      res(webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Not an image')); };
    img.src = url;
  });
}

// ---------- whole pack as one file ----------
export function exportPack() {
  return { app: 'dream-theme-pack', version: 1, text: get().theme || DEFAULT_THEME, images: allImages() };
}

export function validatePack(obj) {
  if (!obj || obj.app !== 'dream-theme-pack' || typeof obj.text !== 'object') return 'Not a theme pack from this app.';
  const t = obj.text;
  if (t.ranks && !Array.isArray(t.ranks)) return 'Theme pack ranks look damaged.';
  return null;
}

export async function importPack(obj) {
  const t = obj.text || {};
  const clean = {
    name: String(t.name || 'My theme').slice(0, 60),
    title: String(t.title || DEFAULT_THEME.title).slice(0, 40),
    labels: Object.fromEntries(Object.entries(t.labels || {}).filter(([k, v]) => k in DEFAULT_THEME.labels && typeof v === 'string').map(([k, v]) => [k, v.slice(0, 60)])),
    ranks: (t.ranks || []).filter((r) => Array.isArray(r) && isFinite(r[0]) && typeof r[1] === 'string').map((r) => [+r[0], r[1].slice(0, 60)]),
    quotes: (t.quotes || []).filter((q) => typeof q === 'string').map((q) => q.slice(0, 240)).slice(0, 200),
    badges: Object.fromEntries(Object.entries(t.badges || {}).filter(([k, v]) => BADGES.some((b) => b.id === k) && typeof v === 'string').map(([k, v]) => [k, v.slice(0, 40)])),
  };
  saveThemeText(clean);
  await replaceImages(obj.images || {});
}

export async function resetTheme() {
  update((s) => { s.theme = null; });
  await replaceImages({});
}
