// Game layer screens: Today card, rank page, theme pack editor, promotion pop-up.
import { get, update } from './store.js';
import { ymd, addDays } from './calc.js';
import { dayTargets } from './targets.js';
import { computeRpg, XP, weekStart, PR_CAP, SHIELD_EVERY, SHIELD_MAX, CAMPAIGN, WORKOUT_XP_PER_WEEK } from './rpgcore.js';
import { theme, label, badgeName, itemName, namesToText, parseNames, quoteFor, image, setImage, fileToDataUrl, exportPack, validatePack, importPack, resetTheme, saveThemeText, parseRanks, ranksToText, IMAGE_SLOTS, DEFAULT_THEME, STYLE_KEYS } from './theme.js';
import { esc, n0, sheet, toast, delegate, field, SIGIL, buzz, decrypt } from './ui.js';
import { prettyDate } from './food.js';
import { ITEMS } from './gear.js';
import { opsToday, opsCard, loadoutCard, statsCard, sectorsCard, openEquip, swapOp, howItWorks, itemLine, gearNews } from './gearui.js';

export const rpgOn = () => !get().rpg?.off;

// Targets as they were on a given day; today's are kept up to date by recordTargets().
export function targetFor(d) {
  const log = get().targetLog || {};
  if (log[d]) return log[d];
  const t = dayTargets(d);
  return t ? { kcal: t.kcal, protein: t.protein } : null;
}

export function recordTargets() {
  const t = dayTargets();
  if (!t) return;
  const d = ymd();
  const cur = get().targetLog?.[d];
  if (!cur || cur.kcal !== t.kcal || cur.protein !== t.protein) update((s) => { s.targetLog[d] = { kcal: t.kcal, protein: t.protein }; });
}

export function rpgState() {
  return computeRpg(get(), { today: ymd(), targetFor, ranks: theme().ranks });
}

const pct = (a, b) => Math.max(0, Math.min(100, (a / b) * 100));
const emblem = (cls = '') => {
  const av = image('avatar');
  return av ? `<img class="avatar ${cls}" src="${av}" alt="">` : `<span class="avatar emblem ${cls}" aria-hidden="true">${SIGIL}</span>`;
};
const bannerStyle = () => {
  const b = image('banner');
  if (!b) return '';
  const tex = image('texture') ? ',var(--scales)' : '';
  return ` style="background-image:linear-gradient(rgba(6,20,18,.78),rgba(6,20,18,.9))${tex},url('${b}');background-size:cover${tex ? ',var(--scales-size)' : ''},cover"`;
};

function missions(r) {
  const st = get();
  const d = ymd();
  const day = r.days[d]?.items || [];
  const has = (k) => day.some((x) => x[0] === k);
  const entries = st.foodLog[d] || [];
  const p = Math.round(entries.reduce((a, e) => a + (e.p || 0), 0));
  const tg = targetFor(d);
  const w = r.thisWeek;
  return [
    [has('log'), label('log'), 'log 2+ meals', XP.log],
    [has('protein'), label('protein'), `${p}/${tg?.protein ?? '–'} g`, XP.protein],
    [has('onTarget'), label('onTarget'), 'calories within ±10%', XP.onTarget],
    [has('weigh'), label('weigh'), 'weigh in', XP.weigh],
    [has('workout'), label('workout'), `week ${w.workouts}/${r.goal.workouts}`, XP.workout],
    [has('sweep'), label('sweep'), 'first four done', XP.sweep],
  ];
}

export function rpgCard() {
  if (!rpgOn() || !get().profile) return '';
  const r = rpgState();
  return `<section class="card rpg"${bannerStyle()}>
    <a class="rpg-h" href="#/rank">${emblem()}<div class="grow"><b>${esc(r.rank.name)}</b><small>${esc(label('level'))} ${r.level} · ${n0(r.total)} ${esc(label('xp'))}</small></div>${r.streak ? `<span class="streak" title="${esc(label('streak'))}">🔥 ${r.streak}</span>` : ''}<span class="muted">›</span></a>
    <div class="xpbar"><b style="width:${pct(r.into, r.need)}%"></b></div>
    <p class="small muted xpnote">${n0(r.need - r.into)} ${esc(label('xp'))} to ${esc(label('level'))} ${r.level + 1}${r.rank.next ? ` · ${esc(r.rank.next[1])} at ${r.rank.next[0]}` : ''}</p>
    ${campaignBar(r)}
    <h3>${esc(label('missions'))}</h3>
    <ul class="missions">${missions(r).map(([ok, name, hint, xp]) => `<li class="${ok ? 'ok' : ''}"><span>${ok ? '✓' : '○'}</span><span class="grow">${esc(name)} <small class="muted">${esc(hint)}</small></span><small>+${xp}</small></li>`).join('')}</ul>
    ${opsToday(r)}
    ${cacheLine(r)}
    <p class="quote small">“${esc(quoteFor(ymd()))}”</p>
  </section>`;
}

function cacheLine(r) {
  const it = (r.days[ymd()]?.items || []).find((x) => x[0] === 'cache');
  if (it) return `<p class="small cache">${it[2] === 'rare' ? '✨ Rare' : '🎁'} ${esc(label('cache'))} found today: +${it[1]}</p>`;
  return `<p class="small muted">🎁 Log 2 meals or train to sweep for a ${esc(label('cache'))}.</p>`;
}

function campaignBar(r) {
  const n = r.rec.activeDays;
  if (n >= 66) return `<p class="small campaign">🎖 ${esc(label('campaign'))} complete: ${n} active days</p>`;
  const next = CAMPAIGN.find(([d]) => d > n);
  return `<div class="campaign"><div class="row between small"><span>${esc(label('campaign'))} ${n}/66</span><span class="muted">day ${next[0]}: +${next[1]}</span></div>
    <div class="cbar">${CAMPAIGN.map(([d]) => `<i style="left:${(d / 66) * 100}%"></i>`).join('')}<b style="width:${pct(n, 66)}%"></b></div></div>`;
}

const STATUS = { held: ['✓', 'Held'], shielded: ['🛡', 'Shield used'], missed: ['✕', 'Missed (no XP lost)'], paused: ['⏸', 'Stood down'], warmup: ['·', 'First week'], open: ['…', 'In progress'] };

function itemText([k, xp, extra]) {
  if (k === 'workout' || k === 'workout2') return `${label(k)}: ${esc(extra || '')}`;
  if (k === 'pr') return `${label('pr')} ×${extra}`;
  if (k === 'week') return `${label('week')} (streak ${extra})`;
  if (k === 'cache') return `${extra === 'rare' ? '✨ Rare ' : '🎁 '}${label('cache')}`;
  if (k === 'campaign') return `🎖 ${label('campaign')}: day ${extra}`;
  const g = itemLine(k, extra);
  if (g) return esc(g);
  return esc(label(k));
}

export function renderRank(_p, rerender) {
  if (!get().profile) return { html: '' };
  const st = get();
  const r = rpgState();
  const rankImg = image(`rank_${r.rank.minLevel}`);
  const cw = weekStart(ymd());
  const paused = (st.rpg.pausedWeeks || []).includes(cw);
  const recent = Object.keys(r.days).sort().reverse().filter((d) => d > addDays(ymd(), -14));
  const html = `<header class="top"><a class="icon" href="#/today">‹</a><h1>${esc(theme().title || 'Operative')}</h1><a class="btn sm ghost" href="#/theme">Theme</a></header>
  <section class="card rpg"${bannerStyle()}>
    <div class="rank-hero">${rankImg ? `<img class="rankimg" src="${rankImg}" alt="">` : emblem('big')}
      <div><b class="big">${esc(r.rank.name)}</b><div class="muted">${esc(label('level'))} ${r.level} · ${n0(r.total)} ${esc(label('xp'))}</div></div></div>
    <div class="xpbar"><b style="width:${pct(r.into, r.need)}%"></b></div>
    <p class="small muted">${n0(r.into)}/${n0(r.need)} to ${esc(label('level'))} ${r.level + 1}${r.rank.next ? `. Next rank: <b>${esc(r.rank.next[1])}</b> at ${esc(label('level'))} ${r.rank.next[0]}` : '. Highest rank reached.'}</p>
  </section>

  ${loadoutCard(r, emblem('big'))}
  ${statsCard(r)}
  ${opsCard(r)}
  ${sectorsCard(r)}
  <section class="card">${campaignBar(r)}</section>
  <section class="card"><h2>${esc(label('thisWeek'))}</h2>
    <div class="stats"><div><b>${r.thisWeek.workouts}/${r.goal.workouts}</b><small>workouts</small></div><div><b>${r.thisWeek.logDays}/${r.goal.logDays}</b><small>days logged</small></div><div><b>${r.streak}</b><small>${esc(label('streak'))}</small></div></div>
    <p class="small muted">A week (Mon-Sun) is held with ${r.goal.workouts}+ workouts and 4+ days with 2+ meals logged. Missing a week uses a shield (you have ${r.shields}/${SHIELD_MAX}; earn one every ${SHIELD_EVERY} held weeks). With no shield the streak restarts, but you never lose XP or levels. Best streak: ${r.bestStreak}.</p>
    <div class="weeks">${r.weeks.slice(-8).map((w) => `<span class="wk ${w.status}" title="${prettyDate(w.start)}: ${STATUS[w.status][1]}">${STATUS[w.status][0]}<small>${w.start.slice(5)}</small></span>`).join('')}</div>
    <button class="btn sm ${paused ? 'primary' : 'ghost'}" data-act="pause">${paused ? '⏸ Standing down this week (tap to undo)' : '⏸ Stand down this week'}</button>
    <p class="small muted">For sickness, travel or a pain flare: a missed goal won't break the streak. If you hit the goal anyway, the week still counts.</p>
  </section>

  <section class="card"><h2>${esc(label('badges'))}</h2>
    <div class="badges">${r.badges.map((b) => `<div class="badge ${b.got ? 'got' : ''}"><span>${b.icon}</span><b>${esc(badgeName(b))}</b><small>${esc(b.desc)}</small></div>`).join('')}</div>
  </section>

  <section class="card"><h2>${esc(label('record'))}</h2>
    <div class="stats"><div><b>${r.rec.workouts}</b><small>workouts</small></div><div><b>${r.rec.prs}</b><small>new bests</small></div><div><b>${n0(r.rec.cardioMin)}</b><small>cardio min</small></div></div>
    <div class="stats"><div><b>${r.rec.logDays}</b><small>days logged</small></div><div><b>${r.rec.proteinDays}</b><small>protein days</small></div><div><b>${r.lostKg}</b><small>kg down (trend)</small></div></div>
  </section>

  <section class="card"><h2>Recent ${esc(label('xp'))}</h2>
    ${recent.length ? recent.map((d) => `<div class="hist-item"><div class="row between"><b>${prettyDate(d)}</b><span class="ok">+${r.days[d].xp}</span></div><small class="muted">${r.days[d].items.map((it) => `${itemText(it)} +${it[1]}`).join(' · ')}</small></div>`).join('') : '<p class="small muted">Nothing yet. Log a meal or finish a workout.</p>'}
  </section>

  <section class="card"><h2>How ${esc(label('xp'))} works</h2>
    <ul class="small sources">
      <li>${esc(label('log'))} (2+ meals logged): +${XP.log}</li>
      <li>${esc(label('protein'))} (protein minimum reached): +${XP.protein}</li>
      <li>${esc(label('onTarget'))} (calories within ±10% of target): +${XP.onTarget}. Eating far under target earns nothing: under-eating is never rewarded.</li>
      <li>${esc(label('weigh'))} (weigh-in): +${XP.weigh}</li>
      <li>${esc(label('workout'))}: +${XP.workout} (a second one the same day +${XP.workout2}); 20+ min cardio +${XP.cardio}; each new best lift +${XP.pr} (up to ${PR_CAP} per workout)</li>
      <li>${esc(label('sweep'))} (supply log, protein, on target and weigh-in on the same day): +${XP.sweep}</li>
      <li>${esc(label('cache'))}: on every active day there's a chance of a bonus of +15, +25, +50 or a rare +100. It's fixed by the date, so it can't be re-rolled.</li>
      <li>${esc(label('campaign'))}: 66 active days (2+ meals logged or a workout), with rewards at day ${CAMPAIGN.map(([d, x]) => `${d} (+${x})`).join(', ')}.</li>
      ${howItWorks()}
      <li>Only the first ${WORKOUT_XP_PER_WEEK} workouts each week earn workout XP. Rest days are part of the plan.</li>
      <li>${esc(label('week'))}: +${XP.weekBase} + ${XP.weekPerStreak} per streak week (up to 5)</li>
      <li>XP is worked out from your logs, so editing a log updates it. Nothing is ever taken away for a bad day.</li>
    </ul>
    <button class="btn sm ghost" data-act="off">Hide the game layer</button>
  </section>`;
  const mount = (root) => delegate(root, {
    pause: () => { update((s) => { const l = new Set(s.rpg.pausedWeeks); if (l.has(cw)) l.delete(cw); else l.add(cw); s.rpg.pausedWeeks = [...l]; }); rerender(); },
    equip: (b) => openEquip(r, b.dataset.slot, rerender),
    opswap: (b) => { swapOp(r, b.dataset.i); buzz('tap'); rerender(); },
    off: () => { update((s) => { s.rpg.off = true; }); toast('Game layer hidden. Turn it back on in More.'); location.hash = '#/today'; },
  });
  return { html, mount };
}

// ---------- promotion pop-up ----------
export function checkLevelUp() {
  if (!rpgOn() || !get().profile) return;
  const r = rpgState();
  const seen = get().rpg.seenLevel;
  const got = r.badges.filter((b) => b.got).map((b) => b.id);
  const seenB = get().rpg.seenBadges;
  const seenXp = get().rpg.seenXp;
  // small, immediate rewards: "+N XP" and new commendations after any action
  const statNews = gearNews(r);
  if (seenB && seenXp != null && r.total - seenXp < 1000) { // a big jump is a restore or import, not an action
    const fresh = r.badges.filter((b) => b.got && !seenB.includes(b.id));
    const gain = r.total - seenXp;
    const show = (m, ms) => (document.querySelector('.toast') ? setTimeout(() => toast(m, ms), 3600) : toast(m, ms));
    if (fresh.length || gain > 0) buzz(fresh.length ? 'badge' : 'xp');
    if (fresh.length) show(`${fresh[0].icon} ${label('newBadge')}: ${badgeName(fresh[0])}${gain > 0 ? ` · +${gain} XP` : ''}`, 3500);
    else if (gain > 0) toast(`+${gain} ${label('xp')}${statNews ? ` · ▲ ${statNews}` : ''}`, statNews ? 2600 : 1800);
    else if (statNews) toast(`▲ ${statNews}`, 2200);
  }
  if (!seenB || seenXp !== r.total || got.length !== seenB.length) update((s) => { s.rpg.seenBadges = got; s.rpg.seenXp = r.total; });
  if (seen == null || r.level < seen) { update((s) => { s.rpg.seenLevel = r.level; }); return; }
  if (r.level === seen || document.querySelector('.sheet-wrap')) return;
  const oldRank = computeRankName(seen);
  update((s) => { s.rpg.seenLevel = r.level; });
  const pic = image('levelup') || image(`rank_${r.rank.minLevel}`);
  sheet(`<div class="levelup">${pic ? `<img src="${pic}" alt="">` : `<div class="emblem huge">${SIGIL}</div>`}
    <h2 class="dc">${esc(label('levelUp'))}: ${esc(label('level'))} ${r.level}</h2>
    ${oldRank !== r.rank.name ? `<p>Rank granted: <b class="dc">${esc(r.rank.name)}</b></p>` : `<p class="muted">${esc(r.rank.name)}</p>`}
    <div class="xpbar"><b style="width:0%" class="grow-in"></b></div>
    <p class="small muted">${n0(r.need - r.into)} ${esc(label('xp'))} to ${esc(label('level'))} ${r.level + 1}${r.rank.next ? ` · ${esc(r.rank.next[1])} at ${r.rank.next[0]}` : ''}</p>
    <p class="quote">“${esc(quoteFor(ymd() + r.level))}”</p></div>`, (el) => { buzz('promo'); el.querySelectorAll('.dc').forEach((d, i) => setTimeout(() => decrypt(d), i * 250)); setTimeout(() => { const b = el.querySelector('.grow-in'); if (b) b.style.width = pct(r.into, r.need) + '%'; }, 60); });
}

function computeRankName(level) {
  let n = theme().ranks[0][1];
  for (const [l, name] of [...theme().ranks].sort((a, b) => a[0] - b[0])) if (level >= l) n = name;
  return n;
}

// ---------- theme pack editor ----------
export function renderTheme(_p, rerender) {
  const t = theme();
  const custom = !!get().theme;
  const rankSlots = [...t.ranks].sort((a, b) => a[0] - b[0]).map(([l, n]) => [`rank_${l}`, `Rank: ${n} (level ${l})`]);
  const slot = ([k, name]) => { const src = image(k); return `<div class="slot">${src ? `<img src="${src}" alt="">` : '<span class="ph">＋</span>'}<div class="grow"><b class="small">${esc(name)}</b><div class="row gap"><button class="btn sm" data-act="pick" data-k="${k}">${src ? 'Change' : 'Choose picture'}</button>${src ? `<button class="btn sm ghost" data-act="clear" data-k="${k}">Remove</button>` : ''}</div></div></div>`; };
  const L = ['log', 'protein', 'onTarget', 'weigh', 'workout', 'pr', 'sweep', 'cache', 'campaign', 'week', 'missions', 'badges', 'streak', 'levelUp', 'newBadge', 'xp', 'level', 'ops', 'opsAll', 'loot', 'armoury', 'salvage', 'sectors', 'sector', 'stats', 'str', 'end', 'dis', 'cun'];
  const html = `<header class="top"><a class="icon" href="#/rank">‹</a><h1>Theme</h1><span></span></header>
  <p class="small muted pad">Make the game layer your own: names, quotes and pictures. Everything here stays on this phone and inside your own backup files. It is never uploaded or added to the app's code, so keep packs with other people's art to yourself.</p>
  <section class="card"><h2>Pictures</h2>${[...IMAGE_SLOTS, ...rankSlots].map(slot).join('')}
    <details><summary class="small">Gear pictures (${ITEMS.length})</summary>${ITEMS.map((x) => [`item_${x.id}`, `${x.slot}: ${itemName(x)}`]).map(slot).join('')}</details>
    <input type="file" accept="image/*" class="hidden" id="imgpick"></section>
  <form class="card" id="tf"><h2>Words</h2>
    ${field('Theme name', `<input name="name" value="${esc(custom ? t.name : 'My theme')}">`)}
    ${field('Page title (what you are called)', `<input name="title" value="${esc(t.title)}">`)}
    ${field('Ranks (one per line: level then name)', `<textarea name="ranks" rows="8">${esc(ranksToText(t.ranks))}</textarea>`, 'Example: 5 Infiltrator')}
    ${field('Quotes (one per line, one shown per day)', `<textarea name="quotes" rows="6">${esc(t.quotes.join('\n'))}</textarea>`)}
    ${field('Gear and sector names (one per line: default name = your name)', `<textarea name="names" rows="4" placeholder="Recon Hood = Infiltrator's Cowl">${esc(namesToText(t))}</textarea>`, 'Pictures for gear: use a theme pack file with item_<id> images, e.g. item_h_hood.')}
    <details><summary class="small">Mission and screen labels</summary>
      ${L.map((k) => field(esc(DEFAULT_THEME.labels[k]), `<input name="l_${k}" value="${esc(t.labels[k])}">`)).join('')}
    </details>
    <button class="btn primary" type="submit">Save words</button>
  </form>
  ${t.style ? `<section class="card"><h2>Colours</h2><p class="small muted">From your theme pack. Colours that would make text hard to read are skipped.</p>
    <div class="row gap wrap">${Object.keys(STYLE_KEYS).filter((k) => t.style[k]).map((k) => `<span class="row gap small"><i class="swatch" style="background:${t.style[k]}"></i>${k}</span>`).join('')}</div>
    <div class="row gap" style="margin-top:10px"><button class="btn sm ghost" data-act="nostyle">Use default colours</button></div></section>` : ''}
  <section class="card"><h2>Theme pack file</h2>
    <p class="small muted">One file with the words and pictures, to keep or move to another phone.</p>
    <div class="row gap wrap"><button class="btn sm" data-act="export">Export pack</button><button class="btn sm" data-act="import">Import pack…</button><button class="btn sm danger" data-act="reset">Back to default</button></div>
    <input type="file" accept="application/json,.json" class="hidden" id="packpick">
  </section>`;
  const mount = (root) => {
    const ip = root.querySelector('#imgpick');
    let slotKey = null;
    ip.onchange = async () => {
      const f = ip.files[0]; ip.value = '';
      if (!f || !slotKey) return;
      try { await setImage(slotKey, await fileToDataUrl(f)); toast('Picture saved.'); rerender(); } catch { toast('Could not read that picture.'); }
    };
    const pp = root.querySelector('#packpick');
    pp.onchange = async () => {
      const f = pp.files[0]; pp.value = '';
      if (!f) return;
      let obj; try { obj = JSON.parse(await f.text()); } catch { return toast('Could not read that file.'); }
      const err = validatePack(obj); if (err) return toast(err);
      if (!confirm(`Load theme "${obj.text?.name || 'pack'}"? It replaces your current theme.`)) return;
      const dropped = await importPack(obj); toast(dropped.length ? `Theme loaded. Skipped colours that were hard to read: ${dropped.join(', ')}.` : 'Theme loaded.', dropped.length ? 5000 : 2600); rerender();
    };
    root.querySelector('#tf').onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const ranks = parseRanks(fd.get('ranks'));
      if (!ranks.length) return toast('Add at least one rank, e.g. "1 Recruit".');
      const labels = {};
      for (const k of L) { const v = String(fd.get(`l_${k}`) || '').trim(); if (v && v !== DEFAULT_THEME.labels[k]) labels[k] = v.slice(0, 60); }
      saveThemeText({
        name: String(fd.get('name') || 'My theme').slice(0, 60), title: String(fd.get('title') || 'Operative').slice(0, 40), labels, ranks,
        quotes: String(fd.get('quotes') || '').split('\n').map((q) => q.trim()).filter(Boolean).slice(0, 200), badges: get().theme?.badges || {}, style: get().theme?.style, ...parseNames(fd.get('names')),
      });
      toast('Saved.'); rerender();
    };
    delegate(root, {
      pick: (b) => { slotKey = b.dataset.k; ip.click(); },
      clear: async (b) => { await setImage(b.dataset.k, null); rerender(); },
      export: () => sharePack(),
      import: () => pp.click(),
      nostyle: () => { update((s) => { if (s.theme) delete s.theme.style; }); rerender(); },
      reset: async () => { if (!confirm('Remove your theme words and pictures and go back to the default?')) return; await resetTheme(); toast('Default theme restored.'); rerender(); },
    });
  };
  return { html, mount };
}

async function sharePack() {
  const blob = new Blob([JSON.stringify(exportPack())], { type: 'application/json' });
  const name = `dream-theme-${ymd()}.json`;
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Theme pack' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
