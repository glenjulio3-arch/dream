"""Adds extra cardio options to data/exercises.json with free-exercise-db (Unlicense) pictures.
Run once from the repo root: python3 tools/add_cardio.py /path/to/free-exercise-db/dist/exercises.json
Pictures are downloaded from raw.githubusercontent.com and resized to 480 px wide like the others."""
import io, json, sys, urllib.request
from PIL import Image

FEDB = {e['id']: e for e in json.load(open(sys.argv[1]))}
RAW = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/'

# id, name, fedb id (or None), impact, equipment, note, yt search
NEW = [
    ('rower', 'Rowing machine', 'Rowing_Stationary', 'low', 'machine', 'No impact on heels. Push with the legs first; keep knees in line with the feet. If deep knee bend hurts, shorten the slide (stop the seat earlier).', 'rowing machine technique'),
    ('incline_walk', 'Treadmill incline walk', 'Walking_Treadmill', 'low', 'machine', 'Walk, don\'t run: low impact. Start at 3-6% incline and a pace you can talk at. Plantar fasciitis: stop if the heel sharpens; supportive shoes.', 'incline treadmill walk'),
    ('stair_climber', 'Stair climber', 'Stairmaster', 'low', 'machine', 'Low impact but hard work for knees: short steps, whole foot on the pedal, slow speed to start. Hold the rails lightly, don\'t lean on them.', 'stair climber technique'),
    ('arm_bike', 'Arm bike (upper-body ergometer)', None, 'low', 'machine', 'Zero load on knees and heels: good on flare-up days. Sit tall, steady circles, moderate resistance.', 'arm ergometer'),
    ('air_bike', 'Air bike (fan bike)', 'Fan_Bike', 'low', 'machine', 'Arms and legs together, no impact. The harder you push, the harder it gets: easy to overdo, so keep it conversational.', 'air bike'),
    ('swim', 'Swimming', 'Swimming_Freestyle', 'low', 'other', 'Weight-free for knees and heels. Any stroke; breaststroke kick can bother knees, so freestyle or backstroke are usually easier on them.', 'swimming technique beginner'),
    ('aqua_jog', 'Pool walking / aqua jogging', 'Aqua_Jogging', 'low', 'other', 'Running motion in water: no ground impact. Good if heels are sore.', 'aqua jogging'),
    ('outdoor_walk', 'Brisk walk (outdoors)', 'Trail_Running_Walking', 'low', 'body only', 'Brisk pace you can talk at. Flat routes and cushioned shoes are easiest on the heels; avoid long downhills if knees complain.', 'brisk walking technique'),
    ('cycling', 'Cycling (outdoors)', 'Bicycling', 'low', 'other', 'Same knee rule as the gym bike: seat high enough for a slight knee bend at the bottom.', 'bike fit saddle height'),
    ('step_mill', 'Step mill (moving stairs)', 'Step_Mill', 'high', 'machine', 'Much harder than the stair climber and more knee load. Build up to it.', 'stepmill'),
    ('treadmill_jog', 'Treadmill jog', 'Jogging_Treadmill', 'high', 'machine', 'HIGHER IMPACT: hard on plantar fasciitis and knees. Only short bouts once walking is pain-free; physio check first.', 'treadmill jogging form'),
    ('treadmill_run', 'Treadmill run', 'Running_Treadmill', 'high', 'machine', 'HIGH IMPACT: the riskiest option for heels and knees. Not recommended for now.', 'running form'),
    ('jump_rope', 'Jump rope', 'Rope_Jumping', 'high', 'other', 'HIGH IMPACT: lots of landings on the forefoot and heel. Not recommended with plantar fasciitis.', 'jump rope beginner'),
]

ex = json.load(open('data/exercises.json'))
have = {e['id'] for e in ex}
low_ids = [n[0] for n in NEW if n[3] == 'low'] + ['elliptical', 'bike', 'recumbent']
for e in ex:
    if e['kind'] == 'cardio':
        e.setdefault('impact', 'low')
        e['swaps'] = [x for x in ['elliptical', 'bike', 'recumbent', 'rower', 'incline_walk', 'arm_bike'] if x != e['id']]
for id_, name, fid, impact, equip, note, yt in NEW:
    if id_ in have:
        continue
    f = FEDB.get(fid) if fid else None
    imgs = []
    if f:
        for i, p in enumerate(f['images'][:2]):
            raw = urllib.request.urlopen(RAW + p).read()
            im = Image.open(io.BytesIO(raw)).convert('RGB')
            im = im.resize((480, round(im.height * 480 / im.width)))
            out = f'img/ex/{id_}_{i}.jpg'
            im.save(out, quality=80)
            imgs.append(out)
    steps = f['instructions'] if f else ['Sit tall facing the machine with the handles at shoulder height.', 'Turn the handles in smooth circles at a steady pace; change direction halfway if the machine allows.']
    ex.append({'id': id_, 'name': name, 'muscle': 'cardio', 'kind': 'cardio', 'inc': 0, 'yt': yt, 'note': note,
               'swaps': [x for x in ['elliptical', 'bike', 'recumbent', 'rower', 'incline_walk', 'arm_bike'] if x != id_],
               'steps': steps, 'equipment': equip, 'imgs': imgs, 'fedb': fid or '', 'impact': impact})
json.dump(ex, open('data/exercises.json', 'w'), ensure_ascii=False, indent=0)
print(len(ex), 'exercises')
