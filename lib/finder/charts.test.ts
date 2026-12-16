import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getChartFlavors, getRowHighlights, getEffectShares, normalizeEase } from './charts';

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
