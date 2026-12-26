import { get, update, requestPersistence, hasUndoRestore } from './store.js';
import { ymd } from './calc.js';
import { esc, field, delegate, toast, buzz, sheet } from './ui.js';
import { photoStats } from './photos.js';
import { sizeText } from './backupcore.js';
import { snapshots, restoreSnapshot, fileSupported, autoFile, chooseAutoFile, writeNow, stopAutoFile } from './autobackup.js';
import { shareBackup, downloadBackup, importBackup, undoLastRestore } from './backup.js';
import { appVersion, checkUpdate, updateActions } from './appupdate.js';
import { targetsCard, targetsActions } from './progress.js';

const ACT = [[1.2, 'Sitting all day, no workouts'], [1.375, 'Sitting all day + gym 3-5×/week'], [1.55, 'On your feet a lot + gym'], [1.725, 'Physical job + hard training']];

export function profileForm(p = {}) {
  return `
  <div class="grid2">
    ${field('Sex (for the formula)', `<select name="sex"><option value="m" ${p.sex !== 'f' ? 'selected' : ''}>Male</option><option value="f" ${p.sex === 'f' ? 'selected' : ''}>Female</option></select>`)}
    ${field('Age', `<input name="age" type="number" inputmode="numeric" value="${p.age ?? ''}" required>`)}
    ${field('Height cm', `<input name="heightCm" type="number" inputmode="decimal" value="${p.heightCm ?? ''}" required>`)}
    ${p.startKg == null ? field('Weight now kg', '<input name="startKg" type="number" inputmode="decimal" step="0.1" required>') : ''}
    ${field('Goal weight kg', `<input name="goalKg" type="number" inputmode="decimal" step="0.1" value="${p.goalKg ?? ''}" required>`)}
    ${field('Goal body fat %', `<input name="goalBf" type="number" inputmode="decimal" value="${p.goalBf ?? ''}">`, 'For reference only')}
  </div>
  ${field('Activity', `<select name="activity">${ACT.map(([v, l]) => `<option value="${v}" ${(p.activity ?? 1.375) === v ? 'selected' : ''}>${v} · ${l}</option>`).join('')}</select>`, 'Count your whole day, not just the gym. Unsure? Pick the lower one: the 2-week check-in corrects it from your real weight trend.')}
  ${field('Weight loss per week (% of body weight)', `<input name="ratePct" type="number" inputmode="decimal" step="0.1" min="0" max="1" value="${p.ratePct ?? 0.7}">`, 'Default 0.7%. Capped at 1% to protect muscle.')}
  <div class="grid2">
    ${field('Protein minimum g/day', `<input name="proteinMin" type="number" inputmode="numeric" value="${p.proteinMin ?? ''}" placeholder="auto: 1.6 g × goal kg">`)}
    ${field('Resting heart rate', `<input name="restHr" type="number" inputmode="numeric" min="35" max="110" value="${p.restHr ?? ''}" placeholder="optional">`, 'Count for 60 s right after waking, before getting up. Makes cardio targets personal.')}
  </div>`;
}

export function readProfile(form, old = {}) {
  const fd = new FormData(form);
  const num = (k) => (fd.get(k) === '' || fd.get(k) == null ? null : parseFloat(fd.get(k)));
  const p = {
    ...old,
    sex: fd.get('sex'), age: num('age'), heightCm: num('heightCm'), goalKg: num('goalKg'), goalBf: num('goalBf'),
    activity: num('activity'), ratePct: Math.min(Math.max(num('ratePct') ?? 0.7, 0), 1),
  };
  if (fd.has('startKg')) p.startKg = num('startKg');
  const rh = num('restHr');
  p.restHr = rh >= 35 && rh <= 110 ? Math.round(rh) : null;
  p.proteinMin = num('proteinMin') ?? Math.max(Math.round(1.6 * p.goalKg), 0);
  if (!(p.age > 10 && p.heightCm > 100 && p.goalKg > 30 && (p.startKg ?? 1) > 30)) return null;
  return p;
}

export function renderOnboarding() {
  const html = `<div class="onboard">
    <h1>Welcome 👋</h1>
    <p>Set up your targets. Everything stays on this phone. You can change these later in <b>More</b>.</p>
    <form class="card" id="pf">${profileForm()}
    ${field('Training days per week', '<select name="days"><option>3</option><option selected>4</option><option>5</option></select>')}
    <button class="btn primary" type="submit">Start</button></form>
    <p class="small muted">This app is a personal tracker, not medical advice. Your physio's advice comes first.</p>
    <p class="small"><a href="#" data-act="restore">Restore from a backup file instead</a></p>
    <input type="file" accept="application/json,.json" class="hidden" id="restore">
  </div>`;
  const mount = (root) => {
    root.querySelector('#pf').onsubmit = (e) => {
      e.preventDefault();
      const p = readProfile(e.target);
      if (!p) return toast('Please fill in age, height, weight and goal.');
      p.startDate = ymd();
      const days = +new FormData(e.target).get('days');
      update((s) => {
        s.profile = p;
        s.weights = [{ date: ymd(), v: p.startKg }];
        s.program.days = days;
      });
      requestPersistence();
      location.hash = '#/today';
    };
    const fi = root.querySelector('#restore');
    fi.onchange = () => fi.files[0] && importBackup(fi.files[0]);
    delegate(root, { restore: () => fi.click() });
  };
  return { html, mount };
}

function autoCard() {
  const f = autoFile();
  const when = (x) => new Date(x).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const file = !fileSupported() ? '<p class="small muted">This browser can\'t write to a file by itself, so keep using "Back up now" once a week.</p>'
    : !f ? '<p class="small">Pick a file once and the app rewrites it about once a day, photos included. Chrome may ask you to allow it again now and then.</p><button class="btn sm" data-act="autopick">Choose a backup file…</button><p class="small muted" style="margin-top:8px">If the file stays on this phone, it doesn\'t help when the phone is lost. Keep sending a copy to Drive too.</p>'
      : `<p class="small"><b>${esc(f.name)}</b> · last written: ${f.last ? when(f.last) : 'never'}${f.error ? `<br>⚠️ Last problem: ${esc(f.error)}` : ''}${f.allowed ? '' : '<br>Chrome wants your OK again: tap Save now.'}</p><div class="row gap wrap"><button class="btn sm primary" data-act="autonow">Save now</button><button class="btn sm" data-act="autopick">Other file…</button><button class="btn sm ghost" data-act="autostop">Stop</button></div>`;
  return `<section class="card"><h2>Automatic backup</h2>
    <p class="small">The app keeps a copy of your data for each of the last 7 days on this phone, for when something gets deleted or damaged by mistake.</p>
    <button class="btn sm" data-act="copies">Go back to a daily copy…</button>
    <h3 style="margin-top:14px">Backup file</h3>${file}
  </section>`;
}

export function renderMore(_p, rerender) {
  const st = get();
  const html = `<header class="top"><h1>More</h1></header>
  <a class="card cta" href="#/reminders"><span>🔔 Reminders</span><span>›</span></a>
  <section class="card"><h2>Backup</h2>
    <p class="small">Your data lives only on this phone. Clearing Chrome's site data or losing the phone erases it, so keep a copy somewhere else (e.g. Google Drive).</p>
    <p class="small" id="bphotos">One tap saves everything in one file: app data, meal photos and progress photos.</p>
    <p class="small muted">Last backup: ${st.lastBackup ? new Date(st.lastBackup).toLocaleString('en-GB') : 'never'}</p>
    <div class="row gap wrap"><button class="btn primary" data-act="share">Back up now (share)</button><button class="btn" data-act="download">Download file</button><button class="btn ghost" data-act="restore">Restore…</button>${hasUndoRestore() ? '<button class="btn ghost" data-act="undorestore">Undo last restore</button>' : ''}</div>
    <input type="file" accept="application/json,.json" class="hidden" id="restore">
    <p class="small muted" id="persist">Checking storage protection…</p>
  </section>
  ${autoCard()}
  <section class="card"><h2>Game layer</h2>
    <p class="small muted">Levels, missions and week streaks on the Today screen. ${st.rpg?.off ? 'Hidden right now.' : ''}</p>
    <div class="row gap wrap"><button class="btn sm ${st.rpg?.off ? 'primary' : 'ghost'}" data-act="rpg">${st.rpg?.off ? 'Show game layer' : 'Hide game layer'}</button><a class="btn sm" href="#/theme">Theme &amp; pictures</a></div>
    <p class="small muted" style="margin:12px 0 4px">Look</p>
    <div class="chips">${[['plain', 'Plain'], ['subtle', 'Subtle'], ['full', 'Full']].map(([k, l]) => `<button class="chip ${(st.skin || 'subtle') === k ? 'on' : ''}" data-act="skin" data-k="${k}">${l}</button>`).join('')}</div>
    <div class="row gap wrap" style="margin-top:8px"><button class="btn sm ${st.haptics === false ? 'ghost' : 'primary'}" data-act="haptics">Vibration: ${st.haptics === false ? 'off' : 'on'}</button><button class="btn sm ghost" data-act="buzztest">Test vibration</button></div>
  </section>
  ${targetsCard({ full: false })}
  <section class="card"><h2>Profile &amp; targets</h2><form id="pf">${profileForm(st.profile)}<button class="btn primary" type="submit">Save</button></form></section>
  <section class="card"><h2>App version</h2>
    <p class="small muted" id="appver">Checking…</p>
    <div class="row gap"><button class="btn sm" data-act="checkupdate">Check for updates</button></div>
  </section>
  <section class="card"><h2>About &amp; sources</h2>
    <ul class="small sources">
      <li>Calories: Mifflin-St Jeor equation (Mifflin 1990), activity factor, 7,700 kcal per kg (estimate). Checked against your own trend every 2 weeks (first after 3), at most ±150 kcal at a time, using fully logged days only.</li>
      <li>Loss rate default 0.7%/week, cap 1% (Garthe 2011). Protein from 1.6 g/kg of goal weight (Morton 2018).</li>
      <li>Foods: dishes tagged "TKPI" use Tabel Komposisi Pangan Indonesia 2017 values (Kemenkes RI). Dishes tagged "est." are typical-recipe estimates: treat them as rough. Household portion grams are estimates you can edit; weigh yours under Food › My foods › Usual foods.</li>
      <li>The "realistically" calorie range is a rough guide, not a measurement: it assumes ±20% for estimated foods, ±10% for official tables, ±5% for labels, and ±15% for portions that weren't weighed.</li>
      <li>Barcodes: Open Food Facts (data © Open Food Facts contributors, ODbL). Scanned products are saved on this phone. The packaged food list is an extract of the same database (products sold in Indonesia, December 2026, <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">ODbL</a>): volunteers type those labels in, so check yours.</li>
      <li>Maintenance weeks: studies find about the same fat loss with or without diet breaks (Poon 2025, 12 trials), with less hunger in one of them (Peos 2021). They are there to make a long diet easier.</li>
      <li>Exercise pictures and steps: free-exercise-db (Unlicense, public domain).</li>
      <li>Game layer: XP for logging, protein, workouts and new bests; weekly streaks with shields; no penalties and no reward for eating less. Inspired by habit-RPG apps such as Habitica, and by research showing broken streaks demotivate (Silverman &amp; Barasch, Journal of Consumer Research).</li>
      <li>Food feedback: fixed rules on your own targets (protein minimum, ±10% calories, resting-energy floor, fat share, sweet drinks). No AI.</li>
      <li>Training: double progression, a lighter week after 5 trained weeks, and lighter weights after time off (10% after 2 weeks, 20% after 4: a common rule of thumb, not a study result). Not medical advice; follow your physio.</li>
    </ul>
  </section>`;
  const mount = (root) => {
    const fi = root.querySelector('#restore');
    fi.onchange = () => fi.files[0] && importBackup(fi.files[0]);
    root.querySelector('#pf').onsubmit = (e) => {
      e.preventDefault();
      const p = readProfile(e.target, st.profile);
      if (!p) return toast('Check age, height and goal.');
      update((s) => { s.profile = p; });
      toast('Saved.'); rerender();
    };
    photoStats().then((p) => {
      const el = root.querySelector('#bphotos');
      if (el && p) el.textContent = `One tap saves everything in one file: app data, ${p.meal} meal photo${p.meal === 1 ? '' : 's'} and ${p.progress} progress photo${p.progress === 1 ? '' : 's'}${p.bytes ? ` (about ${sizeText(p.bytes * 1.34)})` : ''}.`;
    });
    requestPersistence().then((r) => {
      const el = root.querySelector('#persist');
      if (el) el.textContent = r === 'granted' ? '✓ Storage protected: Chrome won\'t clear it to free space.' : 'Storage not protected yet. Install the app to the home screen (Chrome menu › Add to Home screen / Install app) to help Chrome keep it.';
    });
    const ver = root.querySelector('#appver');
    appVersion().then((v) => { ver.textContent = v ? `Installed: ${v}` : 'Not installed for offline use yet.'; });
    delegate(root, {
      ...updateActions,
      checkupdate: async (b) => {
        b.disabled = true;
        const r = await checkUpdate();
        b.disabled = false;
        if (r === 'ready') { b.textContent = 'Reload to update'; b.dataset.act = 'applyupdate'; return; }
        toast({ installing: 'Downloading the update. A Reload button appears when it is ready.', latest: 'You have the latest version.', offline: 'Could not check. Are you online?', unsupported: 'Updates are not available in this browser.' }[r]);
      },
      share: async () => { await shareBackup(); rerender(); },
      download: async () => { await downloadBackup(); rerender(); },
      autopick: async () => { await chooseAutoFile(); rerender(); },
      autonow: async () => { await writeNow(); rerender(); },
      autostop: async () => { if (!confirm('Stop writing the backup file automatically? The file itself stays where it is.')) return; await stopAutoFile(); rerender(); },
      copies: async () => {
        const list = await snapshots();
        sheet(`<h2>Daily copies</h2><p class="small muted">One per day you open the app, last 7 kept, on this phone only. App data without photos (photos are not touched by going back).</p>${list.length ? list.map((x) => `<button class="btn block" style="margin-bottom:8px" data-act="use" data-d="${esc(x.date)}">${esc(new Date(x.at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))} · ${x.foodDays} food days, ${x.workouts} workouts</button>`).join('') : '<p>No copies yet. The first one is saved when you leave the app.</p>'}`,
          (el) => delegate(el, { use: (b) => restoreSnapshot(b.dataset.d) }));
      },
      restore: () => fi.click(),
      undorestore: () => undoLastRestore(),
      rpg: () => { update((s) => { s.rpg.off = !s.rpg.off; }); rerender(); },
      buzztest: () => {
        const r = buzz('promo', { force: true });
        const tips = 'If you felt nothing: turn off silent/vibrate-off mode, Do Not Disturb and battery saver, and check Settings › Sounds and vibration › Vibration intensity (touch and notification vibration not at 0; names vary by phone). Then try again.';
        sheet(`<h2>Vibration test</h2>${r === 'ok' ? `<p>The phone was asked to vibrate (long-short-long). ${tips}</p>` : r === 'blocked' ? `<p>Chrome refused the vibration. Tap anywhere on the page once and try again. ${tips}</p>` : '<p>This browser has no vibration support (iPhone/Safari and most desktop browsers can\'t vibrate from a web app). On Android, open the app in Chrome.</p>'}<p class="small muted">The app vibrates when you tick a set, gain XP and get promoted.</p>`);
      },
      haptics: () => { update((s) => { s.haptics = s.haptics === false; }); rerender(); },
      skin: (el) => { update((s) => { s.skin = el.dataset.k; }); rerender(); },
      ...targetsActions(rerender),
    });
  };
  return { html, mount };
}
