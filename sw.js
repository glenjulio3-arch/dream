// Offline cache. Bump VERSION whenever any file changes so phones pick up the update.
const VERSION = 'dream-v30';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css', 'fonts/chakra-petch-600.woff2',
  'js/app.js', 'js/backup.js', 'js/barcode.js', 'js/calc.js', 'js/data.js', 'js/food.js', 'js/guides.js',
  'js/more.js', 'js/program.js', 'js/progress.js', 'js/store.js', 'js/targets.js', 'js/train.js', 'js/ui.js', 'js/tunecore.js', 'js/tune.js', 'js/evidence.js',
  'js/feedback.js', 'js/flags.js', 'js/filling.js', 'js/rpg.js', 'js/rpgcore.js', 'js/gear.js', 'js/gearui.js', 'js/theme.js', 'js/colors.js', 'js/goal.js', 'js/goalcore.js', 'js/cardio.js', 'js/cardiocore.js',
  'js/photos.js', 'js/mealphotos.js', 'js/pphotos.js', 'js/pdf.js', 'js/review.js', 'js/reviewcore.js', 'js/gymcore.js', 'js/gymtools.js', 'js/reminders.js', 'js/diary.js', 'js/diarycore.js', 'js/appupdate.js',
  'js/recovery.js', 'js/daycore.js', 'js/foodcheck.js', 'js/accuracy.js', 'js/usual.js', 'js/myfoods.js', 'js/resttimer.js', 'js/plancore.js', 'js/week.js', 'js/fitscore.js', 'js/fits.js', 'js/recipecore.js', 'js/build.js', 'js/backupcore.js', 'js/autobackup.js',
  'data/foods.json', 'data/foods-menus.json', 'data/retired.json', 'data/foods-chains.json', 'data/foods-tkpi.json', 'data/foods-usda.json', 'data/foods-packaged.json', 'data/exercises.json',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/sc-log.png', 'icons/sc-workout.png', 'icons/sc-weight.png',
  "img/ex/none.svg",
  "img/gym/ab_crunch_machine.jpg",
  "img/gym/dip_machine.jpg",
  "img/gym/glute_trainer.jpg",
  "img/gym/iso_row.jpg",
  "img/gym/multi_press.jpg",
  "img/gym/pec_fly_rear_delt.jpg",
  "img/ex/ab_crunch_machine_0.jpg",
  "img/ex/ab_crunch_machine_1.jpg",
  "img/ex/back_extension_0.jpg",
  "img/ex/back_extension_1.jpg",
  "img/ex/cable_crunch_0.jpg",
  "img/ex/cable_crunch_1.jpg",
  "img/ex/cable_curl_0.jpg",
  "img/ex/cable_curl_1.jpg",
  "img/ex/cable_fly_0.jpg",
  "img/ex/cable_fly_1.jpg",
  "img/ex/cable_kickback_0.jpg",
  "img/ex/cable_kickback_1.jpg",
  "img/ex/dip_machine_0.jpg",
  "img/ex/dip_machine_1.jpg",
  "img/ex/high_row_0.jpg",
  "img/ex/high_row_1.jpg",
  "img/ex/hip_abduction_0.jpg",
  "img/ex/hip_abduction_1.jpg",
  "img/ex/hip_adduction_0.jpg",
  "img/ex/hip_adduction_1.jpg",
  "img/ex/iso_row_0.jpg",
  "img/ex/iso_row_1.jpg",
  "img/ex/lever_incline_press_0.jpg",
  "img/ex/lever_incline_press_1.jpg",
  "img/ex/lever_shoulder_press_0.jpg",
  "img/ex/lever_shoulder_press_1.jpg",
  "img/ex/machine_tri_ext_0.jpg",
  "img/ex/machine_tri_ext_1.jpg",
  "img/ex/smith_incline_0.jpg",
  "img/ex/smith_incline_1.jpg",
  "img/ex/smith_rdl_0.jpg",
  "img/ex/smith_rdl_1.jpg",
  "img/ex/cycling_0.jpg",
  "img/ex/cycling_1.jpg",
  "img/ex/incline_walk_0.jpg",
  "img/ex/incline_walk_1.jpg",
  "img/ex/jump_rope_0.jpg",
  "img/ex/jump_rope_1.jpg",
  "img/ex/outdoor_walk_0.jpg",
  "img/ex/outdoor_walk_1.jpg",
  "img/ex/rower_0.jpg",
  "img/ex/rower_1.jpg",
  "img/ex/stair_climber_0.jpg",
  "img/ex/stair_climber_1.jpg",
  "img/ex/step_mill_0.jpg",
  "img/ex/step_mill_1.jpg",
  "img/ex/treadmill_jog_0.jpg",
  "img/ex/treadmill_jog_1.jpg",
  "img/ex/treadmill_run_0.jpg",
  "img/ex/treadmill_run_1.jpg",
  "img/ex/bike_0.jpg",
  "img/ex/bike_1.jpg",
  "img/ex/cable_chest_press_0.jpg",
  "img/ex/cable_chest_press_1.jpg",
  "img/ex/cable_lateral_0.jpg",
  "img/ex/cable_lateral_1.jpg",
  "img/ex/chest_press_0.jpg",
  "img/ex/chest_press_1.jpg",
  "img/ex/close_pulldown_0.jpg",
  "img/ex/close_pulldown_1.jpg",
  "img/ex/db_bench_0.jpg",
  "img/ex/db_bench_1.jpg",
  "img/ex/db_curl_0.jpg",
  "img/ex/db_curl_1.jpg",
  "img/ex/db_row_0.jpg",
  "img/ex/db_row_1.jpg",
  "img/ex/db_shoulder_press_0.jpg",
  "img/ex/db_shoulder_press_1.jpg",
  "img/ex/dead_bug_0.jpg",
  "img/ex/dead_bug_1.jpg",
  "img/ex/elliptical_0.jpg",
  "img/ex/elliptical_1.jpg",
  "img/ex/face_pull_0.jpg",
  "img/ex/face_pull_1.jpg",
  "img/ex/glute_bridge_0.jpg",
  "img/ex/glute_bridge_1.jpg",
  "img/ex/goblet_squat_0.jpg",
  "img/ex/goblet_squat_1.jpg",
  "img/ex/hammer_curl_0.jpg",
  "img/ex/hammer_curl_1.jpg",
  "img/ex/heel_raise_towel_0.jpg",
  "img/ex/heel_raise_towel_1.jpg",
  "img/ex/hip_thrust_0.jpg",
  "img/ex/hip_thrust_1.jpg",
  "img/ex/incline_db_0.jpg",
  "img/ex/incline_db_1.jpg",
  "img/ex/lat_pulldown_0.jpg",
  "img/ex/lat_pulldown_1.jpg",
  "img/ex/lateral_raise_0.jpg",
  "img/ex/lateral_raise_1.jpg",
  "img/ex/leg_extension_0.jpg",
  "img/ex/leg_extension_1.jpg",
  "img/ex/leg_press_0.jpg",
  "img/ex/leg_press_1.jpg",
  "img/ex/leg_press_calf_0.jpg",
  "img/ex/leg_press_calf_1.jpg",
  "img/ex/lying_leg_curl_0.jpg",
  "img/ex/lying_leg_curl_1.jpg",
  "img/ex/machine_curl_0.jpg",
  "img/ex/machine_curl_1.jpg",
  "img/ex/machine_row_0.jpg",
  "img/ex/machine_row_1.jpg",
  "img/ex/overhead_ext_0.jpg",
  "img/ex/overhead_ext_1.jpg",
  "img/ex/pallof_0.jpg",
  "img/ex/pallof_1.jpg",
  "img/ex/pec_deck_0.jpg",
  "img/ex/pec_deck_1.jpg",
  "img/ex/plank_0.jpg",
  "img/ex/plank_1.jpg",
  "img/ex/pull_through_0.jpg",
  "img/ex/pull_through_1.jpg",
  "img/ex/pushdown_0.jpg",
  "img/ex/pushdown_1.jpg",
  "img/ex/rdl_0.jpg",
  "img/ex/rdl_1.jpg",
  "img/ex/recumbent_0.jpg",
  "img/ex/recumbent_1.jpg",
  "img/ex/reverse_pec_deck_0.jpg",
  "img/ex/reverse_pec_deck_1.jpg",
  "img/ex/seated_calf_0.jpg",
  "img/ex/seated_calf_1.jpg",
  "img/ex/seated_leg_curl_0.jpg",
  "img/ex/seated_leg_curl_1.jpg",
  "img/ex/seated_row_0.jpg",
  "img/ex/seated_row_1.jpg",
  "img/ex/shoulder_press_0.jpg",
  "img/ex/shoulder_press_1.jpg",
  "img/ex/split_squat_0.jpg",
  "img/ex/split_squat_1.jpg",
  "img/ex/standing_calf_0.jpg",
  "img/ex/standing_calf_1.jpg",
  "img/ex/walking_lunge_0.jpg",
  "img/ex/walking_lunge_1.jpg",
];

self.addEventListener('install', (e) => {
  // no-cache: ask the server about every file, so an old copy in the browser's HTTP cache never lands in the new version.
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== 'dream-status').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // barcode lookups and YouTube go to the network
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match('index.html')))
  );
});

// ---------- push reminders (sent by .github/workflows/reminders.yml) ----------
// The page keeps a tiny status in the 'dream-status' cache so a reminder can say "already done".
const localDay = () => { const d = new Date(); const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
async function savedStatus() {
  try {
    const r = await (await caches.open('dream-status')).match('status.json');
    return r ? await r.json() : null;
  } catch { return null; }
}

self.addEventListener('push', (e) => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch { p = { title: 'Reminder', body: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    const saved = await savedStatus();
    const s = saved?.date === localDay() ? saved : null;
    const resting = p.k === 'train' && saved?.rest?.includes(localDay()); // rest days from the diary, known in advance
    let { title = 'Dream Fit', body = '' } = p;
    let silent = false;
    const done = s && ((['breakfast', 'lunch', 'dinner'].includes(p.k) && s.meals.includes(p.k)) || (p.k === 'weigh' && s.weighed) || (p.k === 'train' && s.trained));
    if (resting) {
      silent = true;
      body = 'Rest day in your diary: no training today.';
    } else if (done) {
      silent = true;
      body = p.k === 'weigh' ? 'Already weighed today ✓' : p.k === 'train' ? 'Already trained today ✓' : `${title} logged ✓ · ${s.kcal} kcal, ${s.protein} g protein so far today`;
    }
    await self.registration.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'dream-' + (p.k || 'msg'), silent, data: { url: p.url || './' } });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) if (w.url.startsWith(self.registration.scope)) { await w.focus(); return w.navigate(url); }
    return clients.openWindow(url);
  })());
});
