// Weekly review screen (#/review) and the "Export for AI review" PDF.
import { get, update } from './store.js';
import { addDays, parseYmd, ymd } from './calc.js';
import { maintNear } from './plancore.js';
import { targets, dietTargets, dayFull, firstCheckin } from './targets.js';
import { targetFor } from './rpg.js';
import { weeklyGoal, planDaysFor } from './rpgcore.js';
import { exById, foodById } from './data.js';
import { esc, n0, n1, delegate, toast } from './ui.js';
import { MEALS } from './food.js';
import { allPhotos } from './photos.js';
import { weekStats, defaultWeek, aiPrompt, mondayOf, trackStartOf, firstReviewDay } from './reviewcore.js';
import { diaryActions, diaryItem, restText } from './diary.js';
import { diaryType } from './diarycore.js';
import { FLAG_LABEL } from './flags.js';
import { stalledLifts, weightPlateau } from './gymcore.js';
import { ensureTune, muscleTable, tuneActions, tuneEntry, tuneHtml } from './tune.js';
import { nextLifts } from './train.js';
import { Pdf, A4, wrap } from './pdf.js';

const fmt = (d, o = { day: 'numeric', month: 'short' }) => parseYmd(d).toLocaleDateString('en-GB', o);
const range = (ws) => `${fmt(ws)} - ${fmt(addDays(ws, 6), { day: 'numeric', month: 'short', year: 'numeric' })}`;

async function stats(ws) {
  const st = get();
  const all = await allPhotos().catch(() => []);
  const meal = all.filter((p) => p.kind === 'meal' && p.date >= ws && p.date <= addDays(ws, 6));
  const prog = all.filter((p) => p.kind === 'progress').map((p) => p.date).sort();
  return {
    w: weekStats(st, ws, {
      today: ymd(), targetFor, lossKgWk: dietTargets()?.lossKgWk, maint: maintNear(st.maint, ws, addDays(ws, 6)).length > 0, workoutGoal: weeklyGoal(planDaysFor(st, ws)).workouts,
      mealPhotos: meal.length, lastProgressPhoto: prog[prog.length - 1] || null,
      stalled: stalledLifts(st.sessions, ymd()).map((id) => exById(id)?.name || id),
      foodById, isFull: dayFull, waterUntil: firstCheckin(),
      weightFlat: targets() && !maintNear(st.maint, addDays(ymd(), -21), ymd()).length ? weightPlateau({ weights: st.weights, foodLog: st.foodLog, today: ymd(), targetKcal: targets().kcal, isFull: dayFull }) : null,
    }),
    photos: meal,
  };
}

// Today banner: from Monday morning until you open last week's review.
export function reviewBanner() {
  const st = get();
  const ws = defaultWeek(ymd(), trackStartOf(st));
  if (!ws || (st.reviewSeen && st.reviewSeen >= ws)) return '';
  return `<a class="card banner" href="#/review"><b>📅 Weekly review ready</b><p class="small">Your report for ${range(ws)}: averages, weight trend, workouts and tips. Export your meal photos for an AI diet check.</p></a>`;
}

// Tracking start (a Monday). Weeks before it don't count.
function startHtml(ts) {
  return `<section class="card"><h2>Tracking start</h2>
    <label class="field"><span>Weeks count from (Monday)</span><input type="date" class="ts" value="${ts || ''}"></label>
    <p class="small muted">Reviews cover full Mon-Sun weeks from this date. The first one arrives the Monday after: ${ts ? esc(fmt(firstReviewDay(ts), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })) : '–'}.</p>
  </section>`;
}
function mountStart(root, rerender) {
  const i = root.querySelector('.ts');
  if (i) i.onchange = () => { if (i.value) { update((s) => { s.trackStart = mondayOf(i.value); s.reviewSeen = null; }); toast(`Tracking starts ${fmt(mondayOf(i.value))}.`); location.hash = '#/review'; rerender(); } };
}

export function renderReview(params, rerender) {
  const ts = trackStartOf(get());
  const ws = params.w && /^\d{4}-\d{2}-\d{2}$/.test(params.w) ? mondayOf(params.w) : defaultWeek(ymd(), ts);
  if (!ws) {
    const first = firstReviewDay(ts);
    return { html: `<header class="top"><a class="icon" href="#/progress" aria-label="Back">‹</a><h1>Week review</h1><span></span></header>
      <section class="card banner"><b>First review: ${esc(fmt(first, { weekday: 'long', day: 'numeric', month: 'long' }))}</b>
      <p class="small">Tracking starts ${esc(fmt(ts, { weekday: 'long', day: 'numeric', month: 'long' }))}. Each Monday morning you get a report on the previous Monday-Sunday. Snap your meals (📷 on the Food screen) from day one so the first AI review has photos.</p></section>
      ${startHtml(ts)}`, mount: (root) => mountStart(root, rerender) };
  }
  if (!params.w && get().reviewSeen !== ws && ws > (get().reviewSeen || '')) update((s) => { s.reviewSeen = ws; });
  const html = `<header class="top"><button class="icon" data-act="prev" aria-label="Previous week" ${ts && addDays(ws, -7) < ts ? 'disabled' : ''}>‹</button><h1>Week review</h1><button class="icon" data-act="next" aria-label="Next week" ${addDays(ws, 7) > ymd() ? 'disabled' : ''}>›</button></header>
  <p class="muted small center">${range(ws)}</p>
  <div class="review-body"><p class="muted pad">Loading…</p></div>`;
  const mount = async (root) => {
    delegate(root, {
      prev: () => { location.hash = `#/review?w=${addDays(ws, -7)}`; },
      next: () => { location.hash = `#/review?w=${addDays(ws, 7)}`; },
      exportpdf: (b) => exportPdf(ws, b),
      copyprompt: () => copyPrompt(),
      ...diaryActions(rerender), ...tuneActions(rerender),
    });
    ensureTune();
    const { w } = await stats(ws);
    const body = root.querySelector('.review-body');
    if (!body) return;
    body.innerHTML = reviewHtml(w) + startHtml(ts);
    mountStart(body, rerender);
    const n = body.querySelector('.ainotes');
    n.onchange = () => update((s) => { s.aiNotes = n.value.slice(0, 600); });
    const dp = body.querySelector('.diarypdf');
    if (dp) dp.onchange = () => update((s) => { s.diaryInPdf = dp.checked; });
  };
  return { html, mount };
}

function reviewHtml(w) {
  const icon = { good: '✓', tip: '💡', warn: '⚠️' };
  const sign = (x, d = 1) => (x == null ? '–' : (x > 0 ? '+' : '') + x.toFixed(d));
  const tile = (v, l) => `<div><b>${v}</b><small>${l}</small></div>`;
  return `
  ${w.complete ? '' : '<p class="card banner small">This week is still running. Numbers update as you log.</p>'}
  <section class="card"><h2>Diary</h2>
    ${w.diary.map((e) => diaryItem(e)).join('') || '<p class="small muted">No diary entries this week.</p>'}
    <button class="btn sm ghost" data-act="diaryadd" data-d="${w.we < ymd() ? w.we : ymd()}">＋ Add to diary</button>
  </section>
  <section class="card"><h2>Food</h2>
    <div class="stats">${tile(w.avgKcal == null ? '–' : n0(w.avgKcal), `avg kcal (target ${n0(w.tgKcal)})`)}${tile(w.avgP == null ? '–' : w.avgP + ' g', `avg protein (min ${w.tgProtein})`)}${tile(`${w.logged}/7`, 'days logged')}</div>
    <table class="wkt"><tr><th></th>${w.days.map((d) => `<th>${d.name}</th>`).join('')}</tr>
      <tr><td>kcal</td>${w.days.map((d) => `<td class="${d.future ? 'muted' : d.full ? (d.kcal > d.target.kcal * 1.1 || d.kcal < d.target.kcal * 0.85 ? 'warn' : 'ok') : 'muted'}">${d.entries.length ? n0(d.kcal) : '·'}</td>`).join('')}</tr>
      <tr><td>P</td>${w.days.map((d) => `<td class="${d.entries.length && d.p >= d.target.protein ? 'ok' : 'muted'}">${d.entries.length ? d.p : '·'}</td>`).join('')}</tr>
    </table>
    ${w.flagged && w.flagged.top.length ? `<h3 class="small">Flagged foods this week</h3><ul class="flaglist small">${w.flagged.top.map((x) => `<li><span class="flag ${x.level}">${FLAG_LABEL[x.level]}</span> ${esc(x.name)}: ${x.count}x, ${n0(x.kcal)} kcal<br><span class="muted">Swap: ${esc(x.swap)}</span></li>`).join('')}</ul>` : ''}
    <p class="small muted">Averages use fully logged days. kcal: green = near target, orange = well over or under. Protein: green = minimum hit.</p>
  </section>
  <section class="card"><h2>Body</h2>
    <div class="stats">${tile(w.endKg == null ? '–' : n1(w.endKg), 'trend kg')}${tile(sign(w.change), `kg this week${w.lossKgWk ? ` (plan −${w.lossKgWk})` : ''}`)}${tile(w.waistChange == null ? (w.waistNow ? n1(w.waistNow.v) : '–') : sign(w.waistChange), w.waistChange == null ? 'waist cm' : 'waist cm change')}</div>
    <p class="small muted">${w.weighIns} weigh-in${w.weighIns === 1 ? '' : 's'} this week.</p>
  </section>
  <section class="card"><h2>Training</h2>
    <div class="stats">${tile(`${w.workouts}/${w.workoutGoal}`, 'workouts')}${tile(w.cardioGoal ? `${w.cardioMin}/${w.cardioGoal}` : w.cardioMin, 'cardio min')}${tile(w.prs.length, 'new bests')}</div>
    ${w.restDays ? `<p class="small muted">Goals lowered for ${w.restDays} rest day${w.restDays === 1 ? '' : 's'} (normally ${w.planWorkouts} workouts${w.planCardio ? `, ${w.planCardio} cardio min` : ''}).</p>` : ''}
    ${w.prs.length ? `<p class="small">New bests: ${w.prs.map((id) => esc(exById(id)?.name || id)).join(', ')}</p>` : ''}
  </section>
  ${w.complete ? tuneHtml(w.ws, w.ws === defaultWeek(ymd(), trackStartOf(get()))) : ''}
  <section class="card feedback"><h2>Suggestions</h2>
    ${w.suggestions.map((n) => `<p class="fb ${n.tone}"><span>${icon[n.tone]}</span><span>${esc(n.text)}</span></p>`).join('')}
    <p class="small muted">Rules, not AI. Not medical advice.</p>
  </section>
  <section class="card"><h2>AI review: food and workouts</h2>
    <p class="small">${w.mealPhotos} meal photo${w.mealPhotos === 1 ? '' : 's'} this week. Export one PDF with your targets, your food log, your workouts and your photos, then attach it in a Claude or Gemini chat.</p>
    <div class="row gap wrap"><button class="btn primary" data-act="exportpdf">⇪ Export PDF</button><button class="btn" data-act="copyprompt">⧉ Copy prompt</button></div>
    <label class="field"><span>Notes for the AI (optional, goes on page 1)</span><textarea class="ainotes" rows="2" placeholder="e.g. beginner lifter, knee issues so cardio is elliptical, eat out most lunches">${esc(get().aiNotes || '')}</textarea></label>
    ${w.diary.length ? `<label class="row gap small"><input type="checkbox" class="diarypdf" ${get().diaryInPdf === false ? '' : 'checked'}> Include this week's diary in the PDF</label>` : ''}
    <ol class="small muted steps">
      <li>Tap Export PDF and share it to Claude or Gemini (or save it, then attach it in the app).</li>
      <li>Paste the prompt (Copy prompt) or type "Follow the instructions on page 1".</li>
    </ol>
    <p class="small muted">Photos stay on this phone until you share the PDF. Meal photos delete themselves after 3 weeks.</p>
  </section>
  <a class="card cta" href="#/photos"><span>📸 Progress photos</span><span>›</span></a>`;
}

async function copyPrompt() {
  try { await navigator.clipboard.writeText(aiPrompt()); toast('Prompt copied. Paste it with the PDF.'); }
  catch { toast('Could not copy. The prompt is also on page 1 of the PDF.'); }
}

// ---------- PDF ----------
const C = { ink: [0.1, 0.12, 0.13], muted: [0.42, 0.47, 0.48], acc: [0.1, 0.55, 0.47], band: [0.92, 0.95, 0.95], warn: [0.75, 0.42, 0.05] };

export async function buildWeekPdf(ws) {
  ensureTune();
  const st = get();
  const { w, photos } = await stats(ws);
  const tg = targets();
  const pdf = new Pdf();
  const M = 40, W = A4.w - 2 * M, BOTTOM = A4.h - 40;
  let p, y;
  const page = () => { p = pdf.addPage(); y = M; };
  const ensure = (h) => { if (y + h > BOTTOM) page(); };
  const para = (txt, { size = 10, bold = false, color = C.ink, gap = 3 } = {}) => {
    for (const line of wrap(txt, size, W)) { ensure(size + gap); pdf.text(p, M, y, line, { size, bold, color }); y += size + gap; }
  };
  const h2 = (txt) => { ensure(30); y += 6; pdf.rect(p, M, y, W, 18, C.band); pdf.text(p, M + 6, y + 4, txt, { size: 11, bold: true }); y += 24; };

  // page 1: context + prompt
  page();
  pdf.text(p, M, y, 'Weekly food and training report for AI review', { size: 18, bold: true }); y += 24;
  pdf.text(p, M, y, range(ws), { size: 11, color: C.muted }); y += 22;
  const pr = st.profile || {};
  h2('About me');
  para(`${pr.sex === 'f' ? 'Female' : 'Male'}, ${pr.age ?? '?'} years, ${pr.heightCm ?? '?'} cm. Weight trend ${w.endKg ?? '?'} kg (change this week: ${w.change == null ? 'n/a' : (w.change > 0 ? '+' : '') + w.change + ' kg'}). Goal ${pr.goalKg ?? '?'} kg. Planned loss about ${tg?.lossKgWk ?? '?'} kg/week.`);
  if (st.aiNotes?.trim()) para(st.aiNotes.trim());
  h2('Daily targets');
  para(`${tg?.kcal ?? '?'} kcal, protein at least ${tg?.protein ?? '?'} g (up to ${tg?.proteinMax ?? '?'} g), carbs about ${tg?.carbs ?? '?'} g, fat about ${tg?.fat ?? '?'} g. Maintenance estimate ${tg?.tdee ?? '?'} kcal.`);
  h2('This week (from my log)');
  para(`${w.logged} of 7 days fully logged. Average ${w.avgKcal ?? '?'} kcal, protein ${w.avgP ?? '?'} g, carbs ${w.avgC ?? '?'} g, fat ${w.avgF ?? '?'} g. Workouts ${w.workouts}/${w.workoutGoal}, cardio ${w.cardioMin}${w.cardioGoal ? `/${w.cardioGoal}` : ''} min. ${w.mealPhotos} meal photos.`);
  if (w.diary.length && st.diaryInPdf !== false) {
    h2('Diary');
    for (const e of w.diary) para(`${fmt(e.date, { weekday: 'short', day: 'numeric', month: 'short' })} (${diaryType(e.type)[2]}): ${[e.text.replace(/\s+/g, ' '), e.rest ? restText(e.rest) : ''].filter(Boolean).join(' | ')}`);
  }
  h2('Instructions for the AI');
  para(aiPrompt(), { size: 9.5 });

  // training: every set, sets per muscle, and what the app changed for next week
  const wk = st.sessions.filter((s) => s.date >= ws && s.date <= w.we);
  const latest = ws === defaultWeek(ymd(), trackStartOf(st));
  page();
  h2('Training this week');
  if (!wk.length) para('No workouts logged.');
  for (const s of wk) {
    para(`${fmt(s.date, { weekday: 'short', day: 'numeric', month: 'short' })}: ${s.name}${s.deload ? ' (lighter week)' : ''}`, { bold: true });
    for (const it of s.items) {
      const ex = exById(it.ex), done = (it.sets || []).filter((x) => x.done);
      para(`- ${ex?.name || it.ex}: ${it.cardio ? (it.done ? `${it.min} min${it.hr ? `, avg ${it.hr} bpm` : ''}` : 'not done') : `${done.map((x) => (ex?.timed ? `${x.reps} s` : `${n1(+x.w)} kg x ${x.reps}`)).join(', ') || 'no sets done'}${it.goal && done.length < it.goal ? ` (planned ${it.goal} sets)` : ''}`}`, { size: 9.5 });
    }
  }
  if (w.stalled.length && latest) para(`Stalled lifts (no new best in 3 sessions): ${w.stalled.join(', ')}.`);
  h2('Sets per muscle: done this week / weekly plan');
  para(muscleTable(ws).map((r) => `${r.m} ${n1(r.done)} / ${n1(r.plan)}`).join(', ') + '. Helping muscles count as half a set.');
  const tune = tuneEntry(ws);
  if (tune) {
    h2(`Changes the app made for next week${tune.off ? ' (switched off by me)' : ''}`);
    for (const c of tune.changes) para(`- ${c.text}`);
  }
  const lifts = latest ? nextLifts() : [];
  if (lifts.length) { h2('Next weights the app suggests'); for (const l of lifts) para(`- ${l.name}: ${l.text}`, { size: 9.5 }); }

  // one page per day
  const byId = new Map();
  for (const d of w.days) {
    if (d.future) continue;
    const dayPhotos = photos.filter((ph) => ph.date === d.date);
    if (!d.entries.length && !dayPhotos.length) continue;
    page();
    pdf.text(p, M, y, fmt(d.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), { size: 15, bold: true }); y += 20;
    para(`Logged: ${n0(d.kcal)} kcal (target ${n0(d.target.kcal)}), protein ${d.p} g (min ${d.target.protein}), carbs ${d.c} g, fat ${d.f} g.`, { color: C.muted });
    y += 4;
    for (const [k, label] of MEALS) {
      const list = d.entries.filter((e) => e.meal === k);
      const ph = dayPhotos.filter((x) => x.meal === k);
      if (!list.length && !ph.length) continue;
      ensure(40);
      pdf.text(p, M, y, label, { size: 11.5, bold: true, color: C.acc }); y += 16;
      if (!list.length) para('(nothing logged for this meal; see photo)', { size: 9.5, color: C.warn });
      for (const e of list) {
        const src = foodById(e.foodId)?.src?.type === 'est' ? ' [estimated values]' : '';
        para(`- ${e.name}: ${n1(e.qty)} ${e.unit}${e.unit === 'g' ? '' : ` (~${n0(e.grams)} g)`} = ${n0(e.kcal)} kcal, P ${n1(e.p)} C ${n1(e.c)} F ${n1(e.f)}${src}`, { size: 9.5 });
      }
      // photos: two per row
      const colW = (W - 12) / 2, boxH = 230;
      for (let i = 0; i < ph.length; i += 2) {
        ensure(boxH + 22);
        y += 4;
        for (let j = 0; j < 2 && i + j < ph.length; j++) {
          const im = ph[i + j];
          if (!byId.has(im.id)) byId.set(im.id, pdf.addImage({ bytes: new Uint8Array(await im.blob.arrayBuffer()), w: im.w, h: im.h }));
          const k2 = Math.min(colW / im.w, boxH / im.h), iw = im.w * k2, ih = im.h * k2;
          const x = M + j * (colW + 12);
          pdf.image(p, byId.get(im.id), x, y, iw, ih);
          const t = new Date(im.created).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
          pdf.text(p, x, y + ih + 3, `${label} photo, ${t}`, { size: 8, color: C.muted });
        }
        y += boxH + 16;
      }
      y += 6;
    }
  }
  return { bytes: pdf.build(), pages: pdf.pages.length, photos: photos.length };
}

async function exportPdf(ws, btn) {
  const old = btn.textContent;
  btn.disabled = true; btn.textContent = 'Building PDF…';
  try {
    const { bytes, pages } = await buildWeekPdf(ws);
    const name = `diet-week-${ws}.pdf`;
    const file = new File([bytes], name, { type: 'application/pdf' });
    const mb = (bytes.length / 1048576).toFixed(1);
    try { await navigator.clipboard.writeText(aiPrompt()); } catch {}
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Weekly food diary' }); toast(`PDF shared (${pages} pages, ${mb} MB). Prompt copied too.`); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast(`PDF saved to Downloads (${pages} pages, ${mb} MB). Prompt copied too.`, 5000);
  } catch (e) {
    console.error(e); toast('Could not build the PDF: ' + e.message, 5000);
  } finally { btn.disabled = false; btn.textContent = old; }
}

