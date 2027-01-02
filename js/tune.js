// Weekly plan tuning: works out next week's changes from last week's log, saves them, and shows them in the review.
import { get, update } from './store.js';
import { addDays, ymd } from './calc.js';
import { exById } from './data.js';
import { styleOf, programFor } from './program.js';
import { stalledLifts } from './gymcore.js';
import { isCardioOnly } from './cardiocore.js';
import { weekStats, defaultWeek, trackStartOf } from './reviewcore.js';
import { dietTargets, dayFull, firstCheckin } from './targets.js';
import { targetFor } from './rpg.js';
import { weeklyGoal, planDaysFor } from './rpgcore.js';
import { AIM_SETS, MUSCLES, setsDone, setsPlanned, tuneFor, tuneWeek } from './tunecore.js';
import { esc, n1 } from './ui.js';
import { planDays, nextLifts } from './train.js';

const statsOf = (st, ws) => weekStats(st, ws, { today: ymd(), targetFor, lossKgWk: dietTargets()?.lossKgWk, workoutGoal: weeklyGoal(planDaysFor(st, ws)).workouts, isFull: dayFull, waterUntil: firstCheckin() });

/** Work out this week's tuning once last week is over. Redone when last week's log changes, until the first workout of the new week. */
export function ensureTune() {
  const st = get();
  if (!st.profile) return null;
  const ts = trackStartOf(st), ws = defaultWeek(ymd(), ts);
  if (!ws) return null;
  const from = addDays(ws, 7), style = styleOf(st.program.style), daysN = st.program.days;
  const cur = (st.tuneLog || []).find((t) => t.from === from && t.style === style && t.days === daysN);
  const started = st.active?.date >= from || st.sessions.some((s) => s.date >= from && !isCardioOnly(s));
  if (cur && (cur.off || started)) return cur;
  const prevWs = addDays(ws, -7);
  const res = tuneWeek({
    days: planDays(), style, daysN, prev: tuneFor(st.tuneLog, style, daysN, addDays(from, -1)),
    w: statsOf(st, ws), wPrev: ts && prevWs < ts ? null : statsOf(st, prevWs),
    sessions: st.sessions, stalled: stalledLifts(st.sessions, addDays(from, -1)), exOf: exById,
  });
  const next = { from, style, days: daysN, ...res };
  if (cur && JSON.stringify({ ...cur, off: undefined }) === JSON.stringify({ ...next, off: undefined })) return cur;
  update((s) => { s.tuneLog = [...(s.tuneLog || []).filter((t) => !(t.from === from && t.style === style && t.days === daysN)), next].sort((a, b) => (a.from < b.from ? -1 : 1)).slice(-60); });
  return next;
}

// Sets per muscle for a finished week, next to what the plan gives now.
export function muscleTable(ws) {
  const st = get();
  const done = setsDone(st.sessions.filter((s) => s.date >= ws && s.date <= addDays(ws, 6)), exById);
  const t = tuneFor(st.tuneLog, styleOf(st.program.style), st.program.days, addDays(ws, 7));
  const plan = setsPlanned(planDays(), st.program.days, exById, t?.adj);
  return MUSCLES.filter((m) => done[m] || plan[m]).map((m) => ({ m, done: done[m] || 0, plan: plan[m] || 0 }));
}

export const tuneEntry = (ws) => {
  const st = get(), from = addDays(ws, 7);
  return (st.tuneLog || []).filter((t) => t.from === from && t.style === styleOf(st.program.style) && t.days === st.program.days)[0] || null;
};

const ICON = { up: '⬆', down: '⬇', hold: '＝' };
/** Review card. latest = the week just ended, so its changes are the ones in force now. */
export function tuneHtml(ws, latest) {
  const t = tuneEntry(ws);
  const rows = muscleTable(ws);
  const lifts = latest ? nextLifts() : [];
  const edits = t && (t.cardio || Object.keys(t.adj).length || t.changes.some((c) => c.kind !== 'hold'));
  return `<section class="card tune"><h2>${latest ? 'Next workouts, adjusted' : 'Workout changes after this week'}</h2>
    ${t ? t.changes.map((c) => `<p class="fb ${c.kind === 'up' ? 'good' : 'tip'}"><span>${ICON[c.kind]}</span><span>${esc(c.text)}</span></p>`).join('') : '<p class="small muted">No changes were worked out for this week.</p>'}
    ${t?.off ? '<p class="small warn">Switched off: you are using the plan from before these changes.</p>' : ''}
    ${latest && edits ? `<button class="btn sm ghost" data-act="tuneoff">${t.off ? 'Use these changes' : 'Undo these changes'}</button>` : ''}
    ${lifts.length ? `<details><summary>Weights for your next workouts (${lifts.length})</summary><ul class="small">${lifts.map((l) => `<li><b>${esc(l.name)}</b>: ${esc(l.text)}</li>`).join('')}</ul></details>` : ''}
    <details><summary>Sets per muscle</summary><table class="wkt"><tr><th></th><th>done</th><th>plan${latest ? ' now' : ''}</th></tr>${rows.map((r) => `<tr><td>${esc(r.m)}</td><td>${n1(r.done)}</td><td>${n1(r.plan)}</td></tr>`).join('')}</table>
    <p class="small muted">Helping muscles count as half a set. Aim for about ${AIM_SETS} a week over time, not at once.</p></details>
    <p class="small"><a href="#/evidence">Why this plan: the studies ›</a></p>
  </section>`;
}

export const tuneActions = (rerender) => ({
  tuneoff: () => {
    const ws = defaultWeek(ymd(), trackStartOf(get())), t = tuneEntry(ws);
    if (!t) return;
    update((s) => { const x = s.tuneLog.find((y) => y.from === t.from && y.style === t.style && y.days === t.days); x.off = !x.off; });
    rerender();
  },
});
