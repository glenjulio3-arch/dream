import { get, update, onChange, onExternalChange, syncFromDisk, brokenData, StorageFullError } from './store.js';
import { loadData } from './data.js';
import { ymd, formulaTdee } from './calc.js';
import { esc, toast, delegate, closeSheets } from './ui.js';
import { renderFood, totalsCard, openAdd, guessMeal, feedbackCard } from './food.js';
import { renderTrain, renderSession, nextDayName, deloadDue, quickStart } from './train.js';
import { renderGuides, renderGuide } from './guides.js';
import { renderEvidence } from './evidence.js';
import { renderProgress, targetsCard, targetsActions, weightWarnings } from './progress.js';
import { renderMore, renderOnboarding } from './more.js';
import { backupDue, shareBackup } from './backup.js';
import { loadAutoBackup, takeSnapshot, autoWrite, autoStuck, writeNow } from './autobackup.js';
import { renderFits } from './fits.js';
import { renderBuild } from './build.js';
import { renderWeek } from './week.js';
import { recalcStatus, currentKg } from './targets.js';
import { rpgCard, renderRank, renderTheme, recordTargets, checkLevelUp } from './rpg.js';
import { loadImages, applyStyle } from './theme.js';
import { goalCard } from './goal.js';
import { cardioCard } from './cardio.js';
import { renderReview, reviewBanner } from './review.js';
import { renderDiary, diaryCard, diaryActions } from './diary.js';
import { startUpdates, updateBanner, updateActions } from './appupdate.js';
import { renderPhotos } from './pphotos.js';
import { pruneMealPhotos } from './photos.js';
import { renderReminders, writeStatus } from './reminders.js';
import { renderRecovery } from './recovery.js';
import { renderMyFoods } from './myfoods.js';
import { renderUsual } from './usual.js';
import { keepAwake } from './resttimer.js';

const root = document.getElementById('app');
const nav = document.getElementById('nav');
let ready = false; // data loaded

function renderToday(_p, rerender) {
  const st = get();
  const today = ymd();
  const loggedWeightToday = st.weights.some((w) => w.date === today);
  const rc = recalcStatus();
  const banners = [];
  if (updateBanner()) banners.push(updateBanner());
  if (autoStuck()) banners.push('<div class="card banner"><b>Automatic backup needs a tap</b><p class="small">Your backup file hasn\'t been updated for a few days, because Chrome wants your OK again.</p><button class="btn sm primary" data-act="autonow">Save now</button></div>');
  else if (backupDue()) banners.push(`<div class="card banner"><b>Weekly backup</b><p class="small">${st.lastBackup ? 'It has been a week since your last backup.' : 'You have no backup yet.'} One tap sends everything, photos included, to Google Drive or anywhere you like.</p><button class="btn sm primary" data-act="backup">Back up now</button></div>`);
  if (rc?.due) banners.push(`<a class="card banner" href="#/progress"><b>2-week target check-in</b><p class="small">${rc.ok ? 'Your weight trend suggests a new maintenance estimate. Tap to review.' : 'Not enough data yet: ' + esc(rc.reason)}</p></a>`);
  if (deloadDue()) banners.push('<a class="card banner" href="#/train"><b>Lighter week? Optional</b><p class="small">Take it if you feel worn down, or skip it on the Train screen.</p></a>');
  if (reviewBanner()) banners.push(reviewBanner());
  if (st.profile.activity >= 1.55 && !st.actAsked && st.tdee?.source !== 'trend') banners.push(`<div class="card banner"><b>Activity level check</b><p class="small">Your calories assume you're active outside the gym (${st.profile.activity}). If you sit most of the day and only move at the gym, 1.375 fits better: about ${Math.round(formulaTdee(st.profile, currentKg() ?? st.profile.startKg) * (1 - 1.375 / st.profile.activity))} kcal/day lower maintenance.</p><div class="row gap"><button class="btn sm primary" data-act="act1375">Switch to 1.375</button><button class="btn sm ghost" data-act="actkeep">Keep ${st.profile.activity}</button></div></div>`);
  weightWarnings().forEach((w) => banners.push(`<p class="card banner warn small">${esc(w)}</p>`));
  const html = `<header class="top"><h1>Today</h1><span class="muted small">${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</span></header>
  ${banners.join('')}
  <div class="quick">
    <button class="btn primary" data-act="log">＋ Log food</button>
    ${st.active ? '<a class="btn" href="#/session">▶ Continue workout</a>' : `<a class="btn" href="#/train">🏋 ${esc(nextDayName())}</a>`}
    <a class="btn ${loggedWeightToday ? 'ghost' : ''}" href="#/progress">⚖ ${loggedWeightToday ? 'Weighed ✓' : 'Log weight'}</a>
  </div>
  ${rpgCard()}
  ${totalsCard(today)}
  ${feedbackCard(today, { compact: true })}
  ${diaryCard(today)}
  ${goalCard()}
  ${cardioCard()}
  ${targetsCard()}`;
  const mount = (r) => delegate(r, {
    log: () => openAdd(today, guessMeal(), rerender),
    act1375: () => { update((s) => { s.profile.activity = 1.375; s.actAsked = true; }); toast('Activity set to 1.375. Targets updated.'); rerender(); },
    actkeep: () => { update((s) => { s.actAsked = true; }); rerender(); },
    backup: async () => { await shareBackup(); rerender(); },
    autonow: async () => { await writeNow(); rerender(); },
    ...diaryActions(rerender),
    ...updateActions,
    ...targetsActions(rerender),
  });
  return { html, mount };
}

const ROUTES = {
  today: renderToday,
  food: renderFood,
  train: renderTrain,
  session: renderSession,
  guides: renderGuides,
  evidence: renderEvidence,
  guide: renderGuide,
  progress: renderProgress,
  more: renderMore,
  rank: renderRank,
  theme: renderTheme,
  review: renderReview,
  photos: renderPhotos,
  diary: renderDiary,
  reminders: renderReminders,
  myfoods: renderMyFoods,
  usual: renderUsual,
  fits: renderFits,
  build: renderBuild,
  week: renderWeek,
};

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  const [name, id] = path.split('/');
  const params = Object.fromEntries(new URLSearchParams(qs || ''));
  if (id) params.id = decodeURIComponent(id);
  return { name: name || 'today', params };
}

function render() {
  shownDay = ymd();
  try { draw(); } catch (e) {
    if (e instanceof StorageFullError) { toast(e.message, 6000); return; }
    console.error(e);
    const view = renderRecovery(e);
    root.innerHTML = view.html;
    view.mount(root);
  }
}

function draw() {
  document.documentElement.dataset.skin = get().skin || 'subtle';
  applyStyle();
  const { name, params } = parseHash();
  let view;
  if (get().profile) trySave(recordTargets);
  if (brokenData()) { view = renderRecovery(); nav.hidden = true; }
  else if (!get().profile) { view = renderOnboarding(); nav.hidden = true; }
  else { view = (ROUTES[name] || renderToday)(params, render); nav.hidden = false; }
  const y = window.scrollY;
  root.innerHTML = view.html;
  view.mount?.(root);
  keepAwake(name === 'session' && !params.edit);
  const tab = { session: 'train', guides: 'train', guide: 'train', rank: 'today', theme: 'today', diary: 'today', review: 'progress', photos: 'progress', reminders: 'more', myfoods: 'food', usual: 'food', fits: 'food', build: 'food', week: 'food' }[name] || name;
  nav.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  if (render.last === location.hash) window.scrollTo(0, y); else window.scrollTo(0, 0);
  render.last = location.hash;
  if (get().profile) trySave(checkLevelUp);
}

// Background saves must not stop the screen from drawing when storage is full.
function trySave(fn) {
  try { fn(); } catch (e) { if (!(e instanceof StorageFullError)) throw e; toast(e.message, 6000); }
}

window.addEventListener('hashchange', () => { closeSheets(); render(); });

// The app can stay open in the background overnight: redraw when the day changes, so food never lands on yesterday.
let shownDay = ymd();
let hiddenAt = 0;
const typing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
const sheetOpen = () => !!document.querySelector('.sheet-wrap');
const refresh = (resumed) => {
  if (!ready) return;
  const newDay = ymd() !== shownDay;
  const synced = syncFromDisk();
  if (newDay) writeStatus();
  if (newDay && resumed) { closeSheets(); render(); return; } // an open sheet still points at the old day
  // Meal suggestions and food notes depend on the hour, so redraw after a long pause too.
  const stale = resumed && Date.now() - hiddenAt > 3600000 && ['today', 'food'].includes(parseHash().name);
  if ((newDay || synced || stale) && !sheetOpen() && !typing()) render();
};
document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); if (ready) takeSnapshot().then(autoWrite); } else refresh(true); });
window.addEventListener('pageshow', (e) => { if (e.persisted) refresh(true); });
setInterval(() => { if (!document.hidden) refresh(false); }, 60000);
onExternalChange(() => { if (ready && !sheetOpen() && !typing()) render(); });
window.addEventListener('error', (e) => { if (e.error instanceof StorageFullError) toast(e.error.message, 6000); });
window.addEventListener('unhandledrejection', (e) => { if (e.reason instanceof StorageFullError) toast(e.reason.message, 6000); });

(async () => {
  try {
    await Promise.all([loadData(), loadImages(), loadAutoBackup()]);
  } catch (e) {
    root.innerHTML = '<p class="pad">Could not load app data. Check your connection and reload.</p>';
    return;
  }
  // Home-screen shortcuts (manifest "shortcuts") open ./?s=log|workout|weight.
  const sc = new URLSearchParams(location.search).get('s');
  if (sc) {
    const to = { log: '#/food?add=1', weight: '#/progress?focus=1' }[sc] || '#/today';
    history.replaceState(null, '', location.pathname + to);
  }
  ready = true;
  render();
  pruneMealPhotos().then(() => takeSnapshot()).then(autoWrite);
  writeStatus(); onChange(() => writeStatus());
  if (sc === 'workout' && get().profile) quickStart();
  // Redraw Today to show the update banner, unless a sheet is open.
  startUpdates(() => { if (parseHash().name === 'today' && !sheetOpen()) render(); }).catch((e) => console.warn('service worker', e));
})();
