// Game-layer theme. The default theme is original (covert serpent cell). A personal theme pack
// (names, quotes, pictures) can be loaded on the phone: text lives in app state, pictures in
// IndexedDB. Nothing from a theme pack is ever uploaded or committed; it only travels inside
// your own backup files.
import { get, update } from './store.js';
import { RANKS, BADGES } from './rpgcore.js';
import { ITEMS, SECTORS } from './gear.js';

export const DEFAULT_THEME = {
  name: 'Serpent Cell (default)',
  title: 'Operative',
  labels: {
    xp: 'XP', level: 'Level', streak: 'Week streak', shields: 'Shields', missions: "Today's missions", thisWeek: 'This week',
    badges: 'Commendations', record: 'Service record', log: 'Supply log', protein: 'Protein ration', onTarget: 'On target',
    weigh: 'Recon', workout: 'Field op',
    ops: 'Weekly operations', op: 'Operation complete', opsAll: 'All three operations', loot: 'Loot recovered', armoury: 'Armoury', salvage: 'Salvage',
    sectors: 'Worlds liberated', sector: 'Sector liberated', stats: 'Attributes', str: 'Strength', end: 'Endurance', dis: 'Discipline', cun: 'Cunning', workout2: 'Extra op', cardio: 'Long march (20+ min cardio)', pr: 'New best lift',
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
  items: {}, // item id -> custom name
  sectors: [], // custom sector names, in order
};

// Image slots a pack can fill. rank_<minLevel> slots come from the rank list.
export const IMAGE_SLOTS = [['avatar', 'Avatar / portrait'], ['banner', 'Card background'], ['levelup', 'Promotion picture'], ['texture', 'Texture (small tile, repeats behind the game card)']];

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
export const itemName = (it) => (it && (theme().items?.[it.id] || it.name)) || '';
export const sectorName = (i) => theme().sectors?.[i] || SECTORS[i]?.[0] || `Sector ${i + 1}`;

// "Default name = my name" lines for items and sectors.
export function namesToText(t) {
  const it = ITEMS.filter((x) => t.items?.[x.id]).map((x) => `${x.name} = ${t.items[x.id]}`);
  const se = SECTORS.map(([n], i) => (t.sectors?.[i] ? `${n} = ${t.sectors[i]}` : null)).filter(Boolean);
  return [...it, ...se].join('\n');
}
export function parseNames(text) {
  const items = {}, sectors = [];
  for (const line of String(text || '').split('\n')) {
    const m = line.match(/^(.+?)\s*=\s*(.+)$/);
    if (!m) continue;
    const from = m[1].trim().toLowerCase(), to = m[2].trim().slice(0, 40);
    const it = ITEMS.find((x) => x.name.toLowerCase() === from || x.id === from);
    if (it) { items[it.id] = to; continue; }
    const si = SECTORS.findIndex(([n]) => n.toLowerCase() === from);
    if (si >= 0) sectors[si] = to;
  }
  return { items, sectors: Array.from(sectors, (x) => x || '') };
}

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
export const SAFE_SLOT = /^(avatar|banner|levelup|texture|rank_\d{1,3}|item_[a-z]_[a-z]{1,16})$/;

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

// ---------- style: colours (validated for readability) ----------
// Pack colours override the default skin. Each must be a #rrggbb colour and keep text readable,
// otherwise it is dropped. Keys map to CSS variables in css/app.css.
export const STYLE_KEYS = { bg: '--bg', card: '--card', accent: '--acc', gold: '--brass', steel: '--steel' };
const TEXT = '#e6efee', INK = '#04221c';
function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a, b) { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); }

export function cleanStyle(raw) {
  const style = {}, dropped = [];
  for (const [k, v] of Object.entries(raw || {})) if (k in STYLE_KEYS) { if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) style[k] = v.toLowerCase(); else dropped.push(k); }
  for (const k of ['bg', 'card']) if (style[k] && contrast(TEXT, style[k]) < 7) { delete style[k]; dropped.push(k); }
  const bg = style.bg || '#0a1214', card = style.card || '#111c1f';
  for (const k of ['accent', 'gold', 'steel']) if (style[k] && Math.min(contrast(style[k], card), contrast(style[k], bg)) < 4.5) { delete style[k]; dropped.push(k); }
  if (style.accent && contrast(style.accent, INK) < 4.5) { delete style.accent; dropped.push('accent'); }
  return { style: Object.keys(style).length ? style : undefined, dropped: [...new Set(dropped)] };
}

export function applyStyle() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement.style, st = theme().style || {};
  for (const [k, v] of Object.entries(STYLE_KEYS)) { if (st[k]) root.setProperty(v, st[k]); else root.removeProperty(v); }
  const tex = image('texture');
  if (tex) { root.setProperty('--scales', `url("${tex}")`); root.setProperty('--scales-size', '40px auto'); } else { root.removeProperty('--scales'); root.removeProperty('--scales-size'); }
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', st.bg || '#0a1214');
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
    style: cleanStyle(t.style).style,
    badges: Object.fromEntries(Object.entries(t.badges || {}).filter(([k, v]) => BADGES.some((b) => b.id === k) && typeof v === 'string').map(([k, v]) => [k, v.slice(0, 40)])),
    items: Object.fromEntries(Object.entries(t.items || {}).filter(([k, v]) => ITEMS.some((x) => x.id === k) && typeof v === 'string').map(([k, v]) => [k, v.slice(0, 40)])),
    sectors: (Array.isArray(t.sectors) ? t.sectors : []).slice(0, SECTORS.length).map((x) => (typeof x === 'string' ? x.slice(0, 40) : '')),
  };
  saveThemeText(clean);
  await replaceImages(obj.images || {});
  return cleanStyle(t.style).dropped;
}

export async function resetTheme() {
  update((s) => { s.theme = null; });
  await replaceImages({});
}
