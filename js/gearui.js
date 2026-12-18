// Screens for weekly operations, loot, liberated sectors and attributes. r = computeRpg() result.
import { get, update } from './store.js';
import { label, itemName, sectorName, image } from './theme.js';
import { ITEMS, RARITIES, SLOTS, SECTORS, SECTOR_KG, OP_XP, OPS_ALL_XP, SALVAGE_XP, SECTOR_XP, STAT_POINTS, itemById } from './gear.js';
import { esc, n0, sheet, buzz, decrypt, toast } from './ui.js';

const pct = (a, b) => Math.max(0, Math.min(100, (a / b) * 100));
const rarityName = (id) => RARITIES.find((x) => x.id === id)?.name || id;

// Original line icons, one per slot (24 x 24), coloured by rarity through currentColor.
const ICON_PATHS = {
  helm: 'M5 14a7 7 0 0 1 14 0v4h-4v-3H9v3H5zM12 7V3M9 11h6',
  armour: 'M6 4l3 2h6l3-2 2 4-2 2v9H6v-9L4 8zM9 10h6M9 14h6M12 6v13',
  cloak: 'M8 3h8l1 4-1 2 3 12H5L8 9 7 7zM10 9l-2 12M14 9l2 12',
  weapon: 'M4 20l3-3M6 15l3 3M8 16L18 6l2-3-3 2L7 15',
  relic: 'M12 3l6 6-6 12L6 9zM6 9h12M9.5 9L12 21l2.5-12',
};
export function itemIcon(item, big = false) {
  const pic = item && image('item_' + item.id);
  if (pic) return `<img class="gear-ic ${big ? 'big' : ''} r-${item.rarity}" src="${pic}" alt="">`;
  const slot = item ? item.slot : 'relic';
  return `<svg class="gear-ic ${big ? 'big' : ''} ${item ? 'r-' + item.rarity : 'empty'}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON_PATHS[slot]}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

// ---------- Today card: this week's operations ----------
export function opsLines(r, { swap = false } = {}) {
  const w = r.opsWeek;
  if (!w) return '';
  const lines = w.ops.map((o, i) => `<li class="${o.doneOn ? 'ok' : ''}"><span>${o.doneOn ? '✓' : '○'}</span><span class="grow">${esc(o.text)} <small class="muted">${n0(o.got)}/${n0(o.need)}${o.unit ? ' ' + o.unit : ''}</small></span><small>+${OP_XP} 🎁</small>${swap && w.swapped == null && !o.doneOn ? `<button class="btn xs ghost" data-act="opswap" data-i="${i}" aria-label="Swap this operation">⇄</button>` : ''}</li>`).join('');
  const bonus = `<li class="${w.done === 3 ? 'ok' : ''}"><span>${w.done === 3 ? '✓' : '○'}</span><span class="grow">${esc(label('opsAll'))} <small class="muted">${w.done}/3</small></span><small>+${OPS_ALL_XP}</small></li>`;
  return `<ul class="missions ops">${lines}${bonus}</ul>`;
}

export function opsToday(r) {
  return `<h3>${esc(label('ops'))} <small class="muted">until Sunday</small></h3>${opsLines(r)}`;
}

export function swapOp(r, i) {
  if (!r.opsWeek || r.opsWeek.swapped != null) return;
  update((s) => { s.rpg.opSwaps = { ...(s.rpg.opSwaps || {}), [r.opsWeek.start]: +i }; });
}

// ---------- Rank page sections ----------
export function loadoutCard(r, emblemHtml) {
  const slots = SLOTS.map(([slot, name]) => {
    const it = r.equip[slot] ? itemById(r.equip[slot]) : null;
    return `<button class="gslot" data-act="equip" data-slot="${slot}" aria-label="${esc(name)}: ${esc(it ? itemName(it) : 'empty')}">${itemIcon(it)}<small>${esc(it ? itemName(it) : name)}</small></button>`;
  });
  const owned = r.owned.length, total = ITEMS.length;
  return `<section class="card loadout"><h2>${esc(label('armoury'))} <small class="muted">${owned}/${total}</small></h2>
    <div class="paperdoll"><div class="pd-row">${slots[0]}</div><div class="pd-row">${slots[2]}${emblemHtml}${slots[3]}</div><div class="pd-row">${slots[1]}${slots[4]}</div></div>
    <p class="small muted">Cosmetic only. Tap a slot to change what you wear. Gear drops from ${esc(label('ops').toLowerCase())}; relics come from liberated sectors.</p>
    <details><summary class="small">Collection</summary>${collection(r)}</details>
  </section>`;
}

function collection(r) {
  const own = new Set(r.owned);
  return SLOTS.map(([slot, name]) => `<h3 class="small">${esc(name)}</h3><div class="coll">${ITEMS.filter((x) => x.slot === slot).map((x) => own.has(x.id)
    ? `<div class="citem got">${itemIcon(x)}<b>${esc(itemName(x))}</b><small class="rr r-${x.rarity}">${esc(rarityName(x.rarity))}</small></div>`
    : `<div class="citem">${itemIcon(null)}<b>???</b><small class="rr r-${x.rarity}">${esc(rarityName(x.rarity))}</small></div>`).join('')}</div>`).join('');
}

export function openEquip(r, slot, rerender) {
  const own = ITEMS.filter((x) => x.slot === slot && r.owned.includes(x.id));
  const name = SLOTS.find((s) => s[0] === slot)[1];
  if (!own.length) return toast(slot === 'relic' ? `No relic yet: liberate a sector (${SECTOR_KG} kg down on the trend).` : `No ${name.toLowerCase()} yet: finish a weekly operation.`);
  sheet(`<h2>${esc(name)}</h2><div class="equip-list">${own.map((x) => `<button class="eq ${r.equip[slot] === x.id ? 'on' : ''}" data-id="${x.id}">${itemIcon(x)}<span class="grow"><b>${esc(itemName(x))}</b><small class="rr r-${x.rarity}">${esc(rarityName(x.rarity))}</small><small class="muted">${esc(x.desc)}</small></span>${r.equip[slot] === x.id ? '✓' : ''}</button>`).join('')}</div>`, (el, close) => {
    el.querySelectorAll('.eq').forEach((b) => { b.onclick = () => { update((s) => { s.rpg.equip = { ...(s.rpg.equip || {}), [slot]: b.dataset.id }; }); buzz(15); close(); rerender(); }; });
  });
}

export function statsCard(r) {
  return `<section class="card"><h2>${esc(label('stats'))}</h2>
    ${r.stats.map((s) => `<div class="stat"><div class="row between"><b>${esc(label(s.id))}</b><span class="statlv">${s.level}</span></div>
      <div class="sbar"><b style="width:${pct(s.into, s.need)}%"></b></div><small class="muted">${esc(s.desc)} · ${n0(s.need - s.into)} pts to ${s.level + 1}</small></div>`).join('')}
    <p class="small muted">Attributes only go up. Strength and Endurance stop growing past your weekly plan and 60 cardio minutes a day, so extra training is never rewarded. Cunning only counts days on target, never days far under.</p>
  </section>`;
}

export function opsCard(r) {
  const w = r.opsWeek;
  if (!w) return '';
  const past = r.opWeeks.slice(-5, -1).reverse();
  return `<section class="card"><h2>${esc(label('ops'))}</h2>
    ${opsLines(r, { swap: true })}
    <p class="small muted">${w.swapped == null ? 'One free swap per week (⇄).' : 'Swap used this week.'} New operations every Monday. Each one: +${OP_XP} XP and a piece of gear. An unfinished operation costs nothing.</p>
    ${past.length ? `<p class="small muted">Recent weeks: ${past.map((p) => `${p.start.slice(5)} ${p.done}/3`).join(' · ')}</p>` : ''}
  </section>`;
}

// Campaign map: one node per sector on a winding path.
export function sectorsCard(r) {
  const s = r.sectors;
  if (!s.count) return `<section class="card"><h2>${esc(label('sectors'))}</h2><p class="small muted">Log a weigh-in to plot the campaign map. Every ${SECTOR_KG} kg down on your smoothed trend liberates a sector.</p></section>`;
  const n = s.count, freed = s.freed.length;
  const W = 340, H = 120, xs = (i) => 24 + (i * (W - 48)) / Math.max(1, n - 1), ys = (i) => (i % 2 ? 34 : 84);
  const path = Array.from({ length: n }, (_, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)},${ys(i)}`).join('');
  const done = freed > 1 ? Array.from({ length: freed }, (_, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)},${ys(i)}`).join('') : '';
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  const nodes = Array.from({ length: n }, (_, i) => `<g class="node ${i < freed ? 'freed' : i === freed ? 'next' : ''}"><circle cx="${xs(i).toFixed(1)}" cy="${ys(i)}" r="${i === freed ? 13 : 11}"/><text x="${xs(i).toFixed(1)}" y="${ys(i) + 4}" text-anchor="middle">${roman[i]}</text></g>`).join('');
  const nextKg = (freed + 1) * SECTOR_KG;
  const into = s.bestLost - freed * SECTOR_KG;
  return `<section class="card"><h2>${esc(label('sectors'))} <small class="muted">${freed}/${n}</small></h2>
    <svg class="smap" viewBox="0 0 ${W} ${H}" role="img" aria-label="${freed} of ${n} sectors liberated"><path class="route" d="${path}"/>${done ? `<path class="route done" d="${done}"/>` : ''}${nodes}</svg>
    ${freed < n ? `<div class="row between small"><span>Next: <b>${esc(sectorName(freed))}</b></span><span class="muted">${Math.max(0, into).toFixed(1)}/${SECTOR_KG} kg</span></div><div class="cbar"><b style="width:${pct(into, SECTOR_KG)}%"></b></div>` : '<p class="small ok">Every sector liberated.</p>'}
    <ul class="small sectors">${Array.from({ length: n }, (_, i) => `<li class="${i < freed ? 'ok' : 'muted'}">${roman[i]}. ${esc(sectorName(i))} <small>${i < freed ? `liberated ${s.freed[i].slice(5)} · ${esc(itemName(itemById(SECTORS[i][1])))}` : `at ${(i + 1) * SECTOR_KG} kg down${i === n - 1 ? ' or goal' : ''}`}</small></li>`).join('')}</ul>
    <p class="small muted">Uses your best loss on the smoothed trend, so a heavy day never takes a sector back. Losing faster earns nothing extra: the safe pace is the plan. Each sector: +${SECTOR_XP} XP and a relic.</p>
  </section>`;
}

export function howItWorks() {
  return `<li>${esc(label('ops'))}: 3 a week, +${OP_XP} XP and a gear drop each; all three +${OPS_ALL_XP} and the last drop is at least Fine. Odds: 62% standard, 28% fine, 8% master-crafted, 2% artefact. A drop of a rarity you already own completely becomes ${esc(label('salvage'))} (+${SALVAGE_XP}).</li>
      <li>${esc(label('sectors'))}: every ${SECTOR_KG} kg down on the smoothed trend, +${SECTOR_XP} and a relic.</li>
      <li>${esc(label('stats'))}: Strength +${STAT_POINTS.str.session} per strength session and +${STAT_POINTS.str.pr} per new best; Endurance +1 per 5 cardio minutes (max 60 a day); Discipline +${STAT_POINTS.dis.logDay} per day logged, +${STAT_POINTS.dis.weighIn} per weigh-in, +${STAT_POINTS.dis.heldWeek} per held week, +${STAT_POINTS.dis.op} per operation; Cunning +${STAT_POINTS.cun.onTarget} per day on target, +${STAT_POINTS.cun.protein} per protein day.</li>`;
}

export function itemLine(k, extra) {
  if (k === 'op') return `${label('op')}`;
  if (k === 'opsAll') return label('opsAll');
  if (k === 'sector') return `${label('sector')}: ${sectorName(extra)}`;
  if (k === 'salvage') return `${label('salvage')} (${rarityName(extra)})`;
  return null;
}

// ---------- after any action: loot reveal and attribute toasts ----------
// Returns text to add to the XP toast (attribute level-ups), and opens a loot sheet when free.
export function gearNews(r) {
  const st = get().rpg;
  const lootN = r.loot.filter((l) => l.item).length;
  const stats = Object.fromEntries(r.stats.map((s) => [s.id, s.level]));
  let extra = '';
  if (st.seenStats) {
    const up = r.stats.filter((s) => s.level > (st.seenStats[s.id] || 1));
    if (up.length) extra = up.map((s) => `${label(s.id)} ${s.level}`).join(' · ');
  }
  if (!st.seenStats || JSON.stringify(st.seenStats) !== JSON.stringify(stats)) update((s) => { s.rpg.seenStats = stats; });
  if (st.seenLoot == null || lootN < st.seenLoot) { update((s) => { s.rpg.seenLoot = lootN; }); return extra; }
  const fresh = r.loot.filter((l) => l.item).slice(st.seenLoot);
  if (!fresh.length) return extra;
  if (document.querySelector('.sheet-wrap')) return extra; // shown next time
  update((s) => { s.rpg.seenLoot = lootN; });
  if (fresh.length > 4) { toast(`🎁 ${fresh.length} pieces of gear recovered. See the Armoury.`, 3500); return extra; }
  const items = fresh.map((l) => itemById(l.item));
  sheet(`<div class="levelup loot"><h2 class="dc">${esc(label('loot'))}</h2>
    ${items.map((it) => `<div class="drop r-${it.rarity}">${itemIcon(it, true)}<b class="dc">${esc(itemName(it))}</b><small class="rr r-${it.rarity}">${esc(rarityName(it.rarity))} ${esc(SLOTS.find((s) => s[0] === it.slot)[1].toLowerCase())}</small><small class="muted">${esc(it.desc)}</small>
      <button class="btn sm" data-id="${it.id}">Equip</button></div>`).join('')}
  </div>`, (el) => {
    buzz(items.some((i) => i.rarity === 'artefact' || i.rarity === 'master') ? [30, 60, 30, 60, 90] : [20, 50, 20]);
    el.querySelectorAll('.dc').forEach((d, i) => setTimeout(() => decrypt(d), i * 250));
    el.querySelectorAll('button[data-id]').forEach((b) => { b.onclick = () => { const it = itemById(b.dataset.id); update((s) => { s.rpg.equip = { ...(s.rpg.equip || {}), [it.slot]: it.id }; }); b.textContent = 'Equipped ✓'; b.disabled = true; }; });
  });
  return extra;
}
