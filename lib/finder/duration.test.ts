import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PHOTOPERIOD_VEG_WEEKS,
  canCompareSpeed,
  durationMeasure,
  durationScore,
  getWeeksScale,
  weeksToHarvest,
} from './duration';
import { seedTypeFilter } from './seed-type';
import {
  parseCriteria,
  seedTypeQuestion,
  seedTypeScopeChoices,
} from './options';

test('autoflowers are already on a seed-to-harvest clock', () => {
  assert.equal(weeksToHarvest('Autoflower', 9), 9);
});

test('photoperiods add the minimum veg period', () => {
  assert.equal(
    weeksToHarvest('Photoperiod', 8),
    8 + PHOTOPERIOD_VEG_WEEKS
  );
});

test('unknown duration or seed type stays unknown rather than guessed', () => {
  assert.equal(weeksToHarvest('Photoperiod', null), null);
  assert.equal(weeksToHarvest(null, 9), null);
  assert.equal(weeksToHarvest('Mystery', 9), null);
});

test('the two seed types share one comparable clock', () => {
  // An 8-week autoflower and a 4-week-flowering photoperiod are equally fast.
  assert.equal(
    weeksToHarvest('Autoflower', 8),
    weeksToHarvest('Photoperiod', 8 - PHOTOPERIOD_VEG_WEEKS)
  );
});

test('charts label the metric the catalog actually stores', () => {
  assert.equal(durationMeasure('Autoflower'), 'Seed-to-harvest');
  assert.equal(durationMeasure('Photoperiod'), 'Flowering');
});

test('speed filter reads a single type, and both as no filter', () => {
  assert.equal(seedTypeFilter([{ type: 'autoflower' }]), 'Autoflower');
  assert.equal(seedTypeFilter([{ type: 'photoperiod' }]), 'Photoperiod');
  assert.equal(seedTypeFilter([{ type: 'flavor' }]), null);
  assert.equal(
    seedTypeFilter([{ type: 'autoflower' }, { type: 'photoperiod' }]),
    null
  );
});

test('speed is comparable only within one seed type', () => {
  assert.equal(canCompareSpeed(null, 'Photoperiod'), true);
  assert.equal(canCompareSpeed('Autoflower', null), true);
  assert.equal(canCompareSpeed('Autoflower', 'Autoflower'), true);
  assert.equal(canCompareSpeed('Autoflower', 'Photoperiod'), false);
});

test('duration score falls as the cycle grows and stays bounded', () => {
  assert.ok(durationScore(8) > durationScore(12));
  assert.ok(durationScore(12) > durationScore(16));
  for (const weeks of [4, 8, 12, 16, 24]) {
    const score = durationScore(weeks);
    assert.ok(score >= 0.1 && score <= 1, `score out of range at ${weeks}`);
  }
});

test('weeks scale pads the data and ticks on round numbers', () => {
  const scale = getWeeksScale([8, 12.5]);
  assert.ok(scale.min <= 8);
  assert.ok(scale.max >= 12.5);
  assert.ok(scale.ticks.length >= 3);
  for (const tick of scale.ticks) assert.equal(tick, Math.round(tick));
});

test('weeks scale survives a single value and no values', () => {
  const single = getWeeksScale([9]);
  assert.ok(single.ticks.length >= 2);

  const empty = getWeeksScale([null]);
  assert.ok(empty.max > empty.min);
});

test('duration question frames the reference type', () => {
  const auto = seedTypeQuestion('duration', {
    name: 'Quick One',
    seedType: 'Autoflower',
  });
  assert.match(auto, /Quick One is an autoflower/);
  assert.match(auto, /Include photoperiods/);

  const photo = seedTypeQuestion('duration', {
    name: 'Blue Dream',
    seedType: 'Photoperiod',
  });
  assert.match(photo, /Blue Dream is a photoperiod/);
  assert.match(photo, /Include autoflowers/);

  const none = seedTypeQuestion('duration', null);
  assert.match(none, /What should the matches show/);
});

test('duration choices shrink to a yes/no once the reference pins the type', () => {
  const auto = seedTypeScopeChoices({ name: 'X', seedType: 'Autoflower' });
  assert.deepEqual(auto.map((c) => c.value), ['both', 'autoflower']);

  const photo = seedTypeScopeChoices({ name: 'X', seedType: 'Photoperiod' });
  assert.deepEqual(photo.map((c) => c.value), ['both', 'photoperiod']);

  const none = seedTypeScopeChoices(null);
  assert.deepEqual(none.map((c) => c.value), [
    'autoflower',
    'photoperiod',
    'both',
  ]);
});

test('both type criteria in a URL mean "either type", not an empty match', () => {
  const criteria = parseCriteria({ autoflower: 'any', photoperiod: 'any' });
  assert.equal(
    criteria.some((c) => c.type === 'autoflower' || c.type === 'photoperiod'),
    false
  );
});

test('legacy duration URLs still produce a fast-growing criterion', () => {
  for (const legacy of ['express', 'fast', 'standard']) {
    const criteria = parseCriteria({ duration: legacy });
    assert.deepEqual(criteria, [{ type: 'duration', values: ['any'] }]);
  }
});
