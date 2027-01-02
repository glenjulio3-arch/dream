// Workout templates (research doc, step 1). Starts deliberately light: 2-3 sets, 2-3 reps in reserve.
// Every main muscle gets at least 4 weekly sets (tests/tune.test.mjs); js/tunecore.js adds sets week by week.
// slot: ex = exercise id, sets, lo-hi = rep range for double progression. Cardio slots use minutes.

const S = (ex, sets, lo, hi) => ({ ex, sets, lo, hi });
const C = (ex, min) => ({ ex, cardio: true, min });

const upperA = { name: 'Upper A', slots: [S('chest_press', 3, 8, 12), S('seated_row', 3, 8, 12), S('shoulder_press', 2, 8, 12), S('lat_pulldown', 3, 8, 12), S('lateral_raise', 2, 12, 15), S('pushdown', 2, 10, 15), S('db_curl', 2, 10, 15)] };
const lowerA = { name: 'Lower A', slots: [S('leg_press', 3, 10, 15), S('seated_leg_curl', 3, 10, 15), S('hip_thrust', 3, 8, 12), S('heel_raise_towel', 3, 8, 12), S('dead_bug', 2, 8, 12), C('elliptical', 20)] };
const upperB = { name: 'Upper B', slots: [S('incline_db', 3, 8, 12), S('close_pulldown', 3, 8, 12), S('machine_row', 3, 8, 12), S('db_shoulder_press', 2, 8, 12), S('face_pull', 2, 12, 15), S('overhead_ext', 2, 10, 15), S('hammer_curl', 2, 10, 15)] };
const lowerB = { name: 'Lower B', slots: [S('leg_extension', 2, 12, 15), S('glute_bridge', 3, 8, 12), S('lying_leg_curl', 3, 10, 15), S('seated_calf', 3, 10, 15), S('pallof', 2, 10, 12), C('elliptical', 25)] };

export const PROGRAMS = {
  3: {
    label: '3 days: full body A / B',
    days: [
      { name: 'Full body A', slots: [S('leg_press', 3, 10, 15), S('chest_press', 3, 8, 12), S('seated_row', 3, 8, 12), S('seated_leg_curl', 3, 10, 15), S('lateral_raise', 2, 12, 15), S('plank', 3, 20, 40), C('elliptical', 20)] },
      { name: 'Full body B', slots: [S('hip_thrust', 3, 8, 12), S('lat_pulldown', 3, 8, 12), S('shoulder_press', 2, 8, 12), S('leg_extension', 2, 12, 15), S('pushdown', 2, 10, 15), S('db_curl', 2, 10, 15), S('heel_raise_towel', 3, 8, 12), C('bike', 20)] },
    ],
    note: 'Alternate A and B: A/B/A one week, B/A/B the next.',
  },
  4: { label: '4 days: upper / lower', days: [upperA, lowerA, upperB, lowerB], note: 'Cardio after leg days counts toward your weekly cardio goal; do the rest as separate sessions.' },
  5: {
    label: '5 days: upper / lower / push / pull / lower-light',
    days: [
      upperA,
      lowerA,
      { name: 'Push', slots: [S('incline_db', 3, 8, 12), S('shoulder_press', 3, 8, 12), S('pec_deck', 2, 10, 15), S('cable_lateral', 3, 12, 15), S('overhead_ext', 3, 10, 15), C('elliptical', 20)] },
      { name: 'Pull', slots: [S('close_pulldown', 3, 8, 12), S('machine_row', 3, 8, 12), S('reverse_pec_deck', 2, 12, 15), S('face_pull', 2, 12, 15), S('hammer_curl', 3, 10, 15), S('machine_curl', 2, 10, 15)] },
      { name: 'Lower (light)', slots: [S('leg_press', 2, 12, 15), S('pull_through', 3, 10, 15), S('seated_leg_curl', 2, 12, 15), S('seated_calf', 3, 10, 15), S('dead_bug', 2, 8, 12), C('bike', 25)] },
    ],
    note: 'Lower (light) uses fewer sets so knees and heels get more recovery.',
  },
};

// ---------- Machines first (default) ----------
// The preferred style: machines over floor work and free weights. Built from equipment the club lists
// (selectorized + plate-loaded machines, cables, Smith/racks); any machine it lacks can be swapped.
const mUpperA = { name: 'Upper A', slots: [S('chest_press', 3, 8, 12), S('seated_row', 3, 8, 12), S('shoulder_press', 2, 8, 12), S('lat_pulldown', 3, 8, 12), S('cable_lateral', 2, 12, 15), S('pushdown', 2, 10, 15), S('machine_curl', 2, 10, 15)] };
const mLowerA = { name: 'Lower A', slots: [S('leg_press', 3, 10, 15), S('seated_leg_curl', 3, 10, 15), S('hip_abduction', 3, 12, 15), S('seated_calf', 3, 10, 15), S('ab_crunch_machine', 2, 10, 15), C('elliptical', 20)] };
const mUpperB = { name: 'Upper B', slots: [S('machine_incline_press', 3, 8, 12), S('close_pulldown', 3, 8, 12), S('machine_row', 3, 8, 12), S('pec_deck', 2, 10, 15), S('reverse_pec_deck', 2, 12, 15), S('dip_machine', 2, 10, 15), S('cable_curl', 2, 10, 15)] };
const mLowerB = { name: 'Lower B', slots: [S('leg_extension', 2, 12, 15), S('lying_leg_curl', 3, 10, 15), S('hip_adduction', 2, 12, 15), S('glute_trainer', 2, 10, 15), S('leg_press_calf', 3, 10, 15), S('ab_crunch_machine', 2, 10, 15), C('elliptical', 25)] };

const MACHINE = {
  3: {
    label: '3 days: machine full body A / B',
    days: [
      { name: 'Full body A', slots: [S('leg_press', 3, 10, 15), S('chest_press', 3, 8, 12), S('seated_row', 3, 8, 12), S('seated_leg_curl', 3, 10, 15), S('cable_lateral', 2, 12, 15), S('ab_crunch_machine', 3, 10, 15), C('elliptical', 20)] },
      { name: 'Full body B', slots: [S('hip_abduction', 3, 12, 15), S('lat_pulldown', 3, 8, 12), S('shoulder_press', 2, 8, 12), S('leg_extension', 2, 12, 15), S('dip_machine', 2, 10, 15), S('machine_curl', 2, 10, 15), S('seated_calf', 3, 10, 15), C('bike', 20)] },
    ],
    note: 'Machines and cables only. Alternate A and B: A/B/A one week, B/A/B the next.',
  },
  4: { label: '4 days: machine upper / lower (default)', days: [mUpperA, mLowerA, mUpperB, mLowerB], note: 'Machines and cables only. Cardio after leg days counts toward your weekly cardio goal; do the rest as separate sessions.' },
  5: {
    label: '5 days: machine upper / lower / push / pull / lower-light',
    days: [
      mUpperA,
      mLowerA,
      { name: 'Push', slots: [S('machine_incline_press', 3, 8, 12), S('shoulder_press', 3, 8, 12), S('cable_fly', 2, 10, 15), S('cable_lateral', 3, 12, 15), S('machine_tri_ext', 3, 10, 15), C('elliptical', 20)] },
      { name: 'Pull', slots: [S('high_row', 3, 8, 12), S('iso_row', 3, 8, 12), S('reverse_pec_deck', 2, 12, 15), S('face_pull', 2, 12, 15), S('machine_curl', 3, 10, 15), S('cable_curl', 2, 10, 15)] },
      { name: 'Lower (light)', slots: [S('leg_press', 2, 12, 15), S('seated_leg_curl', 2, 12, 15), S('hip_abduction', 2, 12, 15), S('seated_calf', 3, 10, 15), S('back_extension', 2, 10, 15), C('bike', 25)] },
    ],
    note: 'Machines and cables only. Lower (light) uses fewer sets so knees and heels get more recovery.',
  },
};

// ---------- Quick machine circuit ----------
// Fewer sets, mostly pin-select machines (no plates to load): about 35-45 min including cardio.
const circA = { name: 'Circuit A', slots: [S('leg_press', 2, 10, 15), S('chest_press', 2, 10, 15), S('lat_pulldown', 2, 10, 15), S('seated_leg_curl', 2, 10, 15), S('shoulder_press', 2, 10, 15), S('seated_row', 2, 10, 15), S('ab_crunch_machine', 2, 10, 15), C('elliptical', 15)] };
const circB = { name: 'Circuit B', slots: [S('leg_extension', 2, 12, 15), S('pec_deck', 2, 10, 15), S('machine_row', 2, 10, 15), S('hip_abduction', 2, 12, 15), S('dip_machine', 2, 10, 15), S('machine_curl', 2, 10, 15), S('seated_calf', 4, 10, 15), C('bike', 15)] };
const circC = { name: 'Circuit C', slots: [S('leg_press', 2, 10, 15), S('cable_chest_press', 2, 10, 15), S('close_pulldown', 2, 10, 15), S('lying_leg_curl', 2, 10, 15), S('reverse_pec_deck', 2, 12, 15), S('hip_adduction', 2, 12, 15), S('ab_crunch_machine', 2, 10, 15), C('recumbent', 15)] };
const circuitNote = 'Quick days: 2 sets each (calves 4), rest about 60-90 s, machines in order. Rotate A, B, C however many days you train.';
const CIRCUIT = {
  3: { label: '3 days: quick machine circuit A / B / C', days: [circA, circB, circC], note: circuitNote },
  4: { label: '4 days: quick machine circuit A / B / C', days: [circA, circB, circC], note: circuitNote },
  5: { label: '5 days: quick machine circuit A / B / C', days: [circA, circB, circC], note: circuitNote },
};

// Training styles. 'mixed' is the original plan (machines + dumbbells + floor work).
export const STYLES = {
  machine: { label: 'Machines first', programs: MACHINE },
  circuit: { label: 'Quick machine circuit', programs: CIRCUIT },
  mixed: { label: 'Machines + free weights', programs: PROGRAMS },
};
export const DEFAULT_STYLE = 'machine';
export const styleOf = (style) => (STYLES[style] ? style : DEFAULT_STYLE);
export const programFor = (style, days) => STYLES[styleOf(style)].programs[days] || STYLES[styleOf(style)].programs[4];

// Offered, not required: trials found no gain in muscle from planned lighter weeks (js/evidence.js).
export const DELOAD_EVERY_WEEKS = 5;
