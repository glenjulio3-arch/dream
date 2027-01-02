import { get, update } from './store.js';
import { exercises, exById } from './data.js';
import { esc, delegate, toast } from './ui.js';
import { exGroup, EX_GROUPS, LOOK_FOR, equipLabel } from './colors.js';
import { impactTag } from './cardio.js';
import { exNoteHtml, editExNote } from './train.js';

// Channels approved in step 1. Videos are only ever played through YouTube's own embed player.
export const CHANNELS = [
  { name: 'E3 Rehab', why: 'Physical therapists: knee/heel-friendly options' },
  { name: 'Squat University', why: 'Knee mechanics, squat and leg press form' },
  { name: 'Jeff Nippard', why: 'Machine and cable technique' },
  { name: 'Renaissance Periodization', why: 'Technique series per muscle' },
];

const GROUPS = [['lower', 'Legs'], ['upper', 'Upper body'], ['core', 'Core'], ['cardio', 'Cardio']];

export function parseYouTubeId(s) {
  s = (s || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:youtu\.be\/|v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/);
  return m ? m[1] : null;
}

export function renderGuides() {
  const html = `<header class="top"><a class="icon" href="#/train">‹</a><h1>Exercise guides</h1><span></span></header>
  ${GROUPS.map(([k, label]) => `<section class="card"><h2>${label}</h2>${exercises().filter((e) => e.kind === k).map((e) => `
    <a class="entry" href="#/guide/${e.id}"><img src="${e.imgs[0]}" alt="" loading="lazy"><span>${esc(e.name)} <i class="gchip g-${exGroup(e)}">${EX_GROUPS[exGroup(e)].label}</i>${e.kind === 'cardio' ? impactTag(e) : ''}<small class="muted">${esc(e.muscle)} · ${esc(equipLabel(e))}${get().videos[e.id] ? ' · ▶ video' : ''}</small></span><span>›</span></a>`).join('')}</section>`).join('')}
  <p class="small muted pad">Pictures and steps: free-exercise-db (public domain, Unlicense). Knee/foot notes: app's own guidance, not medical advice.</p>`;
  return { html };
}

export function renderGuide({ id }, rerender) {
  const e = exById(id);
  if (!e) return { html: '<p class="pad">Exercise not found.</p>' };
  const vid = get().videos[id];
  const html = `<header class="top"><button class="icon" data-act="back">‹</button><h1>${esc(e.name)}</h1><span></span></header>
  ${e.gymImg ? `<div class="card gym-pic"><img src="${e.gymImg}" alt="${esc(e.name)} at your gym"><p class="small muted">📸 The one at your gym (your photo)${e.stack ? ` · pin stack ${e.stack[0]}-${e.stack[e.stack.length - 1]} kg` : ''}</p></div>` : ''}
  ${e.kind === 'cardio' ? '' : `<div class="card">${exNoteHtml(id)}</div>`}
  <div class="card guide-imgs">${e.imgs.map((src, i) => `<img src="${src}" alt="${esc(e.name)} position ${i + 1}" class="${i ? 'b' : 'a'}">`).join('')}</div>
  <div class="card"><h2>Where to find it</h2><p><i class="gchip g-${exGroup(e)}">${EX_GROUPS[exGroup(e)].label}</i> ${e.kind === 'cardio' ? impactTag(e) : ''} ${esc(equipLabel(e))}</p><p>${esc(LOOK_FOR[e.id] || '')}</p></div>
  ${e.keys?.length ? `<div class="card"><h2>Key points</h2><ul class="tips do">${e.keys.map((k) => `<li>${esc(k)}</li>`).join('')}</ul><h2>Common mistakes</h2><ul class="tips dont">${e.mistakes.map((k) => `<li>${esc(k)}</li>`).join('')}</ul><p class="small muted">Common coaching cues written by the app; a trainer or your physio can check them for you.</p></div>` : ''}
  <div class="card"><h2>Knee &amp; foot notes</h2><p>${esc(e.note)}</p></div>
  <div class="card"><h2>Steps</h2><ol class="steps">${e.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
  <p class="small muted">${e.stepsSrc === 'app' ? `Steps written by the app for the machine at your gym. Pictures: free-exercise-db "${esc(e.fedb.replace(/_/g, ' '))}" (public domain), the same movement on different equipment.` : `Source: free-exercise-db "${esc(e.fedb.replace(/_/g, ' '))}" (public domain). Machines vary; follow the gym's placard for seat settings.`}</p></div>
  <div class="card"><h2>Video</h2>
    ${vid ? `<div class="yt"><iframe src="https://www.youtube-nocookie.com/embed/${esc(vid)}" title="YouTube video" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe></div><button class="btn sm ghost" data-act="clearvid">Remove video</button>` : '<p class="small muted">No video picked yet. Find one from a trusted channel, copy its link (Share › Copy link), and paste it below.</p>'}
    <div class="chips">${CHANNELS.map((c) => `<a class="chip" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(c.name + ' ' + e.yt)}">${esc(c.name)} ↗</a>`).join('')}</div>
    <div class="row gap"><input class="vid grow" placeholder="Paste YouTube link"><button class="btn sm" data-act="setvid">Save</button></div>
    <p class="small muted">Needs internet. Videos are played in YouTube's player, never downloaded.</p>
  </div>
  ${e.swaps.length ? `<div class="card"><h2>Alternatives</h2>${e.swaps.map((s) => `<a class="entry" href="#/guide/${s}"><span>${esc(exById(s).name)}</span><span>›</span></a>`).join('')}</div>` : ''}`;
  const mount = (root) => delegate(root, {
    back: () => history.back(),
    exnote: () => editExNote(id, rerender),
    setvid: () => {
      const v = parseYouTubeId(root.querySelector('.vid').value);
      if (!v) return toast("That doesn't look like a YouTube link.");
      update((s) => { s.videos[id] = v; });
      rerender();
    },
    clearvid: () => { update((s) => { delete s.videos[id]; }); rerender(); },
  });
  return { html, mount };
}
