import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHuberConsensus,
  getEffectiveSativaRatio,
  sativaSamplesToVotes,
} from './balance';

test('Huber consensus matches the mockup and resists sativa-leaning outliers', () => {
  // Same smoke-report votes the mockup uses for Afghan Kush Auto: raw mean is
  // ~67% Indica, Huber consensus is ~77% Indica (less Sativa-biased).
  const consensus = computeHuberConsensus([
    { indicaPercent: 0, count: 3 },
    { indicaPercent: 20, count: 1 },
    { indicaPercent: 40, count: 1 },
    { indicaPercent: 60, count: 2 },
    { indicaPercent: 70, count: 2 },
    { indicaPercent: 75, count: 2 },
    { indicaPercent: 80, count: 1 },
    { indicaPercent: 85, count: 4 },
    { indicaPercent: 90, count: 3 },
    { indicaPercent: 95, count: 2 },
    { indicaPercent: 100, count: 2 },
  ]);
  assert.equal(Math.round(consensus.rawMean), 67);
  assert.equal(Math.round(consensus.huberMean), 77);
  assert.ok(consensus.huberMean > consensus.rawMean);
});

test('effective sativa ratio uses weighted consensus and falls back cleanly', () => {
  // Two 100% Sativa votes out of five drag the raw average up; Huber keeps the
  // consensus near the three 20% Sativa votes.
  const samples = [100, 100, 20, 20, 20];
  const rawMean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
  const effective = getEffectiveSativaRatio(null, samples);
  assert.ok(effective !== null);
  assert.ok(effective < rawMean);

  assert.equal(getEffectiveSativaRatio(65, []), 65);
  assert.equal(getEffectiveSativaRatio(65, null), 65);
  assert.equal(getEffectiveSativaRatio(null, []), null);

  const votes = sativaSamplesToVotes([25, 30]);
  assert.equal(votes.length, 2);
  assert.equal(votes[0].indicaPercent, 75);
});
