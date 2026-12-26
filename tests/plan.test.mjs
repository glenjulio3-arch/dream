import test from 'node:test';
import assert from 'node:assert/strict';
import { spreadCuts, dayDelta, weekBudget, maintOn, maintEnd, maintNear, shiftForMaint } from '../js/plancore.js';

test('a bigger day is paid for only where there is room', () => {
  const days = ['a', 'b', 'c'];
  const r = spreadCuts({ extra: 500, days, room: (d) => ({ a: 100, b: 1000, c: 1000 })[d] });
  assert.equal(r.covered, 500);
  assert.equal(Object.values(r.cuts).reduce((x, y) => x + y, 0), 500);
  assert.ok(r.cuts.a <= 100);
  const none = spreadCuts({ extra: 500, days, room: () => 0 }); // already at resting energy
  assert.deepEqual(none, { cuts: {}, covered: 0, uncovered: 500 });
  assert.equal(spreadCuts({ extra: 300, days: [], room: () => 999 }).uncovered, 300);
  assert.equal(spreadCuts({ extra: 100, days, room: () => -50 }).uncovered, 100);
});

test('planned change per day adds up over plans', () => {
  const plans = [{ date: '2026-03-07', extra: 500, cuts: { '2026-03-05': 200 } }, { date: '2026-03-05', extra: 300, cuts: { '2026-03-07': 100 } }];
  assert.equal(dayDelta(plans, '2026-03-05'), 100);
  assert.equal(dayDelta(plans, '2026-03-07'), 400);
  assert.equal(dayDelta(undefined, '2026-03-07'), 0);
});

const week = (eaten, target = 2200) => Array.from({ length: 7 }, (_, i) => ({ date: `2026-03-0${i + 2}`, target, kcal: eaten[i] || 0, full: eaten[i] > 0 }));
test('week budget never suggests less than resting energy or crash catching up', () => {
  const over = weekBudget(week([4000, 4000]), { today: '2026-03-04', floor: 2000 });
  assert.equal(over.diff, 3600);
  assert.equal(over.next, 2000);
  const atFloor = weekBudget(week([4000], 2000), { today: '2026-03-03', floor: 2000 });
  assert.equal(atFloor.next, 2000);
  const under = weekBudget(week([1200, 1200, 1200]), { today: '2026-03-05', floor: 2000 });
  assert.equal(under.next, 2420); // at most 10% more
  const last = weekBudget(week([2300, 0, 2200, 2200, 2200, 2200]), { today: '2026-03-08', floor: 2000 });
  assert.equal(last.logged, 5); // the empty day is left out on both sides
  assert.equal(last.next, 2100);
});

test('maintenance weeks: on, near and pushing dates back', () => {
  const list = [{ from: '2026-03-02', weeks: 1 }, { from: '2026-05-04', weeks: 2 }];
  assert.equal(maintEnd(list[0]), '2026-03-08');
  assert.ok(maintOn(list, '2026-03-08'));
  assert.equal(maintOn(list, '2026-03-09'), null);
  assert.equal(maintNear(list, '2026-03-09', '2026-05-03').length, 0);
  assert.equal(shiftForMaint(list, '2026-02-01', '2026-04-30'), '2026-05-21'); // first break pushes it into the second
  assert.equal(shiftForMaint(list, '2026-03-04', '2026-04-01'), '2026-04-06'); // only the days still to come
  assert.equal(shiftForMaint(list, '2026-06-01', '2026-07-01'), '2026-07-01');
  assert.equal(maintEnd({ from: '2026-03-02', weeks: 3 / 7 }), '2026-03-04');
  for (let d = 1; d < 14; d++) assert.equal(maintEnd({ from: '2026-03-02', weeks: d / 7 }), `2026-03-${String(1 + d).padStart(2, '0')}`);
});
