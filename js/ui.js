import { get } from './store.js';
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const n0 = (x) => (x == null || !isFinite(x) ? '–' : Math.round(x).toLocaleString('en-US'));
export const n1 = (x) => (x == null || !isFinite(x) ? '–' : (Math.round(x * 10) / 10).toString());

// Original three-headed hydra mark used as the default emblem (no third-party art).
export const SIGIL = '<svg class="sigil" viewBox="0 0 48 48" aria-hidden="true"><defs><g id="hyd-h"><path d="M-1-2.6L5-4.2 10.6-2.2 6.2-.4 10.2 2.4 4.6 3.4-1 2.6Z" fill="currentColor" stroke-width="1.2"/><circle cx="4.2" cy="-1.9" r="1" stroke="none" style="fill:var(--deep)"/></g></defs><g transform="translate(3 2.5) scale(.875)" stroke-width="2.8"><path d="M24 37c-7 0-12 2.2-10 5.2 2.2 3.2 17 3.4 20.5.4 2.6-2.2-.2-4.4-4.5-5"/><path d="M34.5 42.6c3.5 1 7.5-.2 9.5-3.4"/><path d="M21.5 36.5C14 33 9 23 14 15c2.5-4-1.5-7-6-5"/><path d="M26.5 36.5C34 33 39 23 34 15c-2.5-4 1.5-7 6-5"/><path d="M24 36c-3-6 3-11 1-17-1.4-4.2-.6-8 2.6-11"/><use href="#hyd-h" transform="translate(8 10) scale(-1 1) rotate(-15)"/><use href="#hyd-h" transform="translate(40 10) rotate(-15)"/><use href="#hyd-h" transform="translate(27.6 8) rotate(-55)"/></g></svg>';

// action: optional {label, fn}, e.g. an Undo button. Toasts with an action stay up longer.
export function toast(msg, ms = 2600, action = null) {
  document.querySelectorAll('.toast').forEach((x) => x.remove());
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  if (action) {
    const b = document.createElement('button');
    b.className = 'toast-act';
    b.textContent = action.label;
    b.onclick = () => { t.remove(); action.fn(); };
    t.appendChild(b);
    t.classList.add('has-act');
    ms = Math.max(ms, 6000);
  }
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, ms);
}

// Delegated clicks: elements with data-act="name" call handlers[name](el, event).
export function delegate(root, handlers) {
  root.onclick = (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el || !root.contains(el)) return;
    const fn = handlers[el.dataset.act];
    if (fn) { ev.preventDefault(); fn(el, ev); }
  };
}

const openSheets = []; // close functions, oldest first
export function closeSheets() { while (openSheets.length) openSheets[openSheets.length - 1](); }

// Bottom sheet. Android's Back button closes it (CloseWatcher, Chrome). Returns {el, close}. mount(el, close) wires it up.
export function sheet(html, mount) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button class="sheet-x" aria-label="Close">✕</button>${html}</div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('noscroll');
  let watcher = null;
  const close = () => {
    const i = openSheets.indexOf(close);
    if (i < 0) return;
    openSheets.splice(i, 1);
    watcher?.destroy();
    wrap.remove(); if (!document.querySelector('.sheet-wrap')) document.body.classList.remove('noscroll');
  };
  openSheets.push(close);
  try { if ('CloseWatcher' in window) { watcher = new window.CloseWatcher(); watcher.onclose = close; } } catch {}
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  wrap.querySelector('.sheet-x').onclick = close;
  if (mount) mount(wrap.querySelector('.sheet'), close);
  return { el: wrap, close };
}

export function bar(value, target, { min = null, cls = '' } = {}) {
  const pct = target ? Math.min((value / target) * 100, 100) : 0;
  const over = target && value > target * 1.1;
  const minMark = min && target ? `<i class="mark" style="left:${Math.min((min / target) * 100, 100)}%"></i>` : '';
  return `<div class="bar ${cls} ${over ? 'over' : ''}"><b style="width:${pct}%"></b>${minMark}</div>`;
}

// Simple SVG line chart. series: [{date, raw, trend}]. Shows raw dots and trend line.
export function lineChart(series, { unit = '', goal = null, height = 170 } = {}) {
  if (series.length < 2) return '<p class="muted small">Add at least two entries to see a chart.</p>';
  const W = 340, H = height, pl = 34, pr = 8, pt = 10, pb = 22;
  const vals = series.flatMap((p) => [p.raw, p.trend]).filter((v) => v != null);
  if (goal != null && goal >= Math.min(...vals) - 5) vals.push(goal);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 2) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
  const x = (i) => pl + (i / (series.length - 1)) * (W - pl - pr);
  const y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  const path = series.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.trend).toFixed(1)}`).join('');
  const dots = series.map((p, i) => (p.raw == null ? '' : `<circle cx="${x(i).toFixed(1)}" cy="${y(p.raw).toFixed(1)}" r="2.6"/>`)).join('');
  const ticks = [hi - pad, (hi + lo) / 2, lo + pad].map((v) => `<text x="${pl - 4}" y="${y(v) + 3}" text-anchor="end">${v.toFixed(1)}</text><line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" class="grid"/>`).join('');
  const goalLine = goal != null && goal >= lo && goal <= hi ? `<line class="goal" x1="${pl}" x2="${W - pr}" y1="${y(goal)}" y2="${y(goal)}"/><text class="goal-t" x="${W - pr}" y="${y(goal) - 3}" text-anchor="end">goal ${goal}${unit}</text>` : '';
  const d0 = series[0].date.slice(5), d1 = series[series.length - 1].date.slice(5);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="trend chart">${ticks}${goalLine}<g class="dots">${dots}</g><path class="trend" d="${path}"/><text x="${pl}" y="${H - 6}">${d0}</text><text x="${W - pr}" y="${H - 6}" text-anchor="end">${d1}</text></svg>`;
}

export function field(label, inner, hint = '') {
  return `<label class="field"><span>${label}</span>${inner}${hint ? `<small class="muted">${hint}</small>` : ''}</label>`;
}

// Vibration (Android). Off when the user turns vibration off under More.
// Pulses under ~30 ms are too short for many phone motors to be felt, so these are 40 ms and up.
export const BUZZ = { tap: 40, xp: [50, 70, 50], badge: [60, 60, 60, 60, 120], promo: [90, 70, 90, 70, 220] };
// Returns 'ok' | 'off' | 'unsupported' | 'blocked' (the browser refused, e.g. before the first tap on the page).
export function buzz(pattern = 'tap', { force = false } = {}) {
  if (!force && get().haptics === false) return 'off';
  if (typeof navigator.vibrate !== 'function') return 'unsupported';
  // Chrome ignores vibrate() until the page has been tapped once (e.g. an XP buzz right after opening the app).
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return 'blocked';
  try { return navigator.vibrate(BUZZ[pattern] ?? pattern) ? 'ok' : 'blocked'; } catch { return 'unsupported'; }
}

export const calmMotion = () => document.documentElement.dataset.skin === 'plain' || matchMedia('(prefers-reduced-motion: reduce)').matches;

// "Decrypt" text effect: random glyphs settle into the real text, left to right.
export function decrypt(el, ms = 750) {
  if (!el || calmMotion()) return;
  const final = el.textContent, glyphs = '#%&*+=/<>?ΔΞΣΨ01';
  const t0 = performance.now();
  el.setAttribute('aria-label', final);
  const step = (t) => {
    const k = Math.min(1, (t - t0) / ms), fixed = Math.floor(final.length * k);
    el.textContent = final.slice(0, fixed) + [...final.slice(fixed)].map((c) => (c === ' ' ? ' ' : glyphs[(Math.random() * glyphs.length) | 0])).join('');
    if (k < 1) requestAnimationFrame(step); else { el.textContent = final; el.removeAttribute('aria-label'); }
  };
  requestAnimationFrame(step);
}
