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
  // ~25.6% share. The curve must never repivot on a threshold, so this is
  // checked as a monotonic midpoint rather than a target constant.
  assert.ok(strong > 0.5 && strong < 1, `expected an interior score, got ${strong}`);
});

test('a higher flavor share always scores higher, with no saturation', () => {
  // The bug this guards: `share / 32` clamped at 1 made 32% and 44% identical,
  // so the strain with the highest berry share ranked below its peers.
  const at = (share: number) =>
    scoreCriterion(
      profile({
        traits: {
          'flavor:berries': share,
          'flavor:sweet': 100 - share,
        },
      }),
      { type: 'flavor', values: ['berries'] }
    );

  const shares = [10, 20, 32, 36, 40, 44, 60, 90];
  for (let i = 1; i < shares.length; i++) {
    assert.ok(
      at(shares[i]) > at(shares[i - 1]),
      `${shares[i]}% should outrank ${shares[i - 1]}%`
    );
  }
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

test('duration preference tracks harvest weeks', () => {
  const fast = scoreCriterion(profile({ durationWeeks: 8, seedType: 'Autoflower' }), {
    type: 'duration',
    values: ['any'],
  });
  const slow = scoreCriterion(profile({ durationWeeks: 12, seedType: 'Autoflower' }), {
    type: 'duration',
    values: ['any'],
  });
  assert.ok(fast > slow);
});

test('photoperiod duration is scored on the harvest clock', () => {
  // 8 weeks of flowering means ~12 weeks to harvest, so it must not outrank an
  // 8-week autoflower despite the identical catalog number.
  const photo = scoreCriterion(
    profile({ durationWeeks: 8, seedType: 'Photoperiod' }),
    { type: 'duration', values: ['any'] }
  );
  const auto = scoreCriterion(
    profile({ durationWeeks: 8, seedType: 'Autoflower' }),
    { type: 'duration', values: ['any'] }
  );
  assert.ok(auto > photo);

  // ...and the conversion is the four-week veg floor, not a bigger fudge.
  const photoAt12 = scoreCriterion(
    profile({ durationWeeks: 12, seedType: 'Autoflower' }),
    { type: 'duration', values: ['any'] }
  );
  assert.ok(Math.abs(photo - photoAt12) < 0.001);
});

test('a seed type criterion excludes the other type outright', () => {
  const auto = profile({ id: 'auto', seedType: 'Autoflower' });
  const photo = profile({ id: 'photo', seedType: 'Photoperiod' });

  const autosOnly = rankMatches([auto, photo], [
    { type: 'autoflower', values: ['any'] },
  ]);
  assert.deepEqual(autosOnly.map((r) => r.strainId), ['auto']);

  const photosOnly = rankMatches([auto, photo], [
    { type: 'photoperiod', values: ['any'] },
  ]);
  assert.deepEqual(photosOnly.map((r) => r.strainId), ['photo']);
});

test('both type criteria describe the union, not an empty set', () => {
  const auto = profile({ id: 'auto', seedType: 'Autoflower' });
  const photo = profile({ id: 'photo', seedType: 'Photoperiod' });

  const both = rankMatches([auto, photo], [
    { type: 'autoflower', values: ['any'] },
    { type: 'photoperiod', values: ['any'] },
  ]);
  assert.equal(both.length, 2, 'both types are included');
});

test('mixed types lean toward the reference type at equal speed', () => {
  // Both are 10 weeks to harvest: one auto, one 6-week flowering photo.
  const auto = profile({ id: 'auto', seedType: 'Autoflower', durationWeeks: 10 });
  const photo = profile({
    id: 'photo',
    seedType: 'Photoperiod',
    durationWeeks: 6,
  });

  const autoReference = profile({ id: 'ref', seedType: 'Autoflower' });

  const withAutoReference = rankMatches([auto, photo], [
    { type: 'duration', values: ['any'] },
  ], autoReference);
  assert.equal(withAutoReference[0].strainId, 'auto', 'same type leans ahead');

  const photoReference = profile({ id: 'ref', seedType: 'Photoperiod' });
  const withPhotoReference = rankMatches([auto, photo], [
    { type: 'duration', values: ['any'] },
  ], photoReference);
  assert.equal(withPhotoReference[0].strainId, 'photo');
});

test('speed is not ranked against a reference of the opposite seed type', () => {
  // The reference is an autoflower but the run forces photoperiods. Only the
  // other criteria may separate the candidates; the speed score is skipped.
  const fastPhoto = profile({
    id: 'fast-photo',
    seedType: 'Photoperiod',
    durationWeeks: 7,
    traits: { 'flavor:berries': 5, 'flavor:sweet': 40 },
  });
  const slowerPhoto = profile({
    id: 'slower-photo',
    seedType: 'Photoperiod',
    durationWeeks: 11,
    traits: { 'flavor:berries': 40, 'flavor:sweet': 5 },
  });
  const autoReference = profile({
    id: 'ref',
    seedType: 'Autoflower',
    traits: { 'flavor:berries': 40 },
  });

  const results = rankMatches(
    [fastPhoto, slowerPhoto],
    [
      { type: 'duration', values: ['any'] },
      { type: 'photoperiod', values: ['any'] },
      { type: 'flavor', values: ['berries'] },
    ],
    autoReference
  );

  // The slower photo wins on the flavour criterion, proving duration did not
  // decide it.
  assert.equal(results[0].strainId, 'slower-photo');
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

test('equal display percentages are ordered by the unrounded score', () => {
  // 36% and 38% shares both round to 97. Sorting on the displayed integer let
  // the weaker strain rank first whenever it happened to come first in the list.
  const at = (share: number, id: string) =>
    profile({
      id,
      traits: { 'flavor:berries': share, 'flavor:sweet': 100 - share },
    });

  const results = rankMatches(
    [at(36, 'weaker'), at(38, 'stronger')],
    [{ type: 'flavor', values: ['berries'] }]
  );

  assert.equal(results[0].strainId, 'stronger');
});

test('a genuine tie breaks toward the strain where the note is prominent', () => {
  // Both strains report citrus at exactly 24% of their flavor profile, so the
  // share score is identical. The difference is position: citrus is the leading
  // note in one and a supporting note in the other.
  const supporting = profile({
    id: 'supporting',
    // sweet 44, pine 32, citrus 24 -> citrus is third.
    traits: { 'flavor:citrus': 24, 'flavor:pine': 32, 'flavor:sweet': 44 },
  });
  const leading = profile({
    id: 'leading',
    // sweet 52, citrus 24, pine 24 -> citrus is effectively top-tier.
    traits: { 'flavor:citrus': 24, 'flavor:pine': 24, 'flavor:sweet': 52 },
  });

  const results = rankMatches([supporting, leading], [
    { type: 'flavor', values: ['citrus'] },
  ]);

  assert.equal(results[0].strainId, 'leading');
  // Same share, so the displayed percentage must stay identical...
  assert.equal(results[0].matchPercent, results[1].matchPercent);
  // ...the difference is only in order, not in what the user is told.
});

test('balance prefers the closest sativa ratio', () => {
  // sativaRatio is a sativa share: 20 means mostly indica.
  const mostlyIndica = profile({ id: 'indica', sativaRatio: 20 });
  const mostlySativa = profile({ id: 'sativa', sativaRatio: 80 });
  const nearSativa = profile({ id: 'near', sativaRatio: 75 });

  const towardsSativa = rankMatches([mostlyIndica, nearSativa, mostlySativa], [
    { type: 'balance', values: ['85'] },
  ]);

  assert.equal(towardsSativa[0].strainId, 'sativa');
  assert.ok(
    towardsSativa.findIndex((r) => r.strainId === 'near') <
      towardsSativa.findIndex((r) => r.strainId === 'indica')
  );
});

test('balance treats a missing ratio as neutral, not worst', () => {
  const far = profile({ id: 'far', sativaRatio: 5 });
  const unknown = profile({ id: 'unknown', sativaRatio: null });

  const results = rankMatches([far, unknown], [
    { type: 'balance', values: ['100'] },
  ]);

  const unknownScore = results.find((r) => r.strainId === 'unknown')!;
  const farScore = results.find((r) => r.strainId === 'far')!;
  assert.equal(unknownScore.traitScores.balance, 0.5);
  assert.ok(unknownScore.traitScores.balance! > farScore.traitScores.balance!);
});

test('yield ranks both seed types on one levelled scale without saturating', () => {
  const bestAuto = profile({
    id: 'best-auto',
    seedType: 'Autoflower',
    yieldOutdoorGPlant: 230,
  });
  const weakPhoto = profile({
    id: 'weak-photo',
    seedType: 'Photoperiod',
    yieldOutdoorGPlant: 610,
  });
  const midPhoto = profile({
    id: 'mid-photo',
    seedType: 'Photoperiod',
    yieldOutdoorGPlant: 950,
  });
  const biggestPhoto = profile({
    id: 'biggest-photo',
    seedType: 'Photoperiod',
    yieldOutdoorGPlant: 1650,
  });

  const results = rankMatches(
    [bestAuto, weakPhoto, midPhoto, biggestPhoto],
    [{ type: 'yield', values: ['any'] }]
  );
  assert.deepEqual(
    results.map((r) => r.strainId),
    ['biggest-photo', 'mid-photo', 'best-auto', 'weak-photo']
  );

  // The top of the catalog must not flatten into ties.
  const byId = new Map(results.map((r) => [r.strainId, r.traitScores.yield!]));
  assert.ok(byId.get('biggest-photo')! > byId.get('mid-photo')!);
  assert.ok(byId.get('mid-photo')! > byId.get('weak-photo')!);
});

test('yield scores are monotonic in grams within a seed type', () => {
  const at = (grams: number) =>
    scoreCriterion(profile({ yieldOutdoorGPlant: grams }), {
      type: 'yield',
      values: ['any'],
    });

  const grams = [150, 300, 610, 950, 1300, 1650];
  for (let i = 1; i < grams.length; i += 1) {
    assert.ok(
      at(grams[i]) > at(grams[i - 1]),
      `${grams[i]} g should outrank ${grams[i - 1]} g`
    );
  }
});

test('height ranks both seed types on one levelled compactness scale', () => {
  const compactAuto = profile({
    id: 'compact-auto',
    seedType: 'Autoflower',
    heightCm: 60,
  });
  const typicalAuto = profile({
    id: 'typical-auto',
    seedType: 'Autoflower',
    heightCm: 92,
  });
  const typicalPhoto = profile({
    id: 'typical-photo',
    seedType: 'Photoperiod',
    heightCm: 110,
  });
  const tallPhoto = profile({
    id: 'tall-photo',
    seedType: 'Photoperiod',
    heightCm: 144,
  });

  const results = rankMatches(
    [tallPhoto, typicalPhoto, typicalAuto, compactAuto],
    [{ type: 'height', values: ['any'] }]
  );
  assert.deepEqual(
    results.map((r) => r.strainId),
    ['compact-auto', 'typical-auto', 'typical-photo', 'tall-photo']
  );
});

test('yield and height still rank when the reference is the other seed type', () => {
  // Speed is skipped across types because the clocks differ, but yield and
  // height share one unit and one levelled scale, so they must still decide
  // the order.
  const autoReference = profile({ id: 'ref', seedType: 'Autoflower' });
  const heavyPhoto = profile({
    id: 'heavy-photo',
    seedType: 'Photoperiod',
    yieldOutdoorGPlant: 1300,
  });
  const lightPhoto = profile({
    id: 'light-photo',
    seedType: 'Photoperiod',
    yieldOutdoorGPlant: 610,
  });

  const results = rankMatches(
    [lightPhoto, heavyPhoto],
    [
      { type: 'photoperiod', values: ['any'] },
      { type: 'yield', values: ['any'] },
    ],
    autoReference
  );
  assert.equal(results[0].strainId, 'heavy-photo');
  assert.ok(results[0].traitScores.yield! > results[1].traitScores.yield!);
});
