import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strainSimilarity } from './similarity';
import type { StrainProfile } from './scoring';

const base: StrainProfile = {
  id: 'ref',
  seedType: 'Photoperiod',
  sativaRatio: 60,
  odorLevel: 'low',
  easeEasy: 80,
  easeHard: 10,
  durationWeeks: 9,
  heightCm: 100,
  yieldIndoorGm2: 400,
  yieldOutdoorGPlant: 300,
  traits: { 'flavor:pine': 20, 'flavor:earthy': 10, 'effect:relaxed': 30 },
};

const profile = (overrides: Partial<StrainProfile>): StrainProfile => ({
  ...base,
  ...overrides,
});

test('a strain is maximally similar to itself', () => {
  assert.ok(strainSimilarity(base, base) > 0.99);
});

test('shared traits outrank unrelated ones', () => {
  const twin = profile({
    id: 'twin',
    traits: { 'flavor:pine': 20, 'flavor:earthy': 10, 'effect:relaxed': 30 },
  });
  const unrelated = profile({
    id: 'unrelated',
    traits: { 'flavor:mint': 20, 'flavor:citrus': 10, 'effect:energetic': 30 },
  });

  assert.ok(
    strainSimilarity(base, twin) > strainSimilarity(base, unrelated),
    'twin should be more similar than unrelated'
  );
});

test('sativa distance reduces similarity', () => {
  const near = profile({ id: 'near', sativaRatio: 65 });
  const far = profile({ id: 'far', sativaRatio: 5 });

  assert.ok(strainSimilarity(base, near) > strainSimilarity(base, far));
});

test('seed type mismatch costs less than an outright difference', () => {
  const sameSeed = profile({ id: 'same', seedType: 'Photoperiod' });
  const otherSeed = profile({ id: 'other', seedType: 'Autoflower' });

  assert.equal(strainSimilarity(base, sameSeed), strainSimilarity(base, base));
  assert.ok(strainSimilarity(base, otherSeed) < strainSimilarity(base, base));
});

test('missing scalar data is neutral, not zero', () => {
  // A strain with unknown sativa ratio should not be punished as if it were the
  // opposite extreme.
  const unknown = profile({ id: 'unknown', sativaRatio: null });
  const far = profile({ id: 'far', sativaRatio: 0 });
  const same = profile({ id: 'same', sativaRatio: 60 });

  const unknownScore = strainSimilarity(base, unknown);
  assert.ok(unknownScore > strainSimilarity(base, far));
  assert.ok(unknownScore < strainSimilarity(base, same));
});

test('similarity stays within 0..1', () => {
  const weird = profile({
    id: 'weird',
    sativaRatio: 0,
    durationWeeks: 20,
    easeEasy: 0,
    traits: { 'flavor:mint': 100 },
  });

  const score = strainSimilarity(base, weird);
  assert.ok(score >= 0 && score <= 1, `expected 0..1, got ${score}`);
});
