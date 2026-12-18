'use client';

import { useId, useMemo, useRef, useState } from 'react';
import { getMetricScale, proportionalSpread } from '@/lib/finder/grow';
import { roundCoord, sampleQuantile } from '@/lib/finder/charts';

/**
 * Yield / height ridge, the finder's port of the mockup's `DensityRangeBar`
 * used by the grow-metric charts.
 *
 * When approved opinions include individual measurements, the ridge is drawn
 * from those samples with the mockup's bandwidth so clusters and small local
 * peaks show through. Strains without measurements fall back to a synthetic
 * spread around the catalog value. Hover text stays density-based ("Typical
 * range", "Less common") and never claims a share of reports that is not
 * present.
 *
 * Duration has its own component because weeks have fixed natural steps. These
 * two metrics share one because their axes are both continuous quantities whose
 * spread grows with the value.
 */

const VIEW_W = 460;
const VIEW_H = 132;
const PAD_X = 10;
const RIDGE_TOP = 26;
const BASE_Y = 100;
const PLOT_W = VIEW_W - PAD_X * 2;
const PEAK_H = BASE_Y - RIDGE_TOP;

const MAX_WIDTH = 460;

/** Whole numbers for grams, whole centimetres for height. */
function formatMetric(value: number, decimals = 0): string {
  const rounded = Number(value.toFixed(decimals));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(decimals);
}

export function GrowMetricRidgeChart({
  value,
  samples,
  unit,
  label,
  accentColor,
  scale,
  /** Larger values are better (yield) rather than worse (height). */
  higherIsBetter,
}: {
  /** Catalog value in the metric's own unit. */
  value: number | null;
  /** Approved grower measurements in the metric's own unit. */
  samples?: number[];
  /** "g/plant" or "cm". */
  unit: string;
  /** Accessible name for the metric; the section heading carries the visible title. */
  label: string;
  accentColor: string;
  /** Shared axis so paired charts are comparable. */
  scale: { min: number; max: number; ticks: number[] };
  higherIsBetter: boolean;
}) {
  const uid = useId();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverValue, setHoverValue] = useState<number | null>(null);

  const spread = useMemo(() => {
    if (value === null) return null;
    const cleanSamples = (samples ?? []).filter((sample) =>
      Number.isFinite(sample)
    );
    if (cleanSamples.length >= 2) {
      const span = Math.max(0.001, scale.max - scale.min);
      return {
        points: cleanSamples.map((sample) => ({ value: sample, weight: 1 })),
        typicalLow: sampleQuantile(cleanSamples, 0.25),
        typicalHigh: sampleQuantile(cleanSamples, 0.75),
        bandwidth:
          unit === 'cm'
            ? Math.max(8, span * 0.058)
            : Math.max(10, span * 0.072),
      };
    }
    return proportionalSpread(value);
  }, [value, samples, unit, scale.min, scale.max]);

  const span = Math.max(0.001, scale.max - scale.min);

  const { areaPath, strokePath, densityAt } = useMemo(() => {
    const empty = { areaPath: '', strokePath: '', densityAt: () => 0 };
    if (!spread) return empty;

    const evalDensity = (x: number) => {
      let sum = 0;
      for (const point of spread.points) {
        const z = (x - point.value) / spread.bandwidth;
        sum += point.weight * Math.exp(-0.5 * z * z);
      }
      return sum / spread.points.reduce((total, point) => total + point.weight, 0);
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
    const toX = (sample: number) =>
      PAD_X + ((sample - scale.min) / span) * PLOT_W;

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
      densityAt: (sample: number) => evalDensity(sample) / safeMax,
    };
  }, [spread, scale.min, scale.max, span]);

  const toX = (sample: number) => PAD_X + ((sample - scale.min) / span) * PLOT_W;

  if (value === null || !spread) {
    return (
      <div className="flex w-full flex-col gap-1.5">
        <p className="text-xs text-mist-500">Not reported for this strain.</p>
      </div>
    );
  }

  const avgX = toX(value);
  const avgY = BASE_Y - densityAt(value) * PEAK_H;

  const typicalX1 = toX(spread.typicalLow);
  const typicalX2 = toX(spread.typicalHigh);
  const typicalY1 = BASE_Y - densityAt(spread.typicalLow) * PEAK_H;
  const typicalY2 = BASE_Y - densityAt(spread.typicalHigh) * PEAK_H;

  const hoverX = hoverValue === null ? null : toX(hoverValue);
  const hoverY =
    hoverValue === null ? null : BASE_Y - densityAt(hoverValue) * PEAK_H;

  const hoverDetail = (() => {
    if (hoverValue === null) return null;
    // Hover snaps to whole units; half a unit catches the white pin even when
    // the catalog value falls between integers.
    if (Math.abs(hoverValue - value) <= 0.5) return 'Reported average';
    const inTypical =
      hoverValue >= spread.typicalLow && hoverValue <= spread.typicalHigh;
    if (inTypical) return 'Typical';
    const density = densityAt(hoverValue);
    if (density >= 0.78) return 'Peak likelihood';
    return density >= 0.22 ? 'Less common' : 'Rarely reported';
  })();

  /**
   * The axis moves left-to-right in catalog order for both metrics: height
   * increasing to the right, which is also how the mockup draws it. "Better" is
   * communicated by the value and the highlights, not by reversing an axis the
   * reader has to decode.
   */
  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const svgX = ((event.clientX - rect.left) / rect.width) * VIEW_W;
    const raw = scale.min + ((svgX - PAD_X) / PLOT_W) * span;
    const clamped = Math.max(scale.min, Math.min(scale.max, raw));
    // Grams and centimetres are both discussed in whole units.
    setHoverValue(Math.round(clamped));
  };

  const isHovering = hoverValue !== null;

  // The unit is spelled out on the badge; "g/plant" would not fit.
  const badgeUnit = unit === 'g/plant' ? 'g' : unit;
  const badgeText = `avg ${formatMetric(value)} ${badgeUnit}`;
  const badgeWidth = Math.max(66, badgeText.length * 6.6 + 16);
  const badgeHeight = 20;
  const badgeX = Math.max(
    PAD_X,
    Math.min(VIEW_W - PAD_X - badgeWidth, avgX - badgeWidth / 2)
  );
  const badgeY = Math.max(0, avgY - badgeHeight - 8);

  const tailGradientId = `metric-tail-${uid}`;
  const coreGradientId = `metric-core-${uid}`;
  const coreClipId = `metric-core-clip-${uid}`;

  return (
    <div className="flex w-full flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline justify-end gap-x-3 gap-y-0.5">
        <span className="shrink-0 font-mono text-xs tabular-nums">
          {isHovering && hoverDetail && hoverValue !== null ? (
            <>
              <span className="font-semibold" style={{ color: accentColor }}>
                ~{formatMetric(hoverValue)}
                <span className="ml-0.5 font-normal text-mist-500">{unit}</span>
              </span>
              <span aria-hidden="true" className="px-1 text-mist-600">
                ·
              </span>
              <span className="text-mist-400">{hoverDetail}</span>
            </>
          ) : (
            <span className="font-semibold" style={{ color: accentColor }}>
              {formatMetric(value)}
              <span className="ml-0.5 font-normal text-mist-500">{unit}</span>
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
        aria-label={`${label}: ${formatMetric(value)} ${unit}, typical ${formatMetric(spread.typicalLow)} to ${formatMetric(spread.typicalHigh)} ${unit}. ${higherIsBetter ? 'Higher is better.' : 'Lower is better.'}`}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerMove}
        onPointerLeave={() => setHoverValue(null)}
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
            hoverValue !== null && Math.abs(tick - hoverValue) < 0.5;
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
              {index === scale.ticks.length - 1 ? ` ${unit === 'g/plant' ? 'g' : unit}` : ''}
            </text>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 font-mono text-[11px] tabular-nums">
        <span style={{ color: accentColor }} className="font-medium">
          Typical: {formatMetric(spread.typicalLow)}–
          {formatMetric(spread.typicalHigh)} {unit}
        </span>
      </div>
    </div>
  );
}

/** Shared axis for a yield or height comparison, exported for the chart stack. */
export function metricScaleFor(values: Array<number | null>) {
  const scale = getMetricScale(values);
  return { min: scale.min, max: scale.max, ticks: scale.ticks };
}


