'use client';

import type { ChartedTrait } from './charts/comparison-chart-stack';

/**
 * Small line icons for the results-panel view switcher.
 *
 * The project has no icon dependency; these are drawn on the same 24-unit grid
 * with the same rounded 1.8 stroke as the inline icons elsewhere in the finder,
 * so one visual family covers list view and every charted trait.
 */

interface IconProps {
  className?: string;
}

const baseProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

export function ListViewIcon({ className = '' }: IconProps) {
  return (
    <svg {...baseProps} className={className}>
      <path d="M8 6h12M8 12h12M8 18h12" />
      <circle cx="4" cy="6" r="1" fill="currentColor" stroke="none" />
      <circle cx="4" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="4" cy="18" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Flavor profile — a pie chart with a lifted slice. */
export function FlavorViewIcon({ className = '' }: IconProps) {
  return (
    <svg {...baseProps} className={className}>
      <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
      <path d="M22 12A10 10 0 0 0 12 2v10h10z" />
    </svg>
  );
}

/** Effects — a radar polygon inside its ring. */
export function EffectsViewIcon({ className = '' }: IconProps) {
  return (
    <svg {...baseProps} className={className}>
      <path d="M12 3 20 7.5v9L12 21l-8-4.5v-9L12 3z" />
      <path
        d="M12 7.5 16 10v4l-4 2.5L8 14v-4l4-2.5z"
        fill="currentColor"
        fillOpacity="0.16"
      />
    </svg>
  );
}

/** Effects balance — a spectrum line with the balance pin. */
export function BalanceViewIcon({ className = '' }: IconProps) {
  return (
    <svg {...baseProps} className={className}>
      <path d="M3 12h18" />
      <path d="M5 9v6M19 9v6" />
      <path d="M12 5v14" />
      <circle cx="12" cy="12" r="2.6" fill="currentColor" />
    </svg>
  );
}

/** Yield — a harvest weight. */
export function YieldViewIcon({ className = '' }: IconProps) {
  return (
    <svg {...baseProps} className={className}>
      <circle cx="12" cy="5" r="2.4" />
      <path d="M7 8h10l2 12H5L7 8z" />
    </svg>
  );
}

/** Duration — a clock. */
export function DurationViewIcon({ className = '' }: IconProps) {
  return (
    <svg {...baseProps} className={className}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  );
}

/** Height — a vertical measure with end caps. */
export function HeightViewIcon({ className = '' }: IconProps) {
  return (
    <svg {...baseProps} className={className}>
      <path d="M8 4h8M8 20h8M12 4v16" />
      <path d="M9.5 6.5 12 4l2.5 2.5M9.5 17.5 12 20l2.5-2.5" />
    </svg>
  );
}

/** Low odor — a breeze carrying the smell away. */
export function LowOdorViewIcon({ className = '' }: IconProps) {
  return (
    <svg {...baseProps} className={className}>
      <path d="M3 8h10a2.5 2.5 0 1 0-2.5-2.5" />
      <path d="M3 12h14.5a2.5 2.5 0 1 1-2.5 2.5" />
      <path d="M3 16h8a2.2 2.2 0 1 1-2.2 2.2" />
    </svg>
  );
}

/** Grow difficulty — a seedling. */
export function EaseViewIcon({ className = '' }: IconProps) {
  return (
    <svg {...baseProps} className={className}>
      <path d="M12 20v-8" />
      <path d="M12 12c0-3 2.2-5 5.5-5 0 3.2-2.2 5-5.5 5z" />
      <path d="M12 15c0-2.4-1.8-4-4.5-4 0 2.5 1.8 4 4.5 4z" />
      <path d="M8 20h8" />
    </svg>
  );
}

export function TraitViewIcon({
  trait,
  className = '',
}: IconProps & { trait: ChartedTrait }) {
  switch (trait) {
    case 'flavor':
      return <FlavorViewIcon className={className} />;
    case 'effects':
      return <EffectsViewIcon className={className} />;
    case 'balance':
      return <BalanceViewIcon className={className} />;
    case 'yield':
      return <YieldViewIcon className={className} />;
    case 'duration':
      return <DurationViewIcon className={className} />;
    case 'height':
      return <HeightViewIcon className={className} />;
    case 'low-odor':
      return <LowOdorViewIcon className={className} />;
    case 'ease':
      return <EaseViewIcon className={className} />;
  }
}
