import { get, update, replaceAll, snapshotBeforeImport, stateProblem, undoRestore, brokenData } from './store.js';
import { ymd, daysBetween } from './calc.js';
import { toast, sheet, delegate, esc } from './ui.js';
import { photosForBackup, restorePhotos } from './photos.js';
import { backupParts, sizeText } from './backupcore.js';
import { allImages, replaceImages } from './theme.js';

// Everything in one file: app data, theme pictures (IndexedDB) and all meal and progress photos (IndexedDB).
// Photos that can't be read never block the backup of everything else, but the result says so.
export async function buildBackup() {
  let photos = [], photosFailed = false;
  try { photos = await photosForBackup(); } catch (e) { console.warn('photos unreadable', e); photosFailed = true; }
  const parts = backupParts({ data: get(), themeImages: allImages(), photos, exportedAt: new Date().toISOString() });
  return { blob: new Blob(parts, { type: 'application/json' }), photos: photos.length, photosFailed };
}

const fileName = () => `dream-backup-${ymd()}.json`;
const count = (n) => `${n} photo${n === 1 ? '' : 's'}`;
const what = (b) => (b.photosFailed ? 'WITHOUT photos (they could not be read)' : b.photos ? `with ${count(b.photos)}` : 'no photos to save yet');

function markDone() { update((s) => { s.lastBackup = new Date().toISOString(); }); }

// Android: opens the share sheet so the file can go straight to Google Drive, WhatsApp-to-self, etc.
export async function shareBackup() {
  toast('Preparing the backup…', 15000);
  const b = await buildBackup();
  const file = new File([b.blob], fileName(), { type: 'application/json' });
  if (!(navigator.canShare && navigator.canShare({ files: [file] }))) return saveFile(b);
  const sent = await send(file, b);
  if (sent !== 'tap') return sent;
  // Many photos take a few seconds to pack, and Chrome then wants a fresh tap before it opens the share sheet.
  return new Promise((res) => {
    let done = false;
    const { el } = sheet(`<h2>Backup ready</h2><p>${esc(sizeText(b.blob.size))}, ${esc(what(b))}.</p><div class="row gap wrap"><button class="btn primary grow" data-act="send">Send it</button><button class="btn" data-act="dl">Download instead</button></div>`, (sh, close) => {
      delegate(sh, {
        send: async () => { done = true; const r = await send(file, b); close(); res(r === 'tap' ? saveFile(b) : r); },
        dl: () => { done = true; close(); res(saveFile(b)); },
      });
    });
    const obs = new MutationObserver(() => { if (!document.body.contains(el)) { obs.disconnect(); if (!done) res(false); } });
    obs.observe(document.body, { childList: true });
  });
}

// -> true (arrived), false (cancelled or unsure) or 'tap' (Chrome wants another tap)
async function send(file, b) {
  try {
    await navigator.share({ files: [file], title: 'Fitness app backup' });
  } catch (e) {
    if (e.name === 'AbortError') { toast('Backup cancelled.'); return false; }
    if (e.name === 'NotAllowedError' && !navigator.userActivation?.isActive) return 'tap';
    return saveFile(b); // for example too large to share
  }
  // Sharing only tells us an app was picked, not that the file was saved there.
  if (!confirm(`Did the backup file arrive (for example in Google Drive)? It is ${sizeText(b.blob.size)}, ${what(b)}.\n\nOK = yes. Cancel = not sure, keep reminding me.`)) { toast('Not marked as backed up. Try again or use Download file.', 4500); return false; }
  markDone();
  toast(`Backup done, ${what(b)}.`, 4000);
  return true;
}

function saveFile(b) {
  const url = URL.createObjectURL(b.blob);
  const a = document.createElement('a');
  a.href = url; a.download = fileName();
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  markDone();
  toast(`Backup saved to Downloads, ${what(b)}.`, 4000);
  return true;
}
export async function downloadBackup() { toast('Preparing the backup…', 15000); return saveFile(await buildBackup()); }

export function validateBackup(obj) {
  if (!obj || obj.app !== 'dream-fitness' || typeof obj.data !== 'object') return 'This is not a backup from this app.';
  const d = obj.data;
  if (!d || !Array.isArray(d.weights) || !d.foodLog || !Array.isArray(d.sessions) || !d.profile) return 'Backup file looks damaged: parts are missing. Nothing was changed.';
  const problem = stateProblem(d);
  return problem ? `Backup file looks damaged: ${problem}. Nothing was changed.` : null;
}

export async function importBackup(file) {
  const text = await file.text();
  let obj;
  try { obj = JSON.parse(text); } catch { return toast('Could not read that file.'); }
  if (obj?.app === 'dream-fitness-photos') return importPhotos(obj); // a photo-only file from before photos were in the backup
  const err = validateBackup(obj);
  if (err) return toast(err, 6000);
  const pics = Array.isArray(obj.photos) ? obj.photos : [];
  const days = Object.keys(obj.data.foodLog).length;
  if (!confirm(`Restore backup from ${obj.exportedAt?.slice(0, 10)}? (${days} food days, ${obj.data.weights.length} weigh-ins, ${obj.data.sessions.length} workouts, ${pics.length ? count(pics.length) : 'no photos'}). This replaces what's on this phone now; photos already here stay.${brokenData() ? '' : ' You can undo it under More.'}`)) return;
  snapshotBeforeImport();
  replaceAll(obj.data);
  if (obj.themeImages && typeof obj.themeImages === 'object') { try { await replaceImages(obj.themeImages); } catch (e) { console.warn(e); } }
  const msg = await addPhotos(pics);
  toast(`Backup restored.${msg}`, 4000);
  setTimeout(() => location.reload(), msg.includes('could not') ? 3500 : 900);
}

async function addPhotos(pics) {
  if (!pics.length) return '';
  try {
    const r = await restorePhotos(pics);
    return ` ${count(r.added)} added${r.had ? `, ${r.had} already here` : ''}${r.bad ? `, ${r.bad} could not be read` : ''}.`;
  } catch (e) { return ` Some photos could not be restored: ${e.message}`; }
}

// Only the photos of a file (full backup or old photo-only backup); everything else stays as it is.
export async function importPhotos(obj) {
  if (!['dream-fitness', 'dream-fitness-photos'].includes(obj?.app)) return toast('This is not a backup from this app.', 5000);
  if (!Array.isArray(obj.photos) || !obj.photos.length) return toast('There are no photos in that file.', 5000);
  toast('Photos:' + await addPhotos(obj.photos), 5000);
}

export function undoLastRestore() {
  if (!confirm("Go back to the data from before the last restore? What's on the phone now is kept, so you can switch back the same way.")) return;
  if (!undoRestore()) return toast('There is nothing to undo.');
  toast('Restore undone.');
  setTimeout(() => location.reload(), 600);
}

// The raw text of data the app could not read, for a later rescue.
export function downloadDamaged() {
  const url = URL.createObjectURL(new Blob([brokenData()?.raw || ''], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url; a.download = `dream-damaged-${ymd()}.txt`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function backupDue() {
  const st = get();
  const hasData = st.weights.length + st.sessions.length + Object.keys(st.foodLog).length > 2;
  if (!hasData) return false;
  if (!st.lastBackup) return true;
  return daysBetween(ymd(new Date(st.lastBackup)), ymd()) >= 7;
}
