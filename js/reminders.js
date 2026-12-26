// Reminders (#/reminders): choose times, turn on push on this phone, copy the setup code for the
// GitHub job that sends them (.github/workflows/reminders.yml). The VAPID keys are made on the phone,
// so the private key only exists on this phone and in your own repo secret.
import { get, update } from './store.js';
import { ymd, addDays } from './calc.js';
import { restDates } from './diarycore.js';
import { esc, delegate, toast } from './ui.js';
import { dayEntries } from './food.js';
import { trackStartOf, firstReviewDay } from './reviewcore.js';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const ALL = [0, 1, 2, 3, 4, 5, 6];
export const DEFAULT_REMINDERS = [
  { k: 'weigh', label: '⚖ Weigh-in', t: '06:30', d: ALL, on: true },
  { k: 'breakfast', label: '🍳 Breakfast', t: '08:00', d: ALL, on: true },
  { k: 'lunch', label: '🍜 Lunch', t: '12:30', d: ALL, on: true },
  { k: 'dinner', label: '🍽 Dinner', t: '19:30', d: ALL, on: true },
  { k: 'train', label: '🏋 Training day', t: '17:00', d: [0, 1, 3, 4], on: true },
  { k: 'review', label: '📅 Weekly review (Monday report)', t: '08:00', d: [0], on: true },
];
const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

const cfg = () => {
  const r = get().reminders || {};
  // old default (Sunday 19:00) moves to the new Monday-morning report
  const saved = (r.list || []).filter((x) => !(x.k === 'review' && x.t === '19:00' && String(x.d) === '6'));
  const list = DEFAULT_REMINDERS.map((d) => ({ ...d, ...(saved.find((x) => x.k === d.k) || {}), label: d.label }));
  return { list, vapid: r.vapid || null, sub: r.sub || null, copiedAt: r.copiedAt || null, changedAt: r.changedAt || null };
};
const save = (patch) => update((s) => { s.reminders = { ...(s.reminders || {}), ...patch }; });

// Repo page for the secret, derived from the Pages URL (user.github.io/repo -> github.com/user/repo).
function repoUrl() {
  const m = location.hostname.match(/^([^.]+)\.github\.io$/);
  const repo = location.pathname.split('/').filter(Boolean)[0];
  return m && repo ? `https://github.com/${m[1]}/${repo}` : null;
}
const appUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function makeVapid() {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
  const pub = b64u(await crypto.subtle.exportKey('raw', k.publicKey));
  const priv = (await crypto.subtle.exportKey('jwk', k.privateKey)).d;
  return { pub, priv };
}

export function setupCode(c = cfg()) {
  const first = firstReviewDay(trackStartOf(get()));
  const r = c.list.filter((x) => x.on).map(({ k, t, d }) => ({ k, t, d, ...(k === 'review' && first ? { from: first } : {}) }));
  const json = JSON.stringify({ v: 1, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, app: appUrl(), sub: c.sub, vapid: c.vapid, r });
  return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function turnOn() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return toast('This browser has no push support. Use Chrome on Android with the app installed.', 5000);
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return toast('Notifications are blocked. Allow them for this app in Android settings, then try again.', 6000);
  const reg = await navigator.serviceWorker.ready;
  let { vapid } = cfg();
  let sub = await reg.pushManager.getSubscription();
  if (!vapid || (sub && b64u(sub.options.applicationServerKey) !== vapid.pub)) {
    if (sub) await sub.unsubscribe();
    vapid = await makeVapid();
    sub = null;
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64u(vapid.pub) });
  save({ vapid, sub: sub.toJSON(), changedAt: new Date().toISOString() });
  await reg.showNotification('Notifications on ✓', { body: 'Next: copy the setup code into GitHub.', icon: 'icons/icon-192.png', tag: 'dream-test' });
  toast('Notifications are on for this phone.');
}

export function renderReminders(_p, rerender) {
  const c = cfg();
  const perm = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  const ready = perm === 'granted' && c.sub;
  const stale = c.copiedAt && c.changedAt && c.changedAt > c.copiedAt;
  const repo = repoUrl();
  const html = `<header class="top"><a class="icon" href="#/more" aria-label="Back">‹</a><h1>Reminders</h1><span></span></header>
  <section class="card"><h2>When</h2>
    ${c.list.map((r, i) => `<div class="rem ${r.on ? '' : 'off'}">
      <label class="rem-h"><input type="checkbox" data-i="${i}" class="rem-on" ${r.on ? 'checked' : ''}> <b>${esc(r.label)}</b></label>
      <select class="rem-t" data-i="${i}">${TIMES.map((t) => `<option ${t === r.t ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <div class="chips rem-d">${DAYS.map((d, di) => `<button class="chip ${r.d.includes(di) ? 'on' : ''}" data-act="day" data-i="${i}" data-d="${di}">${d}</button>`).join('')}</div>
    </div>`).join('')}
    <p class="small muted">Times are on the hour or half hour. GitHub's scheduler can run late, so a reminder may arrive up to ~30 minutes after its time, and on rare busy days one can be skipped. If you already logged that meal, weighed in or trained, the reminder says so quietly instead.</p>
  </section>
  <section class="card"><h2>Set up (once)</h2>
    <ol class="setup">
      <li><b>Turn on notifications</b> for this phone. ${ready ? '<span class="ok">✓ On</span>' : ''}<br><button class="btn sm ${ready ? 'ghost' : 'primary'}" data-act="on">${ready ? 'Re-check / send local test' : 'Turn on'}</button></li>
      <li><b>Copy the setup code.</b> It holds your phone's push address, your times and a key made on this phone, so treat it like a password.<br><button class="btn sm ${ready ? 'primary' : ''}" data-act="copy" ${c.sub ? "" : "disabled"}>⧉ Copy setup code</button>${stale ? '<br><span class="warn small">You changed times or keys since your last copy: copy again and update the secret.</span>' : ''}</li>
      <li><b>Save it in GitHub</b> as a repository secret named <code>PUSH_CONFIG</code>: ${repo ? `<a href="${repo}/settings/secrets/actions/new" target="_blank" rel="noopener">open the secret page</a>` : 'repo › Settings › Secrets and variables › Actions › New repository secret'}. Name <code>PUSH_CONFIG</code>, paste, Add secret. (Updating later: same page, edit PUSH_CONFIG.)</li>
      <li><b>Test it:</b> ${repo ? `<a href="${repo}/actions/workflows/reminders.yml" target="_blank" rel="noopener">open the Reminders job</a>` : 'repo › Actions › Reminders'} › Run workflow › Run. A "Reminders work ✓" notification should arrive within a minute or two.</li>
    </ol>
    <p class="small muted">To stop all reminders, delete the PUSH_CONFIG secret (or untick everything, copy and save again). GitHub pauses scheduled jobs in repos with no commits for 60 days; if reminders stop, re-enable the job on the Actions page.</p>
  </section>`;
  const mount = (root) => {
    root.onchange = (e) => {
      const t = e.target, i = +t.dataset.i;
      if (!t.classList.contains('rem-on') && !t.classList.contains('rem-t')) return;
      const list = cfg().list;
      if (t.classList.contains('rem-on')) list[i].on = t.checked; else list[i].t = t.value;
      save({ list: list.map(({ label, ...x }) => x), changedAt: new Date().toISOString() });
      rerender();
    };
    delegate(root, {
      day: (b) => {
        const list = cfg().list, i = +b.dataset.i, d = +b.dataset.d;
        const set = new Set(list[i].d); if (set.has(d)) set.delete(d); else set.add(d);
        list[i].d = [...set].sort();
        save({ list: list.map(({ label, ...x }) => x), changedAt: new Date().toISOString() });
        rerender();
      },
      on: async () => { try { await turnOn(); } catch (e) { console.error(e); toast('Could not turn on notifications: ' + e.message, 6000); } rerender(); },
      copy: async () => {
        try { await navigator.clipboard.writeText(setupCode()); save({ copiedAt: new Date().toISOString() }); toast('Setup code copied. Paste it as the PUSH_CONFIG secret.', 4500); rerender(); }
        catch { toast('Could not copy to the clipboard.'); }
      },
    });
  };
  return { html, mount };
}

// Tiny status the service worker reads to word reminders ("Lunch logged ✓" vs "Log lunch").
export async function writeStatus() {
  try {
    if (!('caches' in window)) return;
    const st = get();
    const d = ymd();
    const es = dayEntries(d);
    const status = { date: d, meals: [...new Set(es.map((e) => e.meal))], kcal: Math.round(es.reduce((a, e) => a + (e.kcal || 0), 0)), protein: Math.round(es.reduce((a, e) => a + (e.p || 0), 0)), weighed: st.weights.some((w) => w.date === d), trained: st.sessions.some((s) => s.date === d), rest: restDates(st.diary, d, addDays(d, 60)) };
    const c = await caches.open('dream-status');
    await c.put('status.json', new Response(JSON.stringify(status), { headers: { 'content-type': 'application/json' } }));
  } catch (e) { console.warn('status write failed', e); }
}
