// Workout templates (research doc, step 1). Starts deliberately light: 2-3 sets, 2-3 reps in reserve.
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
      { name: 'Full body A', slots: [S('leg_press', 3, 10, 15), S('chest_press', 3, 8, 12), S('seated_row', 3, 8, 12), S('seated_leg_curl', 2, 10, 15), S('lateral_raise', 2, 12, 15), S('plank', 2, 20, 40), C('elliptical', 20)] },
      { name: 'Full body B', slots: [S('hip_thrust', 3, 8, 12), S('lat_pulldown', 3, 8, 12), S('shoulder_press', 2, 8, 12), S('leg_extension', 2, 12, 15), S('pushdown', 2, 10, 15), S('db_curl', 2, 10, 15), S('heel_raise_towel', 3, 8, 12), C('bike', 20)] },
    ],
    note: 'Alternate A and B: A/B/A one week, B/A/B the next.',
  },
  4: { label: '4 days: upper / lower (default)', days: [upperA, lowerA, upperB, lowerB], note: 'Cardio: 2-3 x 20-30 min elliptical or bike.' },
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

export const DELOAD_EVERY_WEEKS = 5; // research doc: deload every 4-6 weeks
