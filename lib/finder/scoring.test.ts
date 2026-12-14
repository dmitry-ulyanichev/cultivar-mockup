import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  rankMatches,
  scoreCriterion,
  type StrainProfile,
} from './scoring';

const base: StrainProfile = {
  id: 'strain-1',
  seedType: 'Photoperiod',
  sativaRatio: 50,
  odorLevel: 'medium',
  easeEasy: 50,
  easeHard: 20,
  durationWeeks: 10,
  heightCm: 100,
  yieldIndoorGm2: 400,
  yieldOutdoorGPlant: 300,
  traits: {
    'flavor:berries': 20,
    'flavor:earthy': 5,
    'effect:relaxed': 30,
    'effect:energetic': 2,
  },
};

const profile = (overrides: Partial<StrainProfile>): StrainProfile => ({
  ...base,
  ...overrides,
});

test('flavor score rises with mention share', () => {
  const strong = scoreCriterion(profile({ traits: { 'flavor:berries': 10, 'flavor:earthy': 29 } }), {
    type: 'flavor',
    values: ['berries'],
  });
  const weak = scoreCriterion(profile({ traits: { 'flavor:berries': 2, 'flavor:earthy': 40 } }), {
    type: 'flavor',
    values: ['berries'],
  });

  assert.ok(strong > weak, `expected ${strong} > ${weak}`);
  // ~25.6% share of flavor mentions sits just under the 32% "strong" threshold.
  assert.ok(Math.abs(strong - 0.8) < 0.01, `expected ~0.8, got ${strong}`);
});

test('flavor score is capped at 1', () => {
  const score = scoreCriterion(
    profile({ traits: { 'flavor:berries': 100 } }),
    { type: 'flavor', values: ['berries'] }
  );
  assert.equal(score, 1);
});

test('low odor penalizes smelly strains', () => {
  const low = scoreCriterion(profile({ odorLevel: 'low' }), { type: 'low-odor', values: [] });
  const high = scoreCriterion(profile({ odorLevel: 'high' }), { type: 'low-odor', values: [] });
  assert.ok(low > high);
});

test('autoflower preference favors autoflower strains', () => {
  const auto = scoreCriterion(profile({ seedType: 'Autoflower' }), {
    type: 'autoflower',
    values: [],
  });
  const photo = scoreCriterion(profile({ seedType: 'Photoperiod' }), {
    type: 'autoflower',
    values: [],
  });
  assert.equal(auto, 1);
  assert.ok(photo < 0.5);
});

test('duration preference tracks weeks', () => {
  const fast = scoreCriterion(profile({ durationWeeks: 8 }), {
    type: 'duration',
    values: ['express'],
  });
  const slow = scoreCriterion(profile({ durationWeeks: 14 }), {
    type: 'duration',
    values: ['express'],
  });
  assert.ok(fast > slow);
});

test('rankMatches returns nothing without criteria', () => {
  assert.deepEqual(rankMatches([base], []), []);
});

test('rankMatches orders by match percentage and stays in band', () => {
  const good = profile({
    id: 'good',
    odorLevel: 'low',
    easeEasy: 90,
    easeHard: 2,
    traits: { 'flavor:berries': 50 },
  });
  const bad = profile({
    id: 'bad',
    odorLevel: 'high',
    easeEasy: 5,
    easeHard: 90,
    traits: { 'flavor:berries': 0, 'flavor:earthy': 50 },
  });

  const results = rankMatches([bad, good], [
    { type: 'flavor', values: ['berries'] },
    { type: 'low-odor', values: [] },
    { type: 'ease', values: [] },
  ]);

  assert.equal(results.length, 2);
  assert.equal(results[0].strainId, 'good');
  for (const result of results) {
    assert.ok(result.matchPercent >= 42 && result.matchPercent <= 98);
  }
});

test('trait scores are reported per criterion for explainability', () => {
  const [result] = rankMatches([base], [{ type: 'low-odor', values: [] }]);
  assert.equal(typeof result.traitScores['low-odor'], 'number');
});
