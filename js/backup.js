import { get, update, replaceAll, snapshotBeforeImport, stateProblem, undoRestore, brokenData } from './store.js';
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
      // Sharing only tells us an app was picked, not that the file was saved there.
      if (!confirm('Did the backup file arrive (for example in Google Drive)?\n\nOK = yes. Cancel = not sure, keep reminding me.')) { toast('Not marked as backed up. Try again or use Download file.', 4500); return false; }
      markDone();
      toast('Backup done.');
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
  if (!d || !Array.isArray(d.weights) || !d.foodLog || !Array.isArray(d.sessions) || !d.profile) return 'Backup file looks damaged: parts are missing. Nothing was changed.';
  const problem = stateProblem(d);
  return problem ? `Backup file looks damaged: ${problem}. Nothing was changed.` : null;
}

export async function importBackup(file) {
  const text = await file.text();
  let obj;
  try { obj = JSON.parse(text); } catch { return toast('Could not read that file.'); }
  const err = validateBackup(obj);
  if (err) return toast(err, 6000);
  const days = Object.keys(obj.data.foodLog).length;
  if (!confirm(`Restore backup from ${obj.exportedAt?.slice(0, 10)}? (${days} food days, ${obj.data.weights.length} weigh-ins, ${obj.data.sessions.length} workouts). This replaces what's on this phone now.${brokenData() ? '' : ' You can undo it under More.'}`)) return;
  snapshotBeforeImport();
  replaceAll(obj.data);
  if (obj.themeImages && typeof obj.themeImages === 'object') { try { await replaceImages(obj.themeImages); } catch (e) { console.warn(e); } }
  toast('Backup restored.');
  setTimeout(() => location.reload(), 600);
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
