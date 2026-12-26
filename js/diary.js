// Daily diary: Today card, full page (#/diary) and the entry sheet. Entries feed the weekly review.
import { get, update, uid } from './store.js';
import { addDays, parseYmd, ymd } from './calc.js';
import { esc, delegate, field, sheet, toast } from './ui.js';
import { prettyDate } from './food.js';
import { DIARY_TYPES, REST_MAX, diaryType, restEnd, backOn, restDates } from './diarycore.js';
import { weekStart, planDaysFor, weeklyGoal } from './rpgcore.js';
import { isCardioOnly } from './cardiocore.js';

const fmt = (d) => parseYmd(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const restText = (r) => (r.days === 1 ? `No exercise ${fmt(r.from)}` : `No exercise ${fmt(r.from)} - ${fmt(restEnd(r))} (${r.days} days)`);

export function diaryItem(e, { date = true } = {}) {
  const [, icon, name] = diaryType(e.type);
  return `<button class="diary-e" data-act="diaryedit" data-id="${esc(e.id)}"><span class="di">${icon}</span><span class="dt"><small class="muted">${date ? `${fmt(e.date)} · ` : ''}${name}</small>${e.text ? `<span>${esc(e.text)}</span>` : ''}${e.rest ? `<small class="dr">⏸ ${restText(e.rest)}</small>` : ''}</span></button>`;
}

// 3+ rest days make the weekly workout goal hard to reach: offer to pause the streak for that week (this one or last).
function pauseOffer(today = ymd()) {
  const st = get();
  if (st.rpg.off) return '';
  const cur = weekStart(today);
  return [cur, addDays(cur, -7)].filter((ws) => {
    const we = addDays(ws, 6);
    const done = st.sessions.filter((s) => s.date >= ws && s.date <= we && !isCardioOnly(s)).length;
    return restDates(st.diary, ws, we).length >= 3 && !st.rpg.pausedWeeks.includes(ws) && done < weeklyGoal(planDaysFor(st, ws)).workouts;
  }).map((ws) => `<p class="small">3+ rest days ${ws === cur ? 'this' : 'last'} week. <button class="btn sm" data-act="pauseweek" data-w="${ws}">Protect my streak</button></p>`).join('');
}

export function diaryCard(today = ymd()) {
  const diary = get().diary;
  const list = diary.filter((e) => e.date === today);
  const back = backOn(diary, today);
  return `<section class="card"><div class="row between"><h2>Diary</h2><a class="small" href="#/diary">All entries ›</a></div>
    ${back ? `<p class="small dr">⏸ Rest day. Back to training ${fmt(back)}.</p>` : ''}
    ${pauseOffer(today)}
    ${list.map((e) => diaryItem(e, { date: false })).join('') || '<p class="small muted">Anything that explains your week: doctor visit, bad sleep, travel, a big dinner. It shows up in your weekly review.</p>'}
    <button class="btn sm ${list.length ? 'ghost' : 'primary'}" data-act="diaryadd" data-d="${today}">＋ Add to diary</button></section>`;
}

export const diaryActions = (rerender) => ({
  diaryadd: (b) => openDiary({ date: b.dataset.d || ymd() }, rerender),
  pauseweek: (b) => { update((s) => { s.rpg.pausedWeeks = [...new Set([...s.rpg.pausedWeeks, b.dataset.w])]; }); toast('Streak protected for that week.'); rerender(); },
  diaryedit: (b) => { const e = get().diary.find((x) => x.id === b.dataset.id); if (e) openDiary(e, rerender); },
});

function openDiary(entry, rerender) {
  const isNew = !entry.id;
  let type = entry.type || 'other';
  sheet(`<h2>${isNew ? 'Add to diary' : 'Edit diary entry'}</h2>
    <div class="chips wrap dtypes">${DIARY_TYPES.map(([k, i, l]) => `<button class="chip ${k === type ? 'on' : ''}" data-act="t" data-k="${k}">${i} ${l}</button>`).join('')}</div>
    ${field('Date', `<input type="date" class="dd" value="${entry.date}" max="${ymd()}">`)}
    ${field('What happened?', `<textarea class="dx" rows="4" maxlength="1000" placeholder="e.g. slept 4 hours, skipped the gym">${esc(entry.text || '')}</textarea>`)}
    <div class="grid2">${field('No exercise for (days)', `<input type="number" inputmode="numeric" class="dn" min="0" max="${REST_MAX}" value="${entry.rest?.days ?? ''}" placeholder="0">`)}${field('Starting', `<input type="date" class="df" value="${entry.rest?.from || entry.date}">`)}</div>
    <p class="small muted dsum"></p>
    <div class="row gap"><button class="btn primary" data-act="save">Save</button>${isNew ? '' : '<button class="btn ghost" data-act="del">Delete</button>'}</div>`,
  (el, close) => {
    const q = (s) => el.querySelector(s);
    let linked = !entry.rest || entry.rest.from === entry.date; // rest start follows the entry date until changed
    const rest = () => {
      const days = Math.min(REST_MAX, Math.round(+q('.dn').value || 0));
      return days > 0 ? { from: q('.df').value || q('.dd').value || ymd(), days } : null;
    };
    const sum = () => { const r = rest(); q('.dsum').textContent = r ? `${restText(r)}. The weekly review lowers your workout and cardio goals for these days.` : 'Leave at 0 if you could train as normal.'; };
    q('.dd').onchange = () => { if (linked) q('.df').value = q('.dd').value; sum(); };
    q('.df').onchange = () => { linked = false; sum(); };
    q('.dn').oninput = sum;
    sum();
    delegate(el, {
      t: (b) => { type = b.dataset.k; el.querySelectorAll('.dtypes .chip').forEach((c) => c.classList.toggle('on', c === b)); },
      save: () => {
        const text = q('.dx').value.trim(), r = rest(), date = q('.dd').value || ymd();
        if (!text && !r) return toast('Write something first.');
        if (date > ymd()) return toast('Pick today or an earlier date.');
        update((s) => {
          const e = { id: entry.id || uid(), date, type, text, rest: r, created: entry.created || new Date().toISOString() };
          s.diary = isNew ? [...s.diary, e] : s.diary.map((x) => (x.id === e.id ? e : x));
        });
        close(); toast('Saved to diary.'); rerender();
      },
      del: () => {
        update((s) => { s.diary = s.diary.filter((x) => x.id !== entry.id); });
        close(); rerender();
        toast('Diary entry deleted.', 6000, { label: 'Undo', fn: () => { update((s) => { s.diary = [...s.diary, entry]; }); rerender(); } });
      },
    });
  });
}

export function renderDiary(_p, rerender) {
  const list = [...get().diary].sort((a, b) => (a.date === b.date ? (a.created < b.created ? 1 : -1) : a.date < b.date ? 1 : -1));
  const dates = [...new Set(list.map((e) => e.date))];
  const html = `<header class="top"><a class="icon" href="#/today" aria-label="Back">‹</a><h1>Diary</h1><span></span></header>
    <button class="btn primary" data-act="diaryadd" data-d="${ymd()}">＋ Add to diary</button>
    ${pauseOffer()}
    ${dates.map((d) => `<section class="card"><h2>${esc(prettyDate(d))}</h2>${list.filter((e) => e.date === d).map((e) => diaryItem(e, { date: false })).join('')}</section>`).join('') || '<p class="muted pad">No entries yet.</p>'}
    <p class="small muted">Tap an entry to edit it. Entries stay on this phone and are included in your backups.</p>`;
  return { html, mount: (root) => delegate(root, diaryActions(rerender)) };
}
