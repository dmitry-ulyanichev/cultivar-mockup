import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDurationLabel,
  formatMediaStage,
  formatReviewCountLabel,
  getBalanceLabel,
  getOdorSummary,
} from './strain-display';

test('balance label keeps 45/55 and 50/50 balanced and drops percentages', () => {
  assert.equal(getBalanceLabel({ sativaRatio: 50 }), 'Balanced hybrid');
  assert.equal(getBalanceLabel({ sativaRatio: 45 }), 'Balanced hybrid');
  assert.equal(getBalanceLabel({ sativaRatio: 40 }), 'Indica-dominant');
  assert.equal(getBalanceLabel({ sativaRatio: 75 }), 'Sativa-dominant');
  assert.equal(getBalanceLabel({ sativaRatio: null }), null);
});

test('review count floors to the headline tiers', () => {
  assert.equal(formatReviewCountLabel(5), '5+ reviews');
  assert.equal(formatReviewCountLabel(9), '5+ reviews');
  assert.equal(formatReviewCountLabel(10), '10+ reviews');
  assert.equal(formatReviewCountLabel(19), '10+ reviews');
  assert.equal(formatReviewCountLabel(20), '20+ reviews');
  assert.equal(formatReviewCountLabel(49), '20+ reviews');
  assert.equal(formatReviewCountLabel(50), '50+ reviews');
  assert.equal(formatReviewCountLabel(99), '50+ reviews');
  assert.equal(formatReviewCountLabel(100), '100+ reviews');
  assert.equal(formatReviewCountLabel(499), '100+ reviews');
  assert.equal(formatReviewCountLabel(500), '500+ reviews');
  assert.equal(formatReviewCountLabel(1200), '500+ reviews');
  assert.equal(formatReviewCountLabel(1), '1 review');
  assert.equal(formatReviewCountLabel(0), null);
});

test('odor level maps to Mild, Average, Strong', () => {
  assert.equal(getOdorSummary('low')?.label, 'Mild');
  assert.equal(getOdorSummary('Medium')?.label, 'Average');
  assert.equal(getOdorSummary('HIGH')?.label, 'Strong');
  assert.equal(getOdorSummary(null), null);
});

test('media stage enum becomes a readable label', () => {
  assert.equal(formatMediaStage('harvest'), 'Harvest');
  assert.equal(formatMediaStage('veg'), 'Vegetative');
  assert.equal(formatMediaStage(null), null);
});

test('video durations format as m:ss', () => {
  assert.equal(formatDurationLabel(24), '0:24');
  assert.equal(formatDurationLabel(125), '2:05');
  assert.equal(formatDurationLabel(null), null);
});
