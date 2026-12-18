export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const n0 = (x) => (x == null || !isFinite(x) ? '–' : Math.round(x).toLocaleString('en-US'));
export const n1 = (x) => (x == null || !isFinite(x) ? '–' : (Math.round(x * 10) / 10).toString());

// Original serpent mark used as the default emblem (no third-party art).
export const SIGIL = '<svg class="sigil" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 21c-3-2.5-.5-7.5 5.5-7.5s8.5-4.5 5-8.5"/><path d="M14.6 4.6l2.6-1.8 2.3 2.3-1.8 2.6z"/><circle cx="17.6" cy="4.6" r=".5" fill="currentColor"/><path d="M5.5 21l-1.8.8"/></svg>';

export function toast(msg, ms = 2600) {
  document.querySelectorAll('.toast').forEach((x) => x.remove());
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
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

// Bottom sheet. Returns {el, close}. mount(el, close) wires it up.
export function sheet(html, mount) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button class="sheet-x" aria-label="Close">✕</button>${html}</div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('noscroll');
  const close = () => { wrap.remove(); if (!document.querySelector('.sheet-wrap')) document.body.classList.remove('noscroll'); };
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
