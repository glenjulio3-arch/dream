import { get, update, replaceAll, snapshotBeforeImport } from './store.js';
import { ymd, daysBetween } from './calc.js';
import { toast } from './ui.js';
import { allImages, replaceImages } from './theme.js';

export function backupBlob() {
  // themeImages: pictures from a personal theme pack (IndexedDB), so a restore brings them back too.
  const data = JSON.stringify({ app: 'dream-fitness', exportedAt: new Date().toISOString(), data: get(), themeImages: allImages() });
  return new Blob([data], { type: 'application/json' });
}

const fileName = () => `dream-backup-${ymd()}.json`;

function markDone() { update((s) => { s.lastBackup = new Date().toISOString(); }); }

// Android: opens the share sheet so the file can go straight to Google Drive, WhatsApp-to-self, etc.
export async function shareBackup() {
  const file = new File([backupBlob()], fileName(), { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Fitness app backup' });
      markDone();
      toast('Backup shared.');
      return true;
    } catch (e) {
      if (e.name === 'AbortError') return false;
    }
  }
  return downloadBackup();
}

export function downloadBackup() {
  const url = URL.createObjectURL(backupBlob());
  const a = document.createElement('a');
  a.href = url; a.download = fileName();
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  markDone();
  toast('Backup saved to Downloads.');
  return true;
}

export function validateBackup(obj) {
  if (!obj || obj.app !== 'dream-fitness' || typeof obj.data !== 'object') return 'This is not a backup from this app.';
  const d = obj.data;
  if (!Array.isArray(d.weights) || typeof d.foodLog !== 'object' || !Array.isArray(d.sessions)) return 'Backup file looks damaged.';
  return null;
}

export async function importBackup(file) {
  const text = await file.text();
  let obj;
  try { obj = JSON.parse(text); } catch { return toast('Could not read that file.'); }
  const err = validateBackup(obj);
  if (err) return toast(err);
  const days = Object.keys(obj.data.foodLog).length;
  if (!confirm(`Restore backup from ${obj.exportedAt?.slice(0, 10)}? (${days} food days, ${obj.data.weights.length} weigh-ins, ${obj.data.sessions.length} workouts). This replaces what's on this phone now.`)) return;
  snapshotBeforeImport();
  replaceAll(obj.data);
  if (obj.themeImages && typeof obj.themeImages === 'object') { try { await replaceImages(obj.themeImages); } catch (e) { console.warn(e); } }
  toast('Backup restored.');
  setTimeout(() => location.reload(), 600);
}

export function backupDue() {
  const st = get();
  const hasData = st.weights.length + st.sessions.length + Object.keys(st.foodLog).length > 2;
  if (!hasData) return false;
  if (!st.lastBackup) return true;
  return daysBetween(ymd(new Date(st.lastBackup)), ymd()) >= 7;
}
