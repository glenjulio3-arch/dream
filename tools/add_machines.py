"""Adds machine and cable exercises (Glen prefers machines over floor/free-weight work) to data/exercises.json,
with free-exercise-db (Unlicense) pictures. Also marks timed holds (plank) and adds machine options to swap lists.
Run once from the repo root: python3 tools/add_machines.py /path/to/free-exercise-db/dist/exercises.json
Key points / mistakes are common, widely taught cues written for the app (not individually sourced)."""
import io, json, sys, urllib.request
from PIL import Image

FEDB = {e['id']: e for e in json.load(open(sys.argv[1]))}
RAW = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/'

# id, name, fedb id, muscle, kind, equipment, inc kg, note, yt search, swaps, keys, mistakes
NEW = [
 ('ab_crunch_machine', 'Ab crunch machine', 'Ab_Crunch_Machine', 'core', 'core', 'machine', 2.5,
  'Machine swap for planks and floor work. Curl the ribs toward the hips; move slowly.', 'ab crunch machine',
  ['cable_crunch', 'pallof', 'back_extension'],
  ['Adjust the seat so the pads sit on your chest or shoulders', 'Breathe out and curl the ribs down toward the hips', 'Return slowly until the weight stack nearly touches'],
  ['Pulling with the arms instead of the stomach', 'Letting the weights slam down', 'Going so heavy the hips do the work']),
 ('cable_crunch', 'Kneeling cable crunch', 'Cable_Crunch', 'core', 'core', 'cable', 2.5,
  'Kneel on a mat (a folded mat helps sore knees). If kneeling bothers the knees, use the ab crunch machine.', 'kneeling cable crunch',
  ['ab_crunch_machine', 'pallof'],
  ['Rope beside your head, hips stay still', 'Round the back: elbows toward the thighs', 'Pause, then come up slowly'],
  ['Sitting back on the heels (hips doing the work)', 'Pulling the rope with the arms', 'Jerking the weight']),
 ('back_extension', 'Back extension (45° bench)', 'Hyperextensions_Back_Extensions', 'core', 'core', 'machine', 2.5,
  'Lower back and glutes. Start with body weight, small range; add a plate later.', 'back extension 45 degree',
  ['ab_crunch_machine', 'pull_through'],
  ['Pad just below the hip bones so you can bend at the hips', 'Hinge down with a flat back, rise until body is a straight line', 'Squeeze the glutes at the top'],
  ['Swinging up past straight (over-arching)', 'Rounding hard at the bottom with weight', 'Going fast']),
 ('hip_abduction', 'Hip abduction machine (outer thigh)', 'Thigh_Abductor', 'glutes', 'lower', 'machine', 5,
  'Glute work with no knee bending under load: knee and heel friendly.', 'hip abduction machine glutes',
  ['cable_kickback', 'glute_bridge', 'hip_adduction'],
  ['Sit tall, back on the pad, pads on the outside of the knees', 'Push the knees out and pause', 'Let them come back slowly'],
  ['Bouncing the weight', 'Leaning back and forth to move it', 'Letting the stack slam between reps']),
 ('hip_adduction', 'Hip adduction machine (inner thigh)', 'Thigh_Adductor', 'glutes', 'lower', 'machine', 5,
  'Inner thigh. Knee friendly. Start with a modest stretch at the open position.', 'hip adduction machine',
  ['hip_abduction', 'cable_kickback'],
  ['Pads on the inside of the knees', 'Squeeze the legs together and pause', 'Open slowly to a comfortable stretch'],
  ['Setting the start position too wide (groin strain)', 'Using momentum', 'Rushing the return']),
 ('cable_kickback', 'Cable glute kickback', 'One-Legged_Cable_Kickback', 'glutes', 'lower', 'cable', 2.5,
  'Glutes without loading the knee. Ankle strap on the low cable.', 'cable glute kickback',
  ['hip_abduction', 'glute_bridge', 'hip_thrust'],
  ['Hold the frame, slight lean forward, brace the stomach', 'Push the leg back by squeezing the glute', 'Small range, pause at the back'],
  ['Arching the lower back to kick higher', 'Swinging the leg', 'Turning the hips open']),
 ('dip_machine', 'Seated dip machine', 'Dip_Machine', 'triceps', 'upper', 'machine', 5,
  'Triceps and chest with your body supported. Easier on shoulders than bar dips.', 'seated dip machine',
  ['pushdown', 'machine_tri_ext', 'overhead_ext'],
  ['Sit tall, shoulders down away from the ears', 'Push the handles down until arms are nearly straight', 'Come up only as high as shoulders feel comfortable'],
  ['Shrugging shoulders up at the top', 'Elbows flaring wide', 'Locking the elbows hard']),
 ('machine_tri_ext', 'Machine triceps extension', 'Machine_Triceps_Extension', 'triceps', 'upper', 'machine', 2.5,
  'Triceps isolation on a machine.', 'machine triceps extension',
  ['pushdown', 'dip_machine', 'overhead_ext'],
  ['Elbows on the pad, lined up with the pivot', 'Straighten the arms fully, squeeze', 'Return slowly'],
  ['Elbows lifting off the pad', 'Using body swing', 'Cutting the range short']),
 ('smith_incline', 'Smith machine incline press', 'Smith_Machine_Incline_Bench_Press', 'chest', 'upper', 'machine', 2.5,
  'Upper chest on a guided bar: no balancing needed. Set the safety stops first.', 'smith machine incline press',
  ['lever_incline_press', 'incline_db', 'chest_press'],
  ['Bench at a low incline (about 30°)', 'Set safeties just above chest height', 'Lower to the upper chest, elbows about 45° from the body', 'Twist the bar to unhook and re-hook'],
  ['Bench too steep (turns into a shoulder press)', 'Bouncing the bar off the chest', 'Forgetting the safety stops']),
 ('lever_incline_press', 'Plate-loaded incline press', 'Leverage_Incline_Chest_Press', 'chest', 'upper', 'machine', 2.5,
  'Plate-loaded machine (often Hammer Strength style). Each arm moves on its own path.', 'plate loaded incline chest press',
  ['smith_incline', 'incline_db', 'chest_press'],
  ['Seat so the handles line up with the upper chest', 'Shoulder blades back and down', 'Press up and slightly in, lower slowly'],
  ['Seat too low or high (shoulder strain)', 'Arching off the seat', 'Dropping the weight on the way down']),
 ('iso_row', 'Plate-loaded row', 'Leverage_Iso_Row', 'back', 'upper', 'machine', 2.5,
  'Chest-supported row on a plate-loaded machine. Back stays safe.', 'plate loaded iso row',
  ['machine_row', 'seated_row', 'high_row'],
  ['Chest on the pad the whole time', 'Pull elbows back past the body', 'Squeeze the shoulder blades, return slowly'],
  ['Lifting the chest off the pad to yank', 'Shrugging up', 'Short, jerky reps']),
 ('high_row', 'Plate-loaded high row', 'Leverage_High_Row', 'back', 'upper', 'machine', 2.5,
  'Pulls from above, like a pulldown on a machine path. Good lat pulldown swap.', 'plate loaded high row',
  ['lat_pulldown', 'close_pulldown', 'iso_row'],
  ['Thighs under the pads, chest up', 'Pull elbows down and back toward the hips', 'Let arms reach up fully between reps'],
  ['Leaning way back', 'Pulling with the hands, not the elbows', 'Letting the weight yank the shoulders up']),
 ('lever_shoulder_press', 'Plate-loaded shoulder press', 'Leverage_Shoulder_Press', 'shoulders', 'upper', 'machine', 2.5,
  'Plate-loaded version of the shoulder press machine.', 'plate loaded shoulder press',
  ['shoulder_press', 'db_shoulder_press'],
  ['Handles start about chin to shoulder height', 'Back flat on the pad', 'Press up without fully locking, lower slowly'],
  ['Arching the lower back off the pad', 'Starting too low (shoulder pinch)', 'Bouncing at the bottom']),
 ('cable_fly', 'Cable fly (crossover)', 'Cable_Crossover', 'chest', 'upper', 'cable', 2.5,
  'Chest fly on the cable towers. Swap for the pec deck if it is busy.', 'cable crossover fly',
  ['pec_deck', 'cable_chest_press'],
  ['Handles at shoulder height or above, small step forward', 'Soft bend in the elbows, keep it fixed', 'Bring hands together in a hugging arc, open slowly'],
  ['Turning it into a press by bending the elbows', 'Going too heavy and losing the arc', 'Opening so far it strains the shoulder']),
 ('cable_curl', 'Cable curl', 'Standing_Biceps_Cable_Curl', 'biceps', 'upper', 'cable', 2.5,
  'Biceps with steady cable tension. Straight bar or EZ bar on the low pulley.', 'cable biceps curl',
  ['machine_curl', 'db_curl', 'hammer_curl'],
  ['Elbows pinned at your sides', 'Curl up, squeeze, lower slowly', 'Stand tall'],
  ['Swinging the body', 'Elbows drifting forward', 'Dropping the bar fast']),
 ('smith_rdl', 'Smith machine Romanian deadlift (light)', 'Smith_Machine_Stiff-Legged_Deadlift', 'hamstrings', 'lower', 'machine', 2.5,
  'Hip hinge on a guided bar. Keep it light and stop at a hamstring stretch.', 'smith machine romanian deadlift',
  ['rdl', 'seated_leg_curl', 'back_extension'],
  ['Soft knees, push the hips back', 'Bar slides close to the legs', 'Back flat; stop when hamstrings feel a strong stretch'],
  ['Rounding the back to go lower', 'Squatting the weight', 'Standing too far from the bar']),
]

ex = json.load(open('data/exercises.json'))
have = {e['id'] for e in ex}
for (id_, name, fid, muscle, kind, equip, inc, note, yt, swaps, keys, mistakes) in NEW:
    if id_ in have:
        continue
    f = FEDB[fid]
    imgs = []
    for i, p in enumerate(f['images'][:2]):
        raw = urllib.request.urlopen(RAW + p).read()
        im = Image.open(io.BytesIO(raw)).convert('RGB')
        im = im.resize((480, round(im.height * 480 / im.width)))
        out = f'img/ex/{id_}_{i}.jpg'
        im.save(out, quality=80)
        imgs.append(out)
    ex.append({'id': id_, 'name': name, 'muscle': muscle, 'kind': kind, 'inc': inc, 'yt': yt, 'note': note,
               'swaps': swaps, 'steps': f['instructions'], 'equipment': equip, 'imgs': imgs, 'fedb': fid,
               'keys': keys, 'mistakes': mistakes})

# Machine options in the swap lists of existing exercises (machines first).
MORE_SWAPS = {
    'plank': ['ab_crunch_machine', 'cable_crunch'], 'dead_bug': ['ab_crunch_machine', 'cable_crunch'],
    'pallof': ['ab_crunch_machine', 'cable_crunch'],
    'glute_bridge': ['hip_abduction', 'cable_kickback'], 'hip_thrust': ['hip_abduction', 'cable_kickback'],
    'pull_through': ['back_extension', 'smith_rdl'], 'rdl': ['smith_rdl', 'back_extension'],
    'goblet_squat': ['leg_press'], 'split_squat': ['leg_press'], 'walking_lunge': ['leg_press', 'hip_abduction'],
    'heel_raise_towel': ['seated_calf', 'leg_press_calf'],
    'chest_press': ['smith_incline'], 'db_bench': ['chest_press', 'cable_chest_press'],
    'incline_db': ['lever_incline_press', 'smith_incline'], 'pec_deck': ['cable_fly'],
    'seated_row': ['iso_row'], 'machine_row': ['iso_row'], 'db_row': ['machine_row', 'iso_row'],
    'lat_pulldown': ['high_row'], 'close_pulldown': ['high_row'],
    'shoulder_press': ['lever_shoulder_press'], 'db_shoulder_press': ['shoulder_press', 'lever_shoulder_press'],
    'lateral_raise': ['cable_lateral'], 'db_curl': ['machine_curl', 'cable_curl'], 'hammer_curl': ['machine_curl', 'cable_curl'],
    'machine_curl': ['cable_curl'], 'pushdown': ['dip_machine', 'machine_tri_ext'], 'overhead_ext': ['machine_tri_ext', 'dip_machine'],
}
for e in ex:
    for s in MORE_SWAPS.get(e['id'], []):
        if s not in e['swaps']:
            e['swaps'].append(s)
    if e['id'] == 'plank':
        e['timed'] = True
        e['note'] = 'Timed hold: log seconds, no weight. Straight line head to heel; stop before form breaks.'
json.dump(ex, open('data/exercises.json', 'w'), ensure_ascii=False, indent=0)
print(len(ex), 'exercises')
