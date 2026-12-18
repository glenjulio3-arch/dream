// Weekly operations, loot, liberated sectors and character stats: data and pure helpers.
// Original names and line icons (no third-party art). A theme pack can rename items and sectors
// and give items their own pictures. Unit-tested in tests/gear.test.mjs.

// FNV-1a: stable pseudo-random numbers from a string, so nothing can be re-rolled.
export function hash(str) {
  let h = 2166136261;
  for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
export const roll = (str) => (hash(str) % 10000) / 10000;

// ---------- weekly operations ----------
export const OP_XP = 30; // each completed op
export const OPS_ALL_XP = 30; // all three in one week
export const SALVAGE_XP = 10; // a drop of a rarity you already own completely
export const SECTOR_XP = 50;
export const SECTOR_KG = 5;

// cat: train | food | any. need(goal) -> target count. key: the per-day count the op adds up.
// No op asks for more workouts than the plan, for eating less, or for anything daily.
export const OPS = [
  { id: 'scout', cat: 'train', key: 'newEx', need: () => 1, text: () => 'Try an exercise you have never logged' },
  { id: 'strike', cat: 'train', key: 'prs', need: () => 1, text: () => 'Set a new best lift' },
  { id: 'march', cat: 'train', key: 'cardio', need: (g) => g.cardio ?? 60, text: (g) => `Hit your weekly cardio goal (${g.cardio ?? 60} min)`, unit: 'min' },
  { id: 'muster', cat: 'train', key: 'workouts', need: (g) => g.workouts, text: (g) => `Reach your workout goal (${g.workouts})` },
  { id: 'rations', cat: 'food', key: 'protein', need: () => 4, text: () => 'Protein minimum on 4 days' },
  { id: 'ledger', cat: 'food', key: 'log', need: () => 5, text: () => 'Log 2+ meals on 5 days' },
  { id: 'precision', cat: 'food', key: 'onTarget', need: () => 3, text: () => 'Calories on target on 3 days' },
  { id: 'sweep', cat: 'food', key: 'sweep', need: () => 1, text: () => 'One clean sweep day' },
  { id: 'recon', cat: 'any', key: 'weigh', need: () => 3, text: () => 'Weigh in on 3 days' },
];
export const opById = (id) => OPS.find((o) => o.id === id);

function shuffled(list, seed) {
  return [...list].map((x) => [hash(seed + ':' + x.id), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}

// Three ops for the week starting ws: one training, one food, one other. swapSlot (0-2) swaps that
// slot for the next op in the same week's fixed order.
export function opsForWeek(ws, swapSlot = null) {
  const order = shuffled(OPS, 'ops:' + ws);
  const train = order.filter((o) => o.cat === 'train');
  const food = order.filter((o) => o.cat === 'food');
  const picks = [train[0], food[0]];
  picks.push(order.find((o) => !picks.includes(o)));
  if (swapSlot != null && picks[swapSlot]) {
    const pool = swapSlot === 0 ? train : swapSlot === 1 ? food : order;
    const alt = pool.find((o) => !picks.includes(o));
    if (alt) picks[swapSlot] = alt;
  }
  return picks;
}

// ---------- loot ----------
export const RARITIES = [
  { id: 'common', name: 'Standard issue' },
  { id: 'fine', name: 'Fine' },
  { id: 'master', name: 'Master-crafted' },
  { id: 'artefact', name: 'Artefact' },
];
export const SLOTS = [['helm', 'Helm'], ['armour', 'Armour'], ['cloak', 'Cloak'], ['weapon', 'Weapon'], ['relic', 'Relic']];

const I = (slot, rarity, id, name, desc) => ({ slot, rarity, id, name, desc });
export const ITEMS = [
  I('helm', 'common', 'h_hood', 'Recon Hood', 'Dull cloth, deep shadow.'),
  I('helm', 'common', 'h_mask', 'Rebreather Mask', 'Filters smoke, dust and doubt.'),
  I('helm', 'common', 'h_visor', 'Scout Visor', 'A plain lens. Sees enough.'),
  I('helm', 'fine', 'h_ridge', 'Coil-ridge Helm', 'A raised scale crest along the crown.'),
  I('helm', 'fine', 'h_night', 'Night-lens Helm', 'Turns the dark to dusk.'),
  I('helm', 'master', 'h_crest', 'Serpent-crest Helm', 'Three hooded heads rise from the brow.'),
  I('helm', 'master', 'h_veil', 'Veilward Helm', 'Its face is never the same twice.'),
  I('helm', 'artefact', 'h_eyes', 'Crown of Many Eyes', 'Nothing is hidden from the one who wears it.'),
  I('armour', 'common', 'a_jack', 'Padded Jack', 'Warm, quiet and cheap.'),
  I('armour', 'common', 'a_vest', 'Scale Vest', 'Small plates, sewn tight.'),
  I('armour', 'common', 'a_harness', 'Plated Harness', 'Straps, buckles, a breastplate.'),
  I('armour', 'fine', 'a_shingle', 'Shingled Cuirass', 'Overlapping scales that move with you.'),
  I('armour', 'fine', 'a_dusk', 'Duskweave Mail', 'Rings dyed the colour of deep water.'),
  I('armour', 'master', 'a_verdigris', 'Verdigris Plate', 'Old bronze, green with age and honour.'),
  I('armour', 'master', 'a_nine', 'Ninefold Scale', 'Nine layers. Nine lives.'),
  I('armour', 'artefact', 'a_first', 'Skin of the First Coil', 'Shed by something very old.'),
  I('cloak', 'common', 'c_field', 'Field Cloak', 'Keeps off the rain, mostly.'),
  I('cloak', 'common', 'c_ash', 'Ash Mantle', 'Grey as a cold campfire.'),
  I('cloak', 'common', 'c_poncho', 'Drab Poncho', 'Nobody looks twice.'),
  I('cloak', 'fine', 'c_shadow', 'Shadow-weave Cloak', 'Drinks the light around it.'),
  I('cloak', 'fine', 'c_tide', 'Tidewater Cape', 'Ripples like a sea at night.'),
  I('cloak', 'master', 'c_whisper', 'Mantle of Whispers', 'Every fold hides a secret.'),
  I('cloak', 'master', 'c_mirror', 'Mirror-scale Cloak', 'Shows the watcher their own face.'),
  I('cloak', 'artefact', 'c_unseen', 'Mantle of the Unseen', 'Where it goes, eyes slide away.'),
  I('weapon', 'common', 'w_knife', 'Combat Knife', 'Simple. Always there.'),
  I('weapon', 'common', 'w_carbine', 'Short Carbine', 'Light and reliable.'),
  I('weapon', 'common', 'w_baton', 'Shock Baton', 'For quiet arguments.'),
  I('weapon', 'fine', 'w_fang', 'Fang Blade', 'A curved edge, a hollow groove.'),
  I('weapon', 'fine', 'w_longrifle', 'Silenced Longrifle', 'Heard by no one, felt by one.'),
  I('weapon', 'master', 'w_twin', 'Twin Fangs', 'Two blades that strike as one.'),
  I('weapon', 'master', 'w_lance', 'Venom-lance', 'Its tip never dries.'),
  I('weapon', 'artefact', 'w_word', 'The Last Word', 'Ends every argument.'),
];
// One relic per liberated sector, always given (never random).
export const SECTORS = [
  ['Ashfall Reach', 'r_ember', 'Ember Key'],
  ['Tidewrack Shoals', 'r_compass', 'Tide Compass'],
  ['Glasswaste', 'r_idol', 'Glass Idol'],
  ['Ironroot Hollow', 'r_seed', 'Iron Seed'],
  ['Stormspire', 'r_lantern', 'Storm Lantern'],
  ['Ossuary Deep', 'r_cipher', 'Bone Cipher'],
  ['Starfall Gate', 'r_starmap', 'Star Map'],
  ['Coil Nebula', 'r_coin', 'Serpent Coin'],
  ['Pearl Abyss', 'r_pearl', 'Black Pearl'],
  ['Throne of Shed Skins', 'r_crown', 'Hollow Crown'],
];
for (const [sector, id, name] of SECTORS) ITEMS.push({ slot: 'relic', rarity: 'artefact', id, name, desc: `Recovered when ${sector} was liberated.`, sector: true });
export const itemById = (id) => ITEMS.find((x) => x.id === id);

// Rarity for an op drop: 62% standard, 28% fine, 8% master-crafted, 2% artefact. Spread so the
// collection lasts about a year at 3 drops a week. bonus = all three ops done that week: at least Fine.
export function dropRarity(seed, bonus = false) {
  const r = roll('rar:' + seed);
  let i = r < 0.02 ? 3 : r < 0.1 ? 2 : r < 0.38 ? 1 : 0;
  if (bonus) i = Math.max(1, i);
  return RARITIES[i].id;
}

// Pick an unowned op item of that rarity (relics only come from sectors). null = all owned: salvage.
export function pickDrop(seed, rarity, owned) {
  const pool = ITEMS.filter((x) => !x.sector && x.rarity === rarity && !owned.has(x.id));
  if (!pool.length) return null;
  return pool[hash('pick:' + seed) % pool.length];
}

// ---------- sectors (weight milestones) ----------
// Sectors between the first trend weight and the goal; every SECTOR_KG down on the trend frees one.
// Uses the best loss so far, so a later bump up never takes a sector back.
export function sectorPlan(trend, goalKg) {
  if (!trend.length) return { count: 0, startKg: null, freed: [], bestLost: 0 };
  const startKg = trend[0].trend;
  const span = goalKg != null && goalKg < startKg ? startKg - goalKg : SECTOR_KG * 7;
  const count = Math.min(SECTORS.length, Math.max(1, Math.round(span / SECTOR_KG))); // last one also frees at the goal
  const freed = [];
  let best = 0;
  for (const p of trend) {
    best = Math.max(best, startKg - p.trend);
    while (freed.length < count && (best >= (freed.length + 1) * SECTOR_KG - 1e-9 || (freed.length === count - 1 && goalKg != null && p.trend <= goalKg))) freed.push(p.date);
  }
  return { count, startKg, freed, bestLost: +best.toFixed(2) };
}

// ---------- character stats ----------
// Points per action; each stat level costs 5 x level points, so growth is quick at first, then slower.
export const STAT_POINTS = {
  str: { session: 3, pr: 2 }, // strength session (within the weekly cap), new best lift (max 3 per session)
  end: { per5min: 1, dayCapMin: 60 }, // cardio minutes, at most 60 counted per day
  dis: { logDay: 2, weighIn: 1, heldWeek: 6, op: 2 },
  cun: { onTarget: 3, protein: 2 }, // on target never includes eating far under target
};
export const STATS = [['str', 'Strength', 'New best lifts and strength sessions'], ['end', 'Endurance', 'Cardio minutes (up to 60 a day)'], ['dis', 'Discipline', 'Days logged, weigh-ins, held weeks and operations'], ['cun', 'Cunning', 'Days on target and protein days']];
export const statCost = (L) => 5 * L;
export function statLevel(points) {
  let L = 1, rest = points;
  while (rest >= statCost(L)) { rest -= statCost(L); L++; }
  return { level: L, into: rest, need: statCost(L) };
}
