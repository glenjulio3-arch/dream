// Backup file format helpers. Pure (tests/backup.test.mjs).
export const KEEP_SNAPSHOTS = 7;
export const keepDates = (dates, n = KEEP_SNAPSHOTS) => [...dates].sort().slice(-n);

// Blob parts of a backup file: the app data, then every photo. Kept as parts so large backups don't need one giant string.
export function backupParts({ data, themeImages, photos, exportedAt }) {
  const head = JSON.stringify({ app: 'dream-fitness', exportedAt, data, themeImages });
  const parts = [head.slice(0, -1), ',"photos":['];
  photos.forEach((p, i) => parts.push((i ? ',' : '') + JSON.stringify(p)));
  parts.push(']}');
  return parts;
}

const POSES = ['front', 'side', 'back'], MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** One photo from a file -> a clean record {id, kind, date, ..., jpeg}, or null if it isn't a photo this app made. */
export function cleanPhoto(p) {
  if (!p || typeof p !== 'object') return null;
  if (typeof p.id !== 'string' || !/^[a-z0-9]{4,40}$/i.test(p.id) || !DAY.test(p.date)) return null;
  if (typeof p.jpeg !== 'string' || !p.jpeg.startsWith('/9j/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(p.jpeg)) return null; // every JPEG starts with these bytes
  const kind = p.kind === 'progress' ? 'progress' : p.kind === 'meal' ? 'meal' : null;
  if (!kind || (kind === 'progress' && !POSES.includes(p.pose)) || (kind === 'meal' && !MEALS.includes(p.meal))) return null;
  return { id: p.id, kind, date: p.date, ...(kind === 'meal' ? { meal: p.meal } : { pose: p.pose }), w: +p.w || 0, h: +p.h || 0, created: typeof p.created === 'string' ? p.created.slice(0, 30) : p.date, jpeg: p.jpeg };
}

export const sizeText = (bytes) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(1)} MB`);
