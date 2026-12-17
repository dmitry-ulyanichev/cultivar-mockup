import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HEIGHT_TYPICAL_CM,
  SEED_TYPE_PARITY,
  YIELD_TYPICAL_G_PLANT,
  getMetricScale,
  heightParityFactor,
  heightTypeRatio,
  levelHeightCm,
  levelYieldGPlant,
  proportionalSpread,
  weightedPercentile,
  yieldParityFactor,
  yieldTypeRatio,
} from './grow';

test('benchmark type is left unchanged on both scales', () => {
  assert.equal(levelYieldGPlant('Photoperiod', 950), 950);
  assert.equal(levelHeightCm('Autoflower', 92), 92);
  assert.equal(yieldParityFactor('Photoperiod'), 1);
  assert.equal(heightParityFactor('Autoflower'), 1);
});

test('parity only closes part of the type gap, in the stated direction', () => {
  // Autoflowers' yield is scaled up, photoperiods' height is scaled down.
  assert.ok(yieldParityFactor('Autoflower') > 1);
  assert.ok(heightParityFactor('Photoperiod') < 1);

  // Partial parity: the typical autoflower still lands below the typical
  // photoperiod's grams, and the typical photoperiod still lands above the
  // typical autoflower's height.
  assert.ok(
    levelYieldGPlant('Autoflower', YIELD_TYPICAL_G_PLANT.Autoflower)! <
      YIELD_TYPICAL_G_PLANT.Photoperiod
  );
  assert.ok(
    levelHeightCm('Photoperiod', HEIGHT_TYPICAL_CM.Photoperiod)! >
      HEIGHT_TYPICAL_CM.Autoflower
  );

  // A stronger parity constant would close more of the gap.
  const expected =
    Math.pow(
      YIELD_TYPICAL_G_PLANT.Photoperiod / YIELD_TYPICAL_G_PLANT.Autoflower,
      SEED_TYPE_PARITY
    ) * YIELD_TYPICAL_G_PLANT.Autoflower;
  assert.ok(
    Math.abs(levelYieldGPlant('Autoflower', YIELD_TYPICAL_G_PLANT.Autoflower)! - expected) < 1e-9
  );
});

test('the best autoflower can outrank an ordinary photoperiod, not the biggest', () => {
  // Catalog extremes: a standout autoflower (~230 g) and the biggest
  // photoperiod (~1650 g), plus a low-end photoperiod (~610 g).
  const bestAuto = levelYieldGPlant('Autoflower', 230)!;
  const lowPhoto = levelYieldGPlant('Photoperiod', 610)!;
  const biggestPhoto = levelYieldGPlant('Photoperiod', 1650)!;

  assert.ok(bestAuto > lowPhoto, 'a standout autoflower beats a weak photoperiod');
  assert.ok(biggestPhoto > bestAuto, 'the biggest photoperiod still wins');
});

test('missing values and unknown types do not get scaled', () => {
  assert.equal(levelYieldGPlant('Autoflower', null), null);
  assert.equal(levelHeightCm('Photoperiod', null), null);
  assert.equal(levelYieldGPlant(null, 300), 300);
  assert.equal(levelHeightCm('Mystery', 100), 100);
  assert.equal(yieldParityFactor(null), 1);
  assert.equal(heightParityFactor('Mystery'), 1);
});

test('type ratios compare a value with its own type typical', () => {
  assert.equal(yieldTypeRatio('Autoflower', 135), 1);
  assert.equal(yieldTypeRatio('Photoperiod', 950), 1);
  assert.equal(heightTypeRatio('Autoflower', 92), 1);
  assert.equal(yieldTypeRatio(null, 135), null);
  assert.equal(heightTypeRatio('Autoflower', null), null);
});

test('proportional spread widens with the value and stays positive', () => {
  const small = proportionalSpread(100);
  const large = proportionalSpread(1000);

  assert.ok(small.points.length > 0);
  assert.ok(small.points.every((point) => point.value >= 0));
  assert.ok(large.bandwidth > small.bandwidth);
  assert.ok(small.typicalLow < 100 && small.typicalHigh > 100);
  assert.ok(large.typicalHigh - large.typicalLow > small.typicalHigh - small.typicalLow);
});

test('weighted percentile respects weights and bounds', () => {
  const points = [
    { value: 10, weight: 1 },
    { value: 20, weight: 8 },
    { value: 30, weight: 1 },
  ];
  assert.equal(weightedPercentile(points, 0.5), 20);
  assert.equal(weightedPercentile(points, 0.05), 10);
  assert.equal(weightedPercentile(points, 0.99), 30);
});

test('metric scale pads the data and lands ticks on round numbers', () => {
  const scale = getMetricScale([135, 950]);
  assert.ok(scale.min <= 135);
  assert.ok(scale.max >= 950);
  assert.ok(scale.ticks.length >= 3);
  assert.equal(scale.ticks[0], scale.min);
  assert.equal(scale.ticks[scale.ticks.length - 1], scale.max);
  for (let i = 1; i < scale.ticks.length; i += 1) {
    assert.ok(scale.ticks[i] > scale.ticks[i - 1]);
  }
});

test('metric scale survives a single value and no values', () => {
  const single = getMetricScale([92]);
  assert.ok(single.max > single.min);

  const empty = getMetricScale([null]);
  assert.ok(empty.max > empty.min);
});

test('a single-value axis covers the synthetic ridge around it', () => {
  // Regression: without a reference the axis collapsed to a hairline around
  // the one value, pushing the ridge off-canvas.
  for (const value of [70, 92, 230, 950, 1650]) {
    const spread = proportionalSpread(value);
    const scale = getMetricScale([value]);
    assert.ok(
      scale.min <= spread.typicalLow,
      `${value}: min ${scale.min} must cover typical low ${spread.typicalLow}`
    );
    assert.ok(
      scale.max >= spread.typicalHigh,
      `${value}: max ${scale.max} must cover typical high ${spread.typicalHigh}`
    );
    assert.ok(scale.ticks.length >= 2);
  }
});
