import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffCriteria, type ActiveCriterion } from './diff';

const existing = (
  traitKey: string,
  values: string[],
  selectionRank: number
): ActiveCriterion => ({ traitKey, values, selectionRank });

test('a first Apply is all additions with sequential ranks', () => {
  const diff = diffCriteria([], [
    { type: 'flavor', values: ['mint'] },
    { type: 'effects', values: ['relaxed'] },
  ]);

  assert.deepEqual(diff.added, [
    { traitKey: 'flavor', values: ['mint'], selectionRank: 0 },
    { traitKey: 'effects', values: ['relaxed'], selectionRank: 1 },
  ]);
  assert.equal(diff.updated.length, 0);
  assert.equal(diff.removed.length, 0);
});

test('new ranks continue after the highest existing rank', () => {
  const diff = diffCriteria(
    [existing('flavor', ['mint'], 0), existing('effects', ['relaxed'], 7)],
    [
      { type: 'flavor', values: ['mint'] },
      { type: 'effects', values: ['relaxed'] },
      { type: 'height', values: ['tent'] },
    ]
  );

  assert.deepEqual(diff.added, [
    { traitKey: 'height', values: ['tent'], selectionRank: 8 },
  ]);
});

test('changed values are updates and keep their original rank', () => {
  const diff = diffCriteria(
    [existing('flavor', ['mint'], 3)],
    [{ type: 'flavor', values: ['mint', 'berries'] }]
  );

  assert.deepEqual(diff.updated, [
    { traitKey: 'flavor', values: ['mint', 'berries'], selectionRank: 3 },
  ]);
  assert.equal(diff.added.length, 0);
  assert.equal(diff.removed.length, 0);
});

test('an unchanged selection produces no changes', () => {
  const diff = diffCriteria(
    [existing('flavor', ['mint', 'berries'], 0)],
    [{ type: 'flavor', values: ['mint', 'berries'] }]
  );

  assert.deepEqual(diff, { added: [], updated: [], removed: [] });
});

test('value order is not a change', () => {
  // Re-toggling a multi-select pill can reorder the array without changing the
  // request. Emitting `updated` here would inflate the affinity signal.
  const diff = diffCriteria(
    [existing('flavor', ['mint', 'berries'], 0)],
    [{ type: 'flavor', values: ['berries', 'mint'] }]
  );

  assert.deepEqual(diff, { added: [], updated: [], removed: [] });
});

test('dropped traits are removals carrying their previous values', () => {
  const diff = diffCriteria(
    [existing('flavor', ['mint'], 0), existing('effects', ['relaxed'], 1)],
    [{ type: 'effects', values: ['relaxed'] }]
  );

  assert.deepEqual(diff.removed, [{ traitKey: 'flavor', values: ['mint'] }]);
  assert.equal(diff.added.length, 0);
  assert.equal(diff.updated.length, 0);
});

test('mixed changes are reported together', () => {
  const diff = diffCriteria(
    [
      existing('flavor', ['mint'], 0),
      existing('effects', ['relaxed'], 1),
      existing('height', ['tent'], 2),
    ],
    [
      { type: 'flavor', values: ['mint', 'pine'] },
      { type: 'height', values: ['tent'] },
      { type: 'low-odor', values: [] },
    ]
  );

  assert.deepEqual(diff.updated, [
    { traitKey: 'flavor', values: ['mint', 'pine'], selectionRank: 0 },
  ]);
  assert.deepEqual(diff.removed, [
    { traitKey: 'effects', values: ['relaxed'] },
  ]);
  assert.deepEqual(diff.added, [
    { traitKey: 'low-odor', values: [], selectionRank: 3 },
  ]);
});

test('clearing every criterion removes all of them', () => {
  const diff = diffCriteria(
    [existing('flavor', ['mint'], 0), existing('effects', ['relaxed'], 1)],
    []
  );

  assert.equal(diff.added.length, 0);
  assert.equal(diff.updated.length, 0);
  assert.deepEqual(
    diff.removed.map((item) => item.traitKey).sort(),
    ['effects', 'flavor']
  );
});
