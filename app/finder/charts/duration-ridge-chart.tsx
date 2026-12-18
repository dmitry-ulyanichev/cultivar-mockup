'use client';

import { useId, useMemo, useRef, useState } from 'react';
import { getWeeksScale } from '@/lib/finder/duration';
import { roundCoord, sampleQuantile } from '@/lib/finder/charts';

/**
 * Duration ridge, the finder's port of the mockup's `DensityRangeBar`.
 *
 * When approved opinions carry grower cycle or flowering days, the ridge is
 * drawn from those measurements with the mockup's weekly bandwidth. Strains
 * without them fall back to a synthetic spread around the catalog duration: a
 * smooth curve, a typical band, an average pin. The hover readout stays
 * density-based ("Typical range", "Less common").
 *
 * Each chart is labelled with the metric its seed type actually uses —
 * seed-to-harvest for autoflowers, flowering for photoperiods — because those
 * are different clocks and a bare number would imply otherwise.
 */

const VIEW_W = 460;
const VIEW_H = 132;
const PAD_X = 10;
const RIDGE_TOP = 26;
const BASE_Y = 100;
const PLOT_W = VIEW_W - PAD_X * 2;
const PEAK_H = BASE_Y - RIDGE_TOP;

const MAX_WIDTH = 460;

/** The synthetic spread around the catalog duration, in weeks. */
const SPREAD_OFFSETS = [
  { offset: -1.5, weight: 1 },
  { offset: -1, weight: 2 },
  { offset: -0.5, weight: 4 },
  { offset: 0, weight: 6 },
  { offset: 0.5, weight: 5 },
  { offset: 1, weight: 3 },
  { offset: 1.5, weight: 1 },
];

const BANDWIDTH = 0.55;

function weightedPercentile(
  points: Array<{ value: number; weight: number }>,
  fraction: number
): number {
  const sorted = [...points].sort((a, b) => a.value - b.value);
  const total = sorted.reduce((sum, point) => sum + point.weight, 0);
  if (total <= 0) return 0;
  const target = total * fraction;
  let cumulative = 0;
  for (const point of sorted) {
    cumulative += point.weight;
    if (cumulative >= target) return point.value;
  }
  return sorted[sorted.length - 1].value;
}

function formatWeeks(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function DurationRidgeChart({
  durationWeeks,
  samples,
  measure,
  accentColor,
  scale,
}: {
  /** Catalog duration in weeks, in this strain's own metric. */
  durationWeeks: number | null;
  /** Approved grower durations in weeks, on the same metric clock. */
  samples?: number[];
  /** "Seed-to-harvest" or "Flowering", from the strain's seed type. */
  measure: string;
  accentColor: string;
  /** Shared axis so paired charts are comparable. */
  scale: { min: number; max: number; ticks: number[] };
}) {
  const uid = useId();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverWeeks, setHoverWeeks] = useState<number | null>(null);

  const spread = useMemo(() => {
    if (durationWeeks === null) {
      return {
        points: [],
        totalWeight: 0,
        typicalLow: 0,
        typicalHigh: 0,
        bandwidth: BANDWIDTH,
      };
    }
    const cleanSamples = (samples ?? []).filter((value) =>
      Number.isFinite(value)
    );
    if (cleanSamples.length >= 2) {
      return {
        points: cleanSamples.map((value) => ({ value, weight: 1 })),
        totalWeight: cleanSamples.length,
        typicalLow: sampleQuantile(cleanSamples, 0.25),
        typicalHigh: sampleQuantile(cleanSamples, 3 / 4),
        bandwidth: 0.68,
      };
    }
    const points = SPREAD_OFFSETS.map(({ offset, weight }) => ({
      value: Math.max(0, durationWeeks + offset),
      weight,
    }));
    return {
      points,
      totalWeight: points.reduce((sum, point) => sum + point.weight, 0),
      typicalLow: weightedPercentile(points, 0.25),
      typicalHigh: weightedPercentile(points, 0.75),
      bandwidth: BANDWIDTH,
    };
  }, [durationWeeks, samples]);

  const span = Math.max(0.001, scale.max - scale.min);

  const { areaPath, strokePath, densityAt } = useMemo(() => {
    const evalDensity = (x: number) => {
      let sum = 0;
      for (const point of spread.points) {
        const z = (x - point.value) / spread.bandwidth;
        sum += point.weight * Math.exp(-0.5 * z * z);
      }
      return sum / spread.totalWeight;
    };

    const steps = 140;
    const samples: Array<{ x: number; density: number }> = [];
    let maxDensity = 0;
    for (let i = 0; i <= steps; i += 1) {
      const x = scale.min + (span * i) / steps;
      const density = evalDensity(x);
      if (density > maxDensity) maxDensity = density;
      samples.push({ x, density });
    }

    const safeMax = maxDensity > 0 ? maxDensity : 1;
    const toX = (value: number) =>
      PAD_X + ((value - scale.min) / span) * PLOT_W;

    const line = samples
      .map((sample, index) => {
        const x = toX(sample.x);
        const y = BASE_Y - (sample.density / safeMax) * PEAK_H;
        return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
      })
      .join(' ');

    return {
      strokePath: line,
      areaPath: `${line} L ${(PAD_X + PLOT_W).toFixed(2)} ${BASE_Y} L ${PAD_X} ${BASE_Y} Z`,
      densityAt: (value: number) => evalDensity(value) / safeMax,
    };
  }, [spread, scale.min, scale.max, span]);

  const toX = (value: number) => PAD_X + ((value - scale.min) / span) * PLOT_W;

  if (durationWeeks === null) {
    return (
      <div className="flex w-full flex-col gap-1.5">
        <p className="text-xs text-mist-500">No duration on record.</p>
      </div>
    );
  }

  const avgX = toX(durationWeeks);
  const avgY = BASE_Y - densityAt(durationWeeks) * PEAK_H;

  const typicalX1 = toX(spread.typicalLow);
  const typicalX2 = toX(spread.typicalHigh);
  const typicalY1 = BASE_Y - densityAt(spread.typicalLow) * PEAK_H;
  const typicalY2 = BASE_Y - densityAt(spread.typicalHigh) * PEAK_H;

  const hoverX = hoverWeeks === null ? null : toX(hoverWeeks);
  const hoverY =
    hoverWeeks === null ? null : BASE_Y - densityAt(hoverWeeks) * PEAK_H;

  const hoverDetail = (() => {
    if (hoverWeeks === null) return null;
    // Hover snaps to half-week steps; half a step catches the white pin even
    // when the catalog duration falls between steps.
    if (Math.abs(hoverWeeks - durationWeeks) <= 0.25) return 'Reported average';
    const inTypical =
      hoverWeeks >= spread.typicalLow && hoverWeeks <= spread.typicalHigh;
    if (inTypical) return 'Typical';
    const density = densityAt(hoverWeeks);
    if (density >= 0.78) return 'Peak likelihood';
    return density >= 0.22 ? 'Less common' : 'Rarely reported';
  })();

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const svgX = ((event.clientX - rect.left) / rect.width) * VIEW_W;
    const raw = scale.min + ((svgX - PAD_X) / PLOT_W) * span;
    const clamped = Math.max(scale.min, Math.min(scale.max, raw));
    // Half-week steps: growers talk in whole weeks, occasionally halves.
    setHoverWeeks(Math.round(clamped * 2) / 2);
  };

  const isHovering = hoverWeeks !== null;

  const badgeText = `avg ${formatWeeks(durationWeeks)} wks`;
  const badgeWidth = Math.max(66, badgeText.length * 6.6 + 16);
  const badgeHeight = 20;
  const badgeX = Math.max(
    PAD_X,
    Math.min(VIEW_W - PAD_X - badgeWidth, avgX - badgeWidth / 2)
  );
  const badgeY = Math.max(0, avgY - badgeHeight - 8);

  const tailGradientId = `duration-tail-${uid}`;
  const coreGradientId = `duration-core-${uid}`;
  const coreClipId = `duration-core-clip-${uid}`;

  return (
    <div className="flex w-full flex-col gap-1.5">
      {/* Live readout, the same first line the other ridges use. The heading
          above carries the metric name, so there is no left subtitle. */}
      <div className="flex flex-wrap items-baseline justify-end gap-x-3 gap-y-0.5">
        <span className="shrink-0 font-mono text-xs tabular-nums">
          {isHovering && hoverDetail && hoverWeeks !== null ? (
            <>
              <span className="font-semibold" style={{ color: accentColor }}>
                ~{formatWeeks(hoverWeeks)} wks
              </span>
              <span aria-hidden="true" className="px-1 text-mist-600">
                ·
              </span>
              <span className="text-mist-400">{hoverDetail}</span>
            </>
          ) : (
            <span className="font-semibold" style={{ color: accentColor }}>
              {formatWeeks(durationWeeks)} wks
            </span>
          )}
        </span>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        style={{ maxWidth: MAX_WIDTH }}
        className="h-auto w-full cursor-crosshair touch-none select-none overflow-visible"
        role="img"
        aria-label={`${measure} duration: ${formatWeeks(durationWeeks)} weeks, typical ${formatWeeks(spread.typicalLow)} to ${formatWeeks(spread.typicalHigh)} weeks.`}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerMove}
        onPointerLeave={() => setHoverWeeks(null)}
      >
        <defs>
          <linearGradient id={tailGradientId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id={coreGradientId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.46" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.22" />
          </linearGradient>
          <clipPath id={coreClipId}>
            <rect
              x={roundCoord(typicalX1)}
              y={0}
              width={roundCoord(Math.max(1, typicalX2 - typicalX1))}
              height={BASE_Y}
            />
          </clipPath>
        </defs>

        {scale.ticks.map((tick) => (
          <line
            key={`grid-${tick}`}
            x1={roundCoord(toX(tick))}
            y1={RIDGE_TOP - 4}
            x2={roundCoord(toX(tick))}
            y2={BASE_Y}
            stroke="rgba(255, 255, 255, 0.05)"
            strokeWidth={1}
          />
        ))}

        <path d={areaPath} fill={`url(#${tailGradientId})`} />
        <path
          d={areaPath}
          fill={`url(#${coreGradientId})`}
          clipPath={`url(#${coreClipId})`}
        />

        <line
          x1={roundCoord(typicalX1)}
          y1={roundCoord(typicalY1)}
          x2={roundCoord(typicalX1)}
          y2={BASE_Y}
          stroke={accentColor}
          strokeOpacity={0.42}
          strokeDasharray="2 3"
        />
        <line
          x1={roundCoord(typicalX2)}
          y1={roundCoord(typicalY2)}
          x2={roundCoord(typicalX2)}
          y2={BASE_Y}
          stroke={accentColor}
          strokeOpacity={0.42}
          strokeDasharray="2 3"
        />

        <path
          d={strokePath}
          fill="none"
          stroke={accentColor}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <line
          x1={PAD_X}
          y1={BASE_Y}
          x2={PAD_X + PLOT_W}
          y2={BASE_Y}
          stroke="rgba(255, 255, 255, 0.14)"
          strokeWidth={1.5}
        />

        <rect
          x={roundCoord(typicalX1)}
          y={BASE_Y - 2.2}
          width={roundCoord(Math.max(4, typicalX2 - typicalX1))}
          height={4.4}
          rx={2.2}
          fill={accentColor}
          opacity={0.95}
        />

        <g
          style={{
            opacity: isHovering ? 0.36 : 1,
            transition: 'opacity 140ms ease',
          }}
        >
          <line
            x1={roundCoord(avgX)}
            y1={roundCoord(avgY)}
            x2={roundCoord(avgX)}
            y2={BASE_Y + 3}
            stroke="#F3F5F8"
            strokeWidth={1.9}
            strokeLinecap="round"
          />
          <circle
            cx={roundCoord(avgX)}
            cy={roundCoord(avgY)}
            r={4.5}
            fill="#F3F5F8"
            stroke="#0D0F12"
            strokeWidth={1.8}
          />
          {!isHovering && (
            <>
              <rect
                x={roundCoord(badgeX)}
                y={roundCoord(badgeY)}
                width={roundCoord(badgeWidth)}
                height={roundCoord(badgeHeight)}
                rx={4.5}
                fill="#1C2230"
                stroke="rgba(255, 255, 255, 0.28)"
                strokeWidth={1}
              />
              <text
                x={roundCoord(badgeX + badgeWidth / 2)}
                y={roundCoord(badgeY + 13.5)}
                textAnchor="middle"
                fill="#F3F5F8"
                fontSize={10.5}
                fontWeight={600}
                fontFamily="JetBrains Mono, ui-monospace, monospace"
              >
                {badgeText}
              </text>
            </>
          )}
        </g>

        {isHovering && hoverX !== null && hoverY !== null && (
          <g className="pointer-events-none">
            <line
              x1={roundCoord(hoverX)}
              y1={RIDGE_TOP - 4}
              x2={roundCoord(hoverX)}
              y2={BASE_Y + 3}
              stroke={accentColor}
              strokeOpacity={0.75}
              strokeWidth={1.5}
              strokeDasharray="3 3"
            />
            <circle
              cx={roundCoord(hoverX)}
              cy={roundCoord(hoverY)}
              r={5}
              fill={accentColor}
              stroke="#0D0F12"
              strokeWidth={1.8}
            />
          </g>
        )}

        {scale.ticks.map((tick, index) => {
          const anchor =
            index === 0
              ? 'start'
              : index === scale.ticks.length - 1
                ? 'end'
                : 'middle';
          const isNearHover =
            hoverWeeks !== null && Math.abs(tick - hoverWeeks) < 0.26;
          return (
            <text
              key={tick}
              x={roundCoord(toX(tick))}
              y={BASE_Y + 17}
              textAnchor={anchor}
              fill={isNearHover ? '#F3F5F8' : '#7D8793'}
              fontSize={10}
              fontWeight={isNearHover ? 600 : 500}
              fontFamily="JetBrains Mono, ui-monospace, monospace"
            >
              {tick}
              {index === scale.ticks.length - 1 ? ' wks' : ''}
            </text>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[11px] font-mono tabular-nums">
        <span style={{ color: accentColor }} className="font-medium">
          Typical: {formatWeeks(spread.typicalLow)}–
          {formatWeeks(spread.typicalHigh)} wks
        </span>
      </div>
    </div>
  );
}

/** Shared axis for a duration comparison, exported for the chart stack. */
export function durationScaleFor(values: Array<number | null>) {
  const scale = getWeeksScale(values);
  return { min: scale.min, max: scale.max, ticks: scale.ticks };
}
