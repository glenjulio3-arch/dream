// Shown instead of a blank or stuck screen: when saved data can't be read, or when a screen crashes.
import { brokenData, hasUndoRestore, replaceAll, blankState } from './store.js';
import { importBackup, downloadDamaged, downloadBackup, undoLastRestore } from './backup.js';
import { snapshots, restoreSnapshot } from './autobackup.js';
import { esc, delegate } from './ui.js';

export function renderRecovery(error = null) {
  const bad = brokenData();
  const html = `<header class="top"><h1>${bad ? "Your data couldn't be read" : 'This screen has a problem'}</h1></header>
  <section class="card banner warn"><p>${bad
    ? 'The saved data on this phone is damaged. Nothing has been deleted: a copy is kept and the app will not save over it until you choose.'
    : 'Your data is still saved. Reloading or opening Today usually fixes it.'}</p>
    <p class="small muted">Details: ${esc(bad?.reason || error?.message || 'unknown')}</p></section>
  <section class="card stack">
    ${bad ? '' : '<button class="btn primary" data-act="reload">Reload</button><button class="btn" data-act="today">Open Today</button><button class="btn" data-act="backup">Download a backup</button>'}
    ${bad ? '<button class="btn" data-act="damaged">1. Save the damaged copy</button>' : ''}
    <button class="btn ${bad ? 'primary' : ''}" data-act="restore">${bad ? '2. ' : ''}Restore a backup file…</button>
    <div class="copies stack"></div>
    ${hasUndoRestore() ? '<button class="btn" data-act="undo">Undo the last restore</button>' : ''}
    ${bad ? '<button class="btn ghost danger" data-act="fresh">Start over with empty data</button>' : ''}
    <input type="file" accept="application/json,.json" class="hidden" id="restore">
  </section>`;
  const mount = (root) => {
    const fi = root.querySelector('#restore');
    fi.onchange = () => { if (fi.files[0]) importBackup(fi.files[0]); fi.value = ''; };
    snapshots().then((list) => {
      const box = root.querySelector('.copies');
      if (box) box.innerHTML = list.slice(0, 7).map((x) => `<button class="btn" data-act="copy" data-d="${esc(x.date)}">Use the phone's own copy from ${esc(x.date)}</button>`).join('');
    });
    delegate(root, {
      copy: (b) => restoreSnapshot(b.dataset.d),
      reload: () => location.reload(),
      today: () => { location.hash = '#/today'; location.reload(); },
      backup: () => downloadBackup(),
      damaged: () => downloadDamaged(),
      restore: () => fi.click(),
      undo: () => undoLastRestore(),
      fresh: () => {
        if (!confirm('Start with empty data? Save the damaged copy first if you want any chance of rescuing it.')) return;
        replaceAll(blankState());
        location.hash = '#/today'; location.reload();
      },
    });
  };
  return { html, mount };
}
