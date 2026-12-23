import { get, update, onChange, StorageFullError } from './store.js';
import { loadData } from './data.js';
import { ymd, formulaTdee } from './calc.js';
import { esc, toast, delegate } from './ui.js';
import { renderFood, totalsCard, openAdd, guessMeal, feedbackCard } from './food.js';
import { renderTrain, renderSession, nextDayName, deloadDue, quickStart } from './train.js';
import { renderGuides, renderGuide } from './guides.js';
import { renderProgress, targetsCard, targetsActions, weightWarnings } from './progress.js';
import { renderMore, renderOnboarding } from './more.js';
import { backupDue, shareBackup } from './backup.js';
import { recalcStatus, currentKg } from './targets.js';
import { rpgCard, renderRank, renderTheme, recordTargets, checkLevelUp } from './rpg.js';
import { loadImages, applyStyle } from './theme.js';
import { goalCard } from './goal.js';
import { cardioCard } from './cardio.js';
import { renderReview, reviewBanner } from './review.js';
import { renderDiary, diaryCard, diaryActions } from './diary.js';
import { renderPhotos } from './pphotos.js';
import { pruneMealPhotos } from './photos.js';
import { renderReminders, writeStatus } from './reminders.js';

const root = document.getElementById('app');
const nav = document.getElementById('nav');

function renderToday(_p, rerender) {
  const st = get();
  const today = ymd();
  const loggedWeightToday = st.weights.some((w) => w.date === today);
  const rc = recalcStatus();
  const banners = [];
  if (backupDue()) banners.push(`<div class="card banner"><b>Weekly backup</b><p class="small">${st.lastBackup ? 'It has been a week since your last backup.' : 'You have no backup yet.'} One tap sends a copy to Google Drive or anywhere you like.</p><button class="btn sm primary" data-act="backup">Back up now</button></div>`);
  if (rc?.due) banners.push(`<a class="card banner" href="#/progress"><b>2-week target check-in</b><p class="small">${rc.ok ? 'Your weight trend suggests a new maintenance estimate. Tap to review.' : 'Not enough data yet: ' + esc(rc.reason)}</p></a>`);
  if (deloadDue()) banners.push('<a class="card banner" href="#/train"><b>Deload week due</b><p class="small">Tap to start a lighter week.</p></a>');
  if (reviewBanner()) banners.push(reviewBanner());
  if (st.profile.activity >= 1.55 && !st.actAsked && st.tdee?.source !== 'trend') banners.push(`<div class="card banner"><b>Activity level check</b><p class="small">Your calories assume you're active outside the gym (${st.profile.activity}). If you sit most of the day and only move at the gym, 1.375 fits better: about ${Math.round(formulaTdee(st.profile, currentKg() ?? st.profile.startKg) * (1 - 1.375 / st.profile.activity))} kcal/day lower maintenance.</p><div class="row gap"><button class="btn sm primary" data-act="act1375">Switch to 1.375</button><button class="btn sm ghost" data-act="actkeep">Keep ${st.profile.activity}</button></div></div>`);
  weightWarnings().forEach((w) => banners.push(`<p class="card banner warn small">${esc(w)}</p>`));
  const html = `<header class="top"><h1>Today</h1><span class="muted small">${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</span></header>
  ${banners.join('')}
  ${rpgCard()}
  ${totalsCard(today)}
  ${feedbackCard(today, { compact: true })}
  <div class="quick">
    <button class="btn primary" data-act="log">＋ Log food</button>
    ${st.active ? '<a class="btn" href="#/session">▶ Continue workout</a>' : `<a class="btn" href="#/train">🏋 ${esc(nextDayName())}</a>`}
    <a class="btn ${loggedWeightToday ? 'ghost' : ''}" href="#/progress">⚖ ${loggedWeightToday ? 'Weighed ✓' : 'Log weight'}</a>
  </div>
  ${diaryCard(today)}
  ${goalCard()}
  ${cardioCard()}
  ${targetsCard()}`;
  const mount = (r) => delegate(r, {
    log: () => openAdd(today, guessMeal(), rerender),
    act1375: () => { update((s) => { s.profile.activity = 1.375; s.actAsked = true; }); toast('Activity set to 1.375. Targets updated.'); rerender(); },
    actkeep: () => { update((s) => { s.actAsked = true; }); rerender(); },
    backup: async () => { await shareBackup(); rerender(); },
    ...diaryActions(rerender),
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
  guide: renderGuide,
  progress: renderProgress,
  more: renderMore,
  rank: renderRank,
  theme: renderTheme,
  review: renderReview,
  photos: renderPhotos,
  diary: renderDiary,
  reminders: renderReminders,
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
  document.documentElement.dataset.skin = get().skin || 'subtle';
  applyStyle();
  const { name, params } = parseHash();
  let view;
  if (get().profile) recordTargets();
  if (!get().profile) { view = renderOnboarding(); nav.hidden = true; }
  else { view = (ROUTES[name] || renderToday)(params, render); nav.hidden = false; }
  const y = window.scrollY;
  root.innerHTML = view.html;
  view.mount?.(root);
  const tab = { session: 'train', guides: 'train', guide: 'train', rank: 'today', theme: 'today', diary: 'today', review: 'progress', photos: 'progress', reminders: 'more' }[name] || name;
  nav.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  if (render.last === location.hash) window.scrollTo(0, y); else window.scrollTo(0, 0);
  render.last = location.hash;
  if (get().profile) checkLevelUp();
}

window.addEventListener('hashchange', render);
window.addEventListener('error', (e) => { if (e.error instanceof StorageFullError) toast(e.error.message, 6000); });
window.addEventListener('unhandledrejection', (e) => { if (e.reason instanceof StorageFullError) toast(e.reason.message, 6000); });

(async () => {
  try {
    await Promise.all([loadData(), loadImages()]);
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
  render();
  pruneMealPhotos();
  writeStatus(); onChange(() => writeStatus());
  if (sc === 'workout' && get().profile) quickStart();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) toast('App updated. Close and reopen to use the new version.', 5000);
        });
      });
    });
  }
})();
