import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  categoryFor,
  traitKeysFor,
  valueDelta,
} from './affinity';

test('flavor values map to canonical catalog keys', () => {
  assert.deepEqual(traitKeysFor('flavor', ['mint', 'pine']), [
    'flavor:mint',
    'flavor:pine',
  ]);
});

test('effects maps to the singular catalog family', () => {
  // The finder says "effects"; every catalog key says "effect:". Getting this
  // wrong would silently write affinities nothing ever reads.
  assert.deepEqual(traitKeysFor('effects', ['sleepy']), ['effect:sleepy']);
});

test('grow-side criteria have no trait keys', () => {
  for (const type of [
    'ease',
    'duration',
    'yield',
    'height',
    'autoflower',
    'low-odor',
  ]) {
    assert.deepEqual(traitKeysFor(type, ['any']), [], type);
  }
});

test('unknown criterion types map to nothing rather than guessing', () => {
  assert.deepEqual(traitKeysFor('sativa-balance', ['x']), []);
  assert.equal(categoryFor('sativa-balance'), null);
});

test('grow-side criteria share one category', () => {
  const categories = new Set(
    ['ease', 'duration', 'yield', 'height', 'autoflower', 'low-odor'].map(
      categoryFor
    )
  );
  assert.deepEqual([...categories], ['grow']);
});

test('valueDelta reports single additions and removals', () => {
  assert.deepEqual(valueDelta(['mint'], ['mint', 'pine']), {
    added: ['pine'],
    removed: [],
  });

  assert.deepEqual(valueDelta(['mint', 'pine'], ['mint']), {
    added: [],
    removed: ['pine'],
  });
});

test('valueDelta ignores reordering', () => {
  assert.deepEqual(valueDelta(['mint', 'pine'], ['pine', 'mint']), {
    added: [],
    removed: [],
  });
});

test('valueDelta handles wholesale replacement', () => {
  assert.deepEqual(valueDelta(['mint'], ['pine']), {
    added: ['pine'],
    removed: ['mint'],
  });
});
