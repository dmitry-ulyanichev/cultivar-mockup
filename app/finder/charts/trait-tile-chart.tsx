'use client';

import type { FinderStrainSummary } from '@/lib/finder/types';
import { durationMeasure } from '@/lib/finder/duration';
import type { ChartedTrait } from './comparison-chart-stack';
import { BalanceRidgeChart } from './balance-ridge-chart';
import { DurationRidgeChart } from './duration-ridge-chart';
import { EaseStackedBar } from './ease-stacked-bar';
import { EffectsRadarChart } from './effects-radar-chart';
import { FlavorTilePie } from './flavor-pie-chart';
import { GrowMetricRidgeChart } from './grow-metric-ridge-chart';
import { OdorStackedBar } from './odor-stacked-bar';

/**
 * One chart inside a comparison tile: the selected trait axis for a single
 * strain. Shared scales are computed once by the tile view so tiles read
 * against the same axis, just like the paired stack does.
 */

export interface RidgeScale {
  min: number;
  max: number;
  ticks: number[];
}

interface Props {
  trait: ChartedTrait;
  strain: FinderStrainSummary;
  isReference: boolean;
  /** Selected values for the active criterion (used to highlight notes/effects). */
  highlightedValues: string[];
  effectScaleMax: number;
  yieldScale: RidgeScale;
  heightScale: RidgeScale;
  durationScale: RidgeScale;
  hoveredFlavor: string | null;
  onHoverFlavor: (flavor: string | null) => void;
}

const MATCH_ACCENT = '#34D399';
const REFERENCE_ACCENT = '#60A5FA';

export function TraitTileChart({
  trait,
  strain,
  isReference,
  highlightedValues,
  effectScaleMax,
  yieldScale,
  heightScale,
  durationScale,
  hoveredFlavor,
  onHoverFlavor,
}: Props) {
  const accentColor = isReference ? REFERENCE_ACCENT : MATCH_ACCENT;
  const traits = strain.traits ?? {};

  switch (trait) {
    case 'flavor':
      return (
        <FlavorTilePie
          strainName={strain.name}
          traits={traits}
          highlightedFlavors={highlightedValues}
          hovered={hoveredFlavor}
          onHover={onHoverFlavor}
        />
      );

    case 'effects':
      return (
        <div className="flex flex-col items-center">
          <EffectsRadarChart
            strainName={strain.name}
            traits={traits}
            highlightedEffects={highlightedValues}
            compact
            scaleMax={effectScaleMax}
            minimal
          />
        </div>
      );

    case 'balance':
      return (
        <BalanceRidgeChart
          sativaRatio={strain.sativaRatio ?? 50}
          samples={strain.distributions?.sativaPercent}
        />
      );

    case 'ease':
      return <EaseStackedBar ease={strain.ease ?? null} />;

    case 'duration':
      return (
        <DurationRidgeChart
          durationWeeks={strain.durationWeeks}
          samples={strain.distributions?.durationWeeks}
          measure={durationMeasure(strain.seedType)}
          accentColor={accentColor}
          scale={durationScale}
        />
      );

    case 'yield':
      return (
        <GrowMetricRidgeChart
          value={strain.yieldGPlant}
          samples={strain.distributions?.yieldGPlant}
          unit="g/plant"
          label="Yield per Plant Indoors"
          accentColor={accentColor}
          scale={yieldScale}
          higherIsBetter
        />
      );

    case 'height':
      return (
        <GrowMetricRidgeChart
          value={strain.heightCm}
          samples={strain.distributions?.heightCm}
          unit="cm"
          label="Plant Height Indoors"
          accentColor={accentColor}
          scale={heightScale}
          higherIsBetter={false}
        />
      );

    case 'low-odor':
      return <OdorStackedBar odorLevel={strain.odorLevel} />;
  }
}
