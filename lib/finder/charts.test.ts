import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getChartFlavors,
  getRowHighlights,
  getEffectShares,
  normalizeEase,
  normalizeOdor,
  sampleQuantile,
} from './charts';

const flavors = (obj: Record<string, number>) =>
  Object.fromEntries(
    Object.entries(obj).map(([k, v]) => [`flavor:${k}`, v])
  );

test('flavor chart folds minor notes into other, keeping the breakdown', () => {
  const items = getChartFlavors(
    flavors({ citrus: 50, sweet: 40, mint: 3, herbs: 3, pine: 4 }),
    [],
    5
  );
  const other = items.find((item) => item.isOther);
  assert.ok(other, 'minor notes should fold into Other');
  assert.equal(
    items.filter((item) => !item.isOther).length,
    2,
    'two named notes stay named'
  );
  assert.ok(other.otherBreakdown && other.otherBreakdown.length === 3);
});

test('a selected minor note is promoted out of Other', () => {
  const items = getChartFlavors(
    flavors({ citrus: 60, sweet: 30, mint: 2, herbs: 2, pine: 2 }),
    ['mint'],
    5
  );
  assert.ok(items.some((item) => item.flavor === 'mint' && !item.isOther));
});

test('percentages sum to 100', () => {
  const items = getChartFlavors(
    flavors({ citrus: 33, sweet: 33, pine: 34 }),
    [],
    5
  );
  assert.equal(
    items.reduce((sum, item) => sum + item.percent, 0),
    100
  );
});

test('sample quantile interpolates like percentile_cont', () => {
  assert.equal(sampleQuantile([10, 20, 30, 40], 0.5), 25);
  assert.equal(sampleQuantile([10, 20, 30, 40], 0.25), 17.5);
  assert.equal(sampleQuantile([42], 0.75), 42);
  assert.equal(sampleQuantile([], 0.5), 0);
});

test('effect shares are measured against every reported effect', () => {
  const shares = getEffectShares({
    'effect:relaxed': 50,
    'effect:sleepy': 30,
    'effect:giggly': 20,
  });
  assert.equal(Math.round(shares.relaxed.exactPercent), 50);
  assert.equal(Math.round(shares.giggly.exactPercent), 20);
});

test('highlights are comparative when a reference exists', () => {
  const highlights = getRowHighlights({
    traits: flavors({ citrus: 40, pine: 10 }),
    criteria: [{ type: 'flavor', values: ['citrus'] }],
    referenceTraits: flavors({ citrus: 10, pine: 40 }),
  });
  assert.deepEqual(highlights, [{ label: 'More Citrus', tone: 'positive' }]);
});

test('highlights describe the strain when there is no reference', () => {
  const strong = getRowHighlights({
    traits: flavors({ citrus: 40, pine: 10 }),
    criteria: [{ type: 'flavor', values: ['citrus'] }],
  });
  assert.deepEqual(strong, [{ label: 'Strong Citrus', tone: 'positive' }]);

  const absent = getRowHighlights({
    traits: flavors({ pine: 40, sweet: 20 }),
    criteria: [{ type: 'flavor', values: ['citrus'] }],
  });
  assert.deepEqual(absent, [{ label: 'No Citrus', tone: 'negative' }]);
});

test('only meaningful differences are reported', () => {
  const highlights = getRowHighlights({
    traits: flavors({ citrus: 20, pine: 20 }),
    criteria: [{ type: 'flavor', values: ['citrus'] }],
    referenceTraits: flavors({ citrus: 19, pine: 21 }),
  });
  assert.deepEqual(highlights, [], 'a 1 point difference is noise');
});

test('ease highlights describe the easy share, not the raw profile', () => {
  const criteria = [{ type: 'ease', values: ['any'] }];

  const easy = getRowHighlights({ traits: {}, criteria, ease: { easy: 82 } });
  assert.deepEqual(easy, [{ label: 'Easy to grow', tone: 'positive' }]);

  const hard = getRowHighlights({ traits: {}, criteria, ease: { easy: 40 } });
  assert.deepEqual(hard, [{ label: 'More demanding', tone: 'negative' }]);

  const middling = getRowHighlights({ traits: {}, criteria, ease: { easy: 60 } });
  assert.deepEqual(middling, [], 'neither claim is true in the middle');
});

test('ease highlights compare against the reference when there is one', () => {
  const criteria = [{ type: 'ease', values: ['any'] }];

  const easier = getRowHighlights({
    traits: {},
    criteria,
    ease: { easy: 80 },
    referenceEase: { easy: 50 },
  });
  assert.deepEqual(easier, [{ label: 'Easier to grow', tone: 'positive' }]);

  const harder = getRowHighlights({
    traits: {},
    criteria,
    ease: { easy: 50 },
    referenceEase: { easy: 80 },
  });
  assert.deepEqual(harder, [{ label: 'Harder to grow', tone: 'negative' }]);
});

test('speed highlights read the harvest clock, not the raw weeks', () => {
  const criteria = [{ type: 'duration', values: ['any'] }];

  // 8 weeks of flowering is 12 weeks to harvest, so it is not a fast cycle.
  const photo = getRowHighlights({
    traits: {},
    criteria,
    speed: { seedType: 'Photoperiod', durationWeeks: 8 },
  });
  assert.deepEqual(photo, [{ label: 'Longer cycle', tone: 'negative' }]);

  const auto = getRowHighlights({
    traits: {},
    criteria,
    speed: { seedType: 'Autoflower', durationWeeks: 8 },
  });
  assert.deepEqual(auto, [{ label: 'Fast harvest', tone: 'positive' }]);

  const slow = getRowHighlights({
    traits: {},
    criteria,
    speed: { seedType: 'Autoflower', durationWeeks: 12.5 },
  });
  assert.deepEqual(slow, [{ label: 'Longer cycle', tone: 'negative' }]);
});

test('speed is not compared against a reference of the other seed type', () => {
  const criteria = [{ type: 'duration', values: ['any'] }];

  const crossType = getRowHighlights({
    traits: {},
    criteria,
    speed: { seedType: 'Photoperiod', durationWeeks: 7 },
    referenceSpeed: { seedType: 'Autoflower', durationWeeks: 11 },
  });
  assert.deepEqual(crossType, [], 'different clocks are not comparable');

  const sameType = getRowHighlights({
    traits: {},
    criteria,
    speed: { seedType: 'Photoperiod', durationWeeks: 7 },
    referenceSpeed: { seedType: 'Photoperiod', durationWeeks: 9 },
  });
  assert.deepEqual(sameType, [{ label: 'Faster harvest', tone: 'positive' }]);
});

test('ease shares round to exactly 100 so the stacked bar closes', () => {
  const shares = normalizeEase({ easy: 61, medium: 22, hard: 17 });
  assert.deepEqual(shares, { easy: 61, medium: 22, hard: 17 });
  assert.equal(shares.easy + shares.medium + shares.hard, 100);

  const thirds = normalizeEase({ easy: 1, medium: 1, hard: 1 });
  assert.equal(thirds.easy + thirds.medium + thirds.hard, 100);

  const raw = normalizeEase({ easy: 90, medium: 9, hard: 1 });
  assert.equal(raw.easy + raw.medium + raw.hard, 100);
});

test('odor breakdown folds none and weak into weaker and sums to 100', () => {
  // Mockup low fallback: none 18 + weak 54 = 72 Weaker, 22 Average, 6 Stronger.
  assert.deepEqual(normalizeOdor('low'), {
    weaker: 72,
    average: 22,
    stronger: 6,
  });
  assert.deepEqual(normalizeOdor('Medium'), {
    weaker: 30,
    average: 50,
    stronger: 20,
  });
  assert.deepEqual(normalizeOdor('HIGH'), {
    weaker: 9,
    average: 28,
    stronger: 63,
  });

  for (const level of ['low', 'medium', 'high']) {
    const shares = normalizeOdor(level)!;
    assert.equal(shares.weaker + shares.average + shares.stronger, 100);
  }

  assert.equal(normalizeOdor(null), null);
  assert.equal(normalizeOdor('mystery'), null);
});

test('yield highlights judge a strain against its own type typical', () => {
  const criteria = [{ type: 'yield', values: ['any'] }];

  // 200 g is high for an autoflower (typical 135) but modest for a photoperiod
  // (typical 950).
  const auto = getRowHighlights({
    traits: {},
    criteria,
    grow: { seedType: 'Autoflower', yieldGPlant: 200, heightCm: null },
  });
  assert.deepEqual(auto, [{ label: 'High yield', tone: 'positive' }]);

  const photo = getRowHighlights({
    traits: {},
    criteria,
    grow: { seedType: 'Photoperiod', yieldGPlant: 610, heightCm: null },
  });
  assert.deepEqual(photo, [{ label: 'Modest yield', tone: 'negative' }]);

  const typical = getRowHighlights({
    traits: {},
    criteria,
    grow: { seedType: 'Photoperiod', yieldGPlant: 950, heightCm: null },
  });
  assert.deepEqual(typical, [], 'a typical plant is neither high nor modest');
});

test('yield is compared to the reference on the levelled scale', () => {
  const criteria = [{ type: 'yield', values: ['any'] }];

  // The autoflower yields far less raw grams, but after levelling it is a
  // genuine upgrade over a weak photoperiod.
  const upgrade = getRowHighlights({
    traits: {},
    criteria,
    grow: { seedType: 'Autoflower', yieldGPlant: 230, heightCm: null },
    referenceGrow: { seedType: 'Photoperiod', yieldGPlant: 610, heightCm: null },
  });
  assert.deepEqual(upgrade, [{ label: 'Higher yield', tone: 'positive' }]);

  // A standout autoflower and a low-end photoperiod are level after parity:
  // 742 vs 720 levelled grams is inside the 12% noise band.
  const level = getRowHighlights({
    traits: {},
    criteria,
    grow: { seedType: 'Autoflower', yieldGPlant: 230, heightCm: null },
    referenceGrow: { seedType: 'Photoperiod', yieldGPlant: 720, heightCm: null },
  });
  assert.deepEqual(level, []);
});

test('height highlights read compactness relative to seed type', () => {
  const criteria = [{ type: 'height', values: ['any'] }];

  // 85 cm is compact for a photoperiod (typical 110) but ordinary for an
  // autoflower (typical 92).
  const compactPhoto = getRowHighlights({
    traits: {},
    criteria,
    grow: { seedType: 'Photoperiod', yieldGPlant: null, heightCm: 85 },
  });
  assert.deepEqual(compactPhoto, [{ label: 'Compact height', tone: 'positive' }]);

  const ordinaryAuto = getRowHighlights({
    traits: {},
    criteria,
    grow: { seedType: 'Autoflower', yieldGPlant: null, heightCm: 90 },
  });
  assert.deepEqual(ordinaryAuto, []);

  const tall = getRowHighlights({
    traits: {},
    criteria,
    grow: { seedType: 'Photoperiod', yieldGPlant: null, heightCm: 140 },
  });
  assert.deepEqual(tall, [{ label: 'Tall plant', tone: 'negative' }]);
});

test('height is compared to the reference on the levelled scale', () => {
  const criteria = [{ type: 'height', values: ['any'] }];

  const moreCompact = getRowHighlights({
    traits: {},
    criteria,
    grow: { seedType: 'Autoflower', yieldGPlant: null, heightCm: 70 },
    referenceGrow: { seedType: 'Photoperiod', yieldGPlant: null, heightCm: 130 },
  });
  assert.deepEqual(moreCompact, [{ label: 'More compact', tone: 'positive' }]);

  const typicalPair = getRowHighlights({
    traits: {},
    criteria,
    grow: { seedType: 'Photoperiod', yieldGPlant: null, heightCm: 110 },
    referenceGrow: { seedType: 'Autoflower', yieldGPlant: null, heightCm: 92 },
  });
  assert.deepEqual(typicalPair, [], 'parity absorbs the type gap');
});
