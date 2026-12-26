// Rest timer between sets, and keeping the screen on during a workout.
import { get, update } from './store.js';
import { buzz, toast } from './ui.js';

export const REST_CHOICES = [0, 60, 90, 120, 150, 180];
export const restSec = () => get().restSec ?? 90;
export const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

let endAt = 0, tick = null, bar = null;

export function startRest(sec = restSec()) {
  if (!(sec > 0)) return;
  endAt = Date.now() + sec * 1000;
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'rest-bar';
    bar.innerHTML = '<span>Rest <b role="timer"></b></span><button class="btn sm" data-r="add">+30 s</button><button class="btn sm ghost" data-r="skip">Skip</button>';
    bar.onclick = (e) => {
      const r = e.target.closest('[data-r]')?.dataset.r;
      if (r === 'add') { endAt += 30000; show(); } else if (r === 'skip') stopRest();
    };
    document.body.appendChild(bar);
    document.body.classList.add('resting');
  }
  clearInterval(tick);
  tick = setInterval(show, 250);
  show();
}

export function stopRest() {
  clearInterval(tick); tick = null;
  bar?.remove(); bar = null;
  document.body.classList.remove('resting');
}

function show() {
  // Clock time, not counted ticks: right even after the phone was locked for a while.
  const left = Math.ceil((endAt - Date.now()) / 1000);
  if (left > 0) { bar.querySelector('b').textContent = mmss(left); return; }
  const late = left < -20; // came back long after it ended
  stopRest();
  if (!late) { buzz([200, 100, 200, 100, 300]); toast('Rest over. Next set.', 3000); }
}

export function restPicker() {
  return `<label class="inline small">Rest timer <select class="rest-pick">${REST_CHOICES.map((s) => `<option value="${s}" ${s === restSec() ? 'selected' : ''}>${s ? mmss(s) : 'Off'}</option>`).join('')}</select></label>`;
}
export function mountRestPicker(root) {
  const el = root.querySelector('.rest-pick');
  if (el) el.onchange = () => { update((s) => { s.restSec = +el.value; }); if (!+el.value) stopRest(); };
}

// ---- screen on (Screen Wake Lock) ----
let lock = null, want = false;
async function acquire() {
  if (!want || lock || document.hidden || !navigator.wakeLock) return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { lock = null; });
    if (!want) lock.release();
  } catch { lock = null; } // refused in battery saver: nothing to do
}
export function keepAwake(on) {
  want = on;
  if (on) acquire(); else { lock?.release(); stopRest(); }
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', acquire); // the phone drops the lock when hidden
