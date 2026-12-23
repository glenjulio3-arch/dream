// App updates. Android keeps a home-screen app alive in the background, so without this it can run
// an old version for days: we also look for a new one on resume, and offer a one-tap reload.
import { toast } from './ui.js';

const CHECK_EVERY = 60000; // at most one check a minute on resume
let ready = false, reg = null, last = 0, onReady = () => {};

export const updateBanner = () => (ready ? '<div class="card banner"><b>App update ready</b><p class="small">Reload to get the new version. Your data stays as it is.</p><button class="btn sm primary" data-act="applyupdate">Reload</button></div>' : '');
export const updateActions = { applyupdate: () => location.reload() };

// Installed version, e.g. "v22" (the service worker's cache name).
export async function appVersion() {
  try { return (await caches.keys()).filter((k) => /^dream-v\d+$/.test(k)).pop()?.replace('dream-', '') || null; } catch { return null; }
}

// -> 'ready' | 'installing' | 'latest' | 'offline' | 'unsupported'
export async function checkUpdate() {
  if (!reg) return 'unsupported';
  last = Date.now();
  try { await reg.update(); } catch { return 'offline'; }
  return ready ? 'ready' : reg.installing || reg.waiting ? 'installing' : 'latest';
}

function watch(w) {
  // 'activated' (not 'installed'): only then are the old files gone and a reload shows the new version.
  w?.addEventListener('statechange', () => {
    if (w.state !== 'activated') return;
    ready = true;
    toast('App update ready.', 15000, { label: 'Reload', fn: () => location.reload() });
    onReady();
  });
}

export async function startUpdates(rerender) {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  onReady = rerender;
  const had = !!navigator.serviceWorker.controller; // first install is not an update
  reg = await navigator.serviceWorker.register('sw.js');
  last = Date.now();
  if (had) watch(reg.installing);
  reg.addEventListener('updatefound', () => { if (navigator.serviceWorker.controller) watch(reg.installing); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > CHECK_EVERY) checkUpdate(); });
}
