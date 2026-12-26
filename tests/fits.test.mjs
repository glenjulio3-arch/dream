import test from 'node:test';
import assert from 'node:assert/strict';
import { rankFits } from '../js/fitscore.js';
import { recipeFood, perServing } from '../js/recipecore.js';

const it = (id, kcal, p, count = 0) => ({ id, kcal, p, count });
test('what fits now: nothing over budget, protein first', () => {
  const r = rankFits([it('big', 1200, 80), it('chicken', 400, 40), it('chips', 400, 4), it('usual', 400, 40, 5)], { left: 1000, pLeft: 80, meal: 'lunch' });
  assert.equal(r.mode, 'fits');
  assert.equal(r.budget, 500);
  assert.deepEqual(r.list.map((x) => x.id), ['usual', 'chicken', 'chips']);
  assert.equal(rankFits([it('big', 1200, 80)], { left: 1250, pLeft: 80, meal: 'lunch', all: true }).list.length, 1);
});
test('what fits now: over target still offers something to eat', () => {
  const r = rankFits([it('soup', 150, 10), it('steak', 700, 60)], { left: -300, pLeft: 20, meal: 'dinner' });
  assert.equal(r.mode, 'light');
  assert.deepEqual(r.list.map((x) => x.id), ['soup']);
});

const ing = [{ foodId: 'a', name: 'A', qty: 500, unit: 'g', grams: 500, kcal: 800, p: 100, c: 0, f: 40 }, { foodId: 'b', name: 'B', qty: 1, unit: 'tbsp', grams: 14, kcal: 124, p: 0, c: 0, f: 14 }];
test('recipe: a serving adds up to its share of the ingredients', () => {
  const f = recipeFood({ id: 'my_x', name: 'Soup', items: ing, servings: 4 });
  assert.ok(Math.abs((f.per100.kcal * f.units[0].g) / 100 - 231) < 0.01);
  assert.ok(Math.abs((f.per100.p * f.units[0].g) / 100 - 25) < 0.01);
  assert.equal(perServing(ing, 4).kcal, 231);
  const w = recipeFood({ id: 'my_x', name: 'Soup', items: ing, servings: 4, weight: 1200 });
  assert.equal(w.units[0].g, 300);
  assert.ok(Math.abs(w.per100.kcal * 3 - 231) < 0.01);
  assert.equal(f.recipe.items.length, 2);
  assert.equal(recipeFood({ id: 'q', name: 'q', items: ing, servings: 0 }).recipe.servings, 1);
});
