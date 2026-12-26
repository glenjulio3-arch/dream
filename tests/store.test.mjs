import test from 'node:test';
import assert from 'node:assert/strict';

// A tiny localStorage, with an optional size limit.
const mem = new Map();
let limit = Infinity;
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { let n = v.length; for (const [q, x] of mem) if (q !== k) n += x.length; if (n > limit) throw new Error('QuotaExceededError'); mem.set(k, String(v)); },
  removeItem: (k) => mem.delete(k),
};
const K = 'dream.v1';
const fresh = () => import('../js/store.js?' + Math.random());
const good = { schema: 1, profile: { age: 30, heightCm: 180, goalKg: 80, startKg: 100, startDate: '2026-01-01' }, weights: [{ date: '2026-01-01', v: 100 }], foodLog: {}, sessions: [] };
const reset = (v) => { mem.clear(); limit = Infinity; if (v !== undefined) mem.set(K, typeof v === 'string' ? v : JSON.stringify(v)); };

test('damaged data is kept and never saved over', async () => {
  reset('{"schema":1,"profile":{"age"');
  const s = await fresh();
  assert.ok(s.brokenData());
  s.update((x) => { x.profile = { age: 1 }; });
  assert.equal(mem.get(K), '{"schema":1,"profile":{"age"');
  assert.equal(mem.get(K + '.corrupt'), '{"schema":1,"profile":{"age"');
  s.replaceAll(good);
  assert.equal(s.brokenData(), null);
  assert.equal(JSON.parse(mem.get(K)).profile.age, 30);
});

test('structurally wrong data is caught before it can break a screen', async () => {
  reset(good);
  const { stateProblem } = await fresh();
  assert.equal(stateProblem(good), null);
  assert.equal(stateProblem({}), null);
  for (const bad of [[], null, { profile: { age: 30 } }, { weights: [{ date: 'x', v: 1 }] }, { weights: [{ date: '2026-01-01' }] }, { foodLog: { '2026-01-01': {} } }, { foodLog: { '2026-01-01': [{ kcal: 'a' }] } }, { sessions: [{ date: '2026-01-01' }] }, { active: { date: '2026-01-01', items: [{}] } }, { diary: [{ date: '2026-01-01', rest: {} }] }]) assert.ok(stateProblem(bad), JSON.stringify(bad));
});

test('a second window does not overwrite the first', async () => {
  reset(good);
  const a = await fresh(), b = await fresh();
  a.update((s) => { s.weights.push({ date: '2026-01-02', v: 99 }); });
  b.update((s) => { s.waists.push({ date: '2026-01-02', v: 90 }); });
  const d = JSON.parse(mem.get(K));
  assert.equal(d.weights.length, 2);
  assert.equal(d.waists.length, 1);
  assert.equal(a.syncFromDisk(), true);
  assert.equal(a.get().waists.length, 1);
  assert.equal(a.syncFromDisk(), false);
});

test('storage full: memory goes back to what is saved', async () => {
  reset(good);
  const s = await fresh();
  s.update((x) => { x.aiNotes = 'ok'; });
  limit = mem.get(K).length + 10;
  for (let i = 0; i < 2; i++) assert.throws(() => s.update((x) => { x.weights.push({ date: '2026-01-02', v: 99 }); }), s.StorageFullError);
  assert.equal(s.get().weights.length, 1);
  assert.equal(s.get().aiNotes, 'ok');
});

test('undo restore swaps both ways', async () => {
  reset(good);
  const s = await fresh();
  assert.equal(s.hasUndoRestore(), false);
  s.snapshotBeforeImport();
  s.replaceAll({ ...good, weights: [] });
  assert.ok(s.undoRestore());
  assert.equal(s.get().weights.length, 1);
  assert.ok(s.undoRestore());
  assert.equal(s.get().weights.length, 0);
});

test('old data gets the new fields, and nulls become lists', async () => {
  reset({ ...good, diary: null, profile: { ...good.profile, startDate: undefined } });
  const s = await fresh();
  assert.deepEqual(s.get().planLog, []);
  assert.deepEqual(s.get().diary, []);
  assert.equal(s.get().profile.startDate, '2026-01-01');
});
