// Colour coding for food types and exercise groups. Pure helpers (unit-tested), no DOM.
// Palette: original "serpent cell" colours (verdigris, brass, steel, violet, ember), all checked
// for at least 4.5:1 contrast as text on the dark card colour (see tests/colors.test.mjs).

// ---------- food type from macros ----------
// Energy share of each macro decides the type. "Light" = low energy density (veg, fruit, soups, drinks).
export const FOOD_TYPES = {
  protein: { label: 'Protein', hint: '30%+ of calories from protein' },
  carb: { label: 'Carb', hint: 'Mostly carbohydrate' },
  fat: { label: 'Fatty', hint: '45%+ of calories from fat' },
  light: { label: 'Light', hint: '60 kcal or less per 100 g' },
  mixed: { label: 'Mixed', hint: 'No single macro dominates' },
};

// m: {kcal, p, c, f} for any amount; grams optional (needed for "light").
export function foodType(m, grams = null) {
  const p = (+m.p || 0) * 4, c = (+m.c || 0) * 4, f = (+m.f || 0) * 9;
  const e = p + c + f;
  if (grams > 0 && ((+m.kcal || 0) / grams) * 100 <= 60) return 'light';
  if (!e) return 'mixed';
  if (p / e >= 0.3) return 'protein';
  if (f / e >= 0.45) return 'fat';
  if (c / e >= 0.55) return 'carb';
  return 'mixed';
}

export const foodTypeOf = (food) => foodType(food.per100, 100);

// ---------- exercise group ----------
export const EX_GROUPS = {
  legs: { label: 'Legs' },
  push: { label: 'Push' },
  pull: { label: 'Pull' },
  core: { label: 'Core' },
  cardio: { label: 'Cardio' },
};

const PUSH = new Set(['chest', 'shoulders', 'triceps']);
const PULL = new Set(['back', 'rear delts', 'biceps']);

export function exGroup(ex) {
  if (!ex) return 'core';
  if (ex.kind === 'cardio') return 'cardio';
  if (ex.kind === 'core') return 'core';
  if (ex.kind === 'lower') return 'legs';
  if (PUSH.has(ex.muscle)) return 'push';
  if (PULL.has(ex.muscle)) return 'pull';
  return 'core';
}

// Where to find it in the gym. Written for a beginner looking around the floor.
export const LOOK_FOR = {
  leg_press: 'Leg press machine: you sit reclined and push a big foot platform away.',
  leg_extension: 'Leg extension machine: seat with a padded roller in front of your shins.',
  goblet_squat: 'Dumbbell or kettlebell rack. Hold one weight at your chest.',
  split_squat: 'Open floor space, near the dumbbells (body weight to start).',
  hip_thrust: 'Flat bench + barbell (or a hip thrust machine if your gym has one).',
  glute_trainer: 'Plate-loaded area: low Matrix machine labelled Glute Trainer, with a round roller pad and a big foot platform.',
  glute_bridge: 'Floor mat area. Add a dumbbell or barbell on the hips later.',
  pull_through: 'Cable station with the rope handle set at the lowest position.',
  walking_lunge: 'Open floor or a free lane near the dumbbells.',
  seated_leg_curl: 'Seated leg curl machine: you sit with a pad on top of your thighs and one under your heels.',
  lying_leg_curl: 'Lying leg curl machine: you lie face down with a pad behind your ankles.',
  rdl: 'Barbell or dumbbells, standing in open space.',
  seated_calf: 'Seated calf raise machine: pads rest on top of your knees.',
  heel_raise_towel: 'Dumbbell + a step or a plate to stand on, near a wall or rack for balance.',
  leg_press_calf: 'Leg press machine, feet low on the platform edge.',
  standing_calf: 'Standing calf raise machine: shoulder pads, step under your feet.',
  chest_press: 'The 3-in-1 press machine (label: Chest Press / Incline Press / Shoulder Press). Slide the seat to A.',
  machine_incline_press: 'The 3-in-1 press machine (label: Chest Press / Incline Press / Shoulder Press). Slide the seat to B.',
  db_bench: 'Flat bench + a pair of dumbbells.',
  incline_db: 'Adjustable bench set to a low incline + dumbbells.',
  cable_chest_press: 'Cable station (or two cable towers), handles at chest height.',
  pec_deck: 'Machine labelled Pec Fly / Rear Delt. Sit with your back on the pad.',
  seated_row: 'Seated cable row: low cable, a footrest and a V-handle.',
  machine_row: 'Seated row machine with a chest pad.',
  db_row: 'Flat bench + one dumbbell.',
  lat_pulldown: 'Lat pulldown machine: seat with thigh pads and a long bar overhead.',
  close_pulldown: 'Lat pulldown machine with the close-grip (V) handle.',
  shoulder_press: 'The 3-in-1 press machine (label: Chest Press / Incline Press / Shoulder Press). Slide the seat to C.',
  db_shoulder_press: 'Bench with the back upright + dumbbells.',
  lateral_raise: 'Light dumbbells, standing.',
  cable_lateral: 'Cable station, single handle at the lowest position.',
  face_pull: 'Cable station with the rope handle set at face height.',
  reverse_pec_deck: 'Machine labelled Pec Fly / Rear Delt. Sit facing the pad.',
  db_curl: 'Light-to-medium dumbbells, standing or seated.',
  machine_curl: 'Bicep curl machine: arms rest on an angled pad.',
  hammer_curl: 'Dumbbells, palms facing each other.',
  pushdown: 'Cable station, bar or rope at the top position.',
  overhead_ext: 'Cable station, rope at the lowest position; face away from it.',
  dead_bug: 'Floor mat area.',
  plank: 'Floor mat area.',
  pallof: 'Cable station, single handle at chest height; stand side-on.',
  elliptical: 'Cardio area: elliptical cross-trainer (moving handles and foot pedals).',
  bike: 'Cardio area: upright exercise bike.',
  recumbent: 'Cardio area: recumbent bike (seat with a backrest).',
  rower: 'Cardio area: rowing machine (sliding seat, foot straps, handle on a chain or strap).',
  incline_walk: 'Cardio area: treadmill. Raise the incline instead of the speed.',
  stair_climber: 'Cardio area: stair climber (two foot pedals that sink as you step).',
  arm_bike: 'Cardio or rehab corner: arm bike (handles you crank in circles, seat in front). Not every gym has one.',
  air_bike: 'Cardio or functional area: air bike with a big fan wheel and moving handles.',
  swim: 'Swimming pool (lap lanes).',
  aqua_jog: 'Swimming pool, deep end (a float belt helps).',
  outdoor_walk: 'Outdoors: park, track or mall loop.',
  cycling: 'Outdoors: road or park bike path.',
  step_mill: 'Cardio area: step mill (a small rotating staircase).',
  treadmill_jog: 'Cardio area: treadmill.',
  treadmill_run: 'Cardio area: treadmill.',
  jump_rope: 'Open floor or functional area; bring or borrow a rope.',
  ab_crunch_machine: 'Ab crunch machine: seat with a tall back pad and two padded straps hanging from an arm above; orange pop-pin weight stack (9-104 kg) on the side.',
  cable_crunch: 'Cable station, rope at the top position; kneel on a mat facing the stack.',
  back_extension: 'Back extension (45° hyperextension) bench: pads for the hips and a heel catch.',
  hip_abduction: 'Hip abductor machine: seat with pads on the OUTSIDE of your knees; push out. Often one machine flips between in/out.',
  hip_adduction: 'Hip adductor machine: pads on the INSIDE of your knees; squeeze in. Often the same machine as abduction.',
  cable_kickback: 'Low cable with an ankle strap (ask the front desk if you can\'t see one).',
  dip_machine: 'Seated dip machine: tall back pad, two thick handles beside your hips, orange-pin weight stack on the side.',
  machine_tri_ext: 'Triceps extension machine: elbows on an angled pad, handles in front.',
  smith_incline: 'Smith machine (bar on rails) + adjustable bench at a low incline.',
  lever_incline_press: 'Plate-loaded area: incline chest press with weight horns on each arm.',
  iso_row: 'Plate-loaded area: Matrix row with a chest pad, two separate arms and angled foot plates.',
  high_row: 'Plate-loaded area: high row (handles above you, thigh pads).',
  lever_shoulder_press: 'Plate-loaded area: shoulder press with weight horns.',
  cable_fly: 'Cable towers (crossover), handles at shoulder height or higher.',
  cable_curl: 'Cable station, straight or EZ bar at the lowest position.',
  smith_rdl: 'Smith machine, bar set around knee height.',
};

const EQUIP = { other: 'Pool / outdoors', machine: 'Machine', cable: 'Cable', dumbbell: 'Dumbbells', barbell: 'Barbell', kettlebells: 'Kettlebell / dumbbell', 'body only': 'Body weight' };
export const equipLabel = (ex) => EQUIP[ex?.equipment] || ex?.equipment || '';

// ---------- contrast (WCAG 2.x) ----------
function lum(hex) {
  const [r, g, b] = hex.replace('#', '').match(/../g).map((x) => parseInt(x, 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

// Must match css/app.css (--t-* and --g-*).
export const PALETTE = {
  'food-protein': '#6ea8ff', 'food-carb': '#e3b55a', 'food-fat': '#d08cf0', 'food-light': '#6fd08c', 'food-mixed': '#9db3b5',
  'ex-legs': '#3ec9b0', 'ex-push': '#e3b55a', 'ex-pull': '#6fb3e8', 'ex-core': '#c39af2', 'ex-cardio': '#ff8a6b',
};
