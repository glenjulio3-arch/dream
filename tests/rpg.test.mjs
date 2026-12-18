import test from 'node:test';
import assert from 'node:assert/strict';
import { computeRpg, levelFromXp, xpForLevel, rankFor, weekStart, XP, cacheFor } from '../js/rpgcore.js';
import { addDays } from '../js/calc.js';

const tg = () => ({ kcal: 2332, protein: 120 });
const base = (over = {}) => ({ profile: { startDate: '2027-01-04', goalKg: 75 }, foodLog: {}, weights: [], sessions: [], program: { days: 4 }, rpg: { pausedWeeks: [] }, ...over });
const meals = (kcal, p) => [{ meal: 'breakfast', kcal: kcal / 2, p: p / 2 }, { meal: 'lunch', kcal: kcal / 2, p: p / 2 }];
const session = (date, ex, w, reps, extra = {}) => ({ id: date + ex, date, name: 'Upper A', finished: date + 'T10:00', items: [{ ex, sets: [{ w, reps, done: true }] }], ...extra });

test('levels: fast start, gently rising curve', () => {
  assert.equal(xpForLevel(1), 52);
  assert.deepEqual(levelFromXp(0), { level: 1, into: 0, need: 52 });
  assert.equal(levelFromXp(52).level, 2);
  const cum = (L) => { let t = 0; for (let i = 1; i < L; i++) t += xpForLevel(i); return t; };
  const weeks = (L) => cum(L) / 600; // ~600 XP per normal week
  assert.ok(weeks(5) < 1, 'level 5 inside the first week');
  assert.ok(weeks(10) > 2 && weeks(10) < 4, 'level 10 around 3 weeks');
  assert.ok(weeks(30) > 30 && weeks(30) < 52, 'level 30 within a year');
});

test('supply caches are fixed by date and roughly 1 in 3 days', () => {
  assert.equal(cacheFor('2027-03-01'), cacheFor('2027-03-01'));
  let hits = 0, rare = 0;
  for (let i = 0; i < 1000; i++) { const c = cacheFor(addDays('2027-01-01', i)); if (c) hits++; if (c === 100) rare++; }
  assert.ok(hits > 250 && hits < 400, `hits ${hits}`);
  assert.ok(rare > 5 && rare < 60, `rare ${rare}`);
});

test('clean sweep, campaign rewards, and weekly workout XP cap', () => {
  const foodLog = {}, weights = [];
  for (let i = 0; i < 8; i++) { const d = addDays('2027-01-04', i); foodLog[d] = meals(2300, 130); weights.push({ date: d, v: 110 }); }
  const sessions = Array.from({ length: 8 }, (_, i) => session('2027-01-04', 'ex' + i, 10, 10)).map((s, i) => ({ ...s, date: addDays('2027-01-04', i % 7), finished: addDays('2027-01-04', i % 7) + 'T0' + i }));
  const r = computeRpg(base({ foodLog, weights, sessions }), { today: '2027-01-11', targetFor: tg });
  const keys = (d) => r.days[d].items.map((x) => x[0]);
  assert.ok(keys('2027-01-04').includes('sweep'));
  assert.ok(r.days['2027-01-10'].items.some((x) => x[0] === 'campaign' && x[2] === 7));
  const workoutItems = Object.values(r.days).flatMap((d) => d.items).filter((x) => x[0] === 'workout' || x[0] === 'workout2');
  assert.equal(workoutItems.length, 6); // 8 sessions in one week, workout XP capped at 6
});

test('weekStart is Monday', () => {
  assert.equal(weekStart('2027-01-04'), '2027-01-04'); // Monday
  assert.equal(weekStart('2027-01-10'), '2027-01-04'); // Sunday
});

test('under-eating earns no calorie XP; on-target and protein do', () => {
  const st = base({ foodLog: { '2027-01-04': meals(1200, 130), '2027-01-05': meals(2300, 100) } });
  const r = computeRpg(st, { today: '2027-01-05', targetFor: tg });
  const k1 = r.days['2027-01-04'].items.map((x) => x[0]);
  assert.deepEqual(k1.sort(), ['log', 'protein']); // 1200 kcal: no onTarget
  const k2 = r.days['2027-01-05'].items.map((x) => x[0]);
  assert.deepEqual(k2.sort(), ['log', 'onTarget']);
});

test('one meal logged is not a supply log and cannot be on target', () => {
  const st = base({ foodLog: { '2027-01-04': [{ meal: 'lunch', kcal: 2300, p: 50 }] } });
  const r = computeRpg(st, { today: '2027-01-04', targetFor: tg });
  assert.equal(r.days['2027-01-04'], undefined);
});

test('PRs: first time is not a PR, beating it is, capped at 3 per session', () => {
  const s1 = session('2027-01-04', 'leg_press', 100, 10);
  const s2 = session('2027-01-06', 'leg_press', 105, 10);
  const r = computeRpg(base({ sessions: [s1, s2] }), { today: '2027-01-06', targetFor: tg });
  assert.equal(r.rec.prs, 1);
  const sum = (d, ks) => r.days[d].items.filter((x) => ks.includes(x[0])).reduce((a, x) => a + x[1], 0);
  assert.equal(sum('2027-01-06', ['workout', 'pr']), XP.workout + XP.pr);
  const many = { id: 'm', date: '2027-01-08', name: 'x', items: ['a', 'b', 'c', 'd'].map((ex) => ({ ex, sets: [{ w: 20, reps: 10, done: true }] })) };
  const more = { id: 'n', date: '2027-01-09', name: 'x', items: ['a', 'b', 'c', 'd'].map((ex) => ({ ex, sets: [{ w: 25, reps: 10, done: true }] })) };
  const r2 = computeRpg(base({ sessions: [many, more] }), { today: '2027-01-09', targetFor: tg });
  assert.equal(r2.days['2027-01-09'].items.find((x) => x[0] === 'pr')[1], 3 * XP.pr);
});

test('sessions with nothing done earn nothing', () => {
  const s = { id: 'e', date: '2027-01-04', name: 'x', items: [{ ex: 'a', sets: [{ w: 20, reps: 10, done: false }] }] };
  const r = computeRpg(base({ sessions: [s] }), { today: '2027-01-04', targetFor: tg });
  assert.equal(r.total, 0);
});

function heldWeek(st, ws, { workouts = 3, logs = 4 } = {}) {
  for (let i = 0; i < logs; i++) st.foodLog[addDays(ws, i)] = meals(2300, 130);
  for (let i = 0; i < workouts; i++) st.sessions.push(session(addDays(ws, i), 'x' + ws + i, 10, 10));
}

test('weekly streak: held weeks count, one miss uses the shield, second miss restarts, XP never drops', () => {
  const st = base();
  heldWeek(st, '2027-01-04');
  heldWeek(st, '2027-01-11');
  // week of 2027-01-18 missed -> shield
  heldWeek(st, '2027-01-25');
  let r = computeRpg(st, { today: '2027-02-01', targetFor: tg });
  assert.deepEqual(r.weeks.map((w) => w.status), ['held', 'held', 'shielded', 'held', 'open']);
  assert.equal(r.streak, 3);
  const before = r.total;
  // next week missed with no shield left -> streak restarts, total XP unchanged
  r = computeRpg(st, { today: '2027-02-15', targetFor: tg });
  assert.deepEqual(r.weeks.map((w) => w.status), ['held', 'held', 'shielded', 'held', 'missed', 'missed', 'open']);
  assert.equal(r.streak, 0);
  assert.equal(r.total, before);
});

test('a stood-down week neither counts nor breaks the streak', () => {
  const st = base();
  heldWeek(st, '2027-01-04');
  st.rpg.pausedWeeks = ['2027-01-11', '2027-01-18'];
  heldWeek(st, '2027-01-25');
  const r = computeRpg(st, { today: '2027-02-01', targetFor: tg });
  assert.deepEqual(r.weeks.map((w) => w.status), ['held', 'paused', 'paused', 'held', 'open']);
  assert.equal(r.streak, 2);
  assert.equal(r.shields, 1);
});

test('partial first week never breaks anything', () => {
  const st = base({ profile: { startDate: '2027-01-09', goalKg: 75 } });
  const r = computeRpg(st, { today: '2027-01-12', targetFor: tg });
  assert.equal(r.weeks[0].status, 'warmup');
  assert.equal(r.shields, 1);
});

test('custom ranks from a theme pack are used', () => {
  assert.equal(rankFor(1).name, 'Neophyte');
  assert.equal(rankFor(5).name, 'Initiate of the Coil');
  assert.equal(rankFor(4, [[1, 'A'], [3, 'B'], [10, 'C']]).name, 'B');
  assert.deepEqual(rankFor(4, [[1, 'A'], [3, 'B'], [10, 'C']]).next, [10, 'C']);
});

test('weight badge uses the smoothed trend, not a single low weigh-in', () => {
  const weights = [{ date: '2027-01-04', v: 110 }, { date: '2027-01-05', v: 104 }];
  const r = computeRpg(base({ weights }), { today: '2027-01-05', targetFor: tg });
  assert.ok(r.lostKg < 1);
  assert.equal(r.badges.find((b) => b.id === 'kg5').got, false);
});

test('theme pack colours: valid kept, unreadable or malformed dropped', async () => {
  const { cleanStyle, contrast } = await import('../js/theme.js');
  assert.ok(contrast('#ffffff', '#000000') > 20);
  const r = cleanStyle({ bg: '#07121a', accent: '#4fc3d0', gold: '#333333', steel: 'red', card: '#ffffff', evil: '#000000' });
  assert.deepEqual(r.style, { bg: '#07121a', accent: '#4fc3d0' });
  assert.deepEqual(r.dropped.sort(), ['card', 'gold', 'steel']);
  assert.equal(cleanStyle(undefined).style, undefined);
});
