'use client';

import { useId, useMemo, useRef, useState } from 'react';
import {
  SPECTRUM_BALANCED,
  SPECTRUM_INDICA,
  SPECTRUM_SATIVA,
  balanceLabel,
  spectrumColor,
} from './balance-spectrum';
import { roundCoord } from '@/lib/finder/charts';
import {
  computeHuberConsensus,
  sativaSamplesToVotes,
} from '@/lib/finder/balance';

/**
 * Sativa–indica balance ridge for the match comparison, following the mockup's
 * profile chart and its grow-metric ridges: a distribution ridge, a typical
 * range, an average pin with a value pill, an axis, and a typical summary.
 *
 * When approved opinions carry perceived-balance ratings, the ridge is drawn
 * from those votes (bandwidth matching the mockup). Strains without empirical
 * votes fall back to the mockup's synthetic spread around the curated ratio.
 * Hover detail is density-based ("Typical range", "Less common"), never a
 * phantom share of consensus when no votes exist.
 *
 * Axis direction matches the profile page: 100% sativa on the left, 100%
 * indica on the right.
 */

// Geometry matches the grow-metric and duration ridges so charts placed side
// by side share the same baseline and horizontal plot span.
const VIEW_W = 460;
const WIDE_VIEW_W = 760;
const VIEW_H = 132;
const PAD_X = 10;
const RIDGE_TOP = 26;
const BASE_Y = 100;
const PEAK_H = BASE_Y - RIDGE_TOP;

/**
 * Charts shrink to fit their column but never stretch past their natural size:
 * the results column can be much wider than a chart should be, and a stretched
 * viewBox would scale the axis labels up to body-text size.
 */
const MAX_WIDTH = 460;

const BANDWIDTH = 5.4;

/** Offsets and weights of the mockup's catalog fallback spread, in points. */
const SPREAD_OFFSETS = [
  { offset: -15, weight: 1 },
  { offset: -10, weight: 2 },
  { offset: -5, weight: 4 },
  { offset: 0, weight: 6 },
  { offset: 5, weight: 5 },
  { offset: 10, weight: 3 },
  { offset: 15, weight: 1 },
];

/** Weighted percentile over discrete points; 0.5 is the median. */
function weightedPercentile(
  points: Array<{ value: number; weight: number }>,
  fraction: number
): number {
  const sorted = [...points].sort((a, b) => a.value - b.value);
  const total = sorted.reduce((sum, point) => sum + point.weight, 0);
  if (total <= 0) return 50;
  const target = total * fraction;
  let cumulative = 0;
  for (const point of sorted) {
    cumulative += point.weight;
    if (cumulative >= target) return point.value;
  }
  return sorted[sorted.length - 1].value;
}

/**
 * Typical range in points, named from whichever side it sits on — the mockup's
 * profile chart formats this the same way.
 */
function typicalRangeLabel(lowIndica: number, highIndica: number): string {
  const lo = Math.round(lowIndica);
  const hi = Math.round(highIndica);
  if (lo >= 55) {
    return lo === hi ? `${lo}% Indica` : `${lo}–${hi}% Indica`;
  }
  if (hi <= 45) {
    const sativaLo = 100 - hi;
    const sativaHi = 100 - lo;
    return sativaLo === sativaHi
      ? `${sativaLo}% Sativa`
      : `${sativaLo}–${sativaHi}% Sativa`;
  }
  const lowLabel = balanceLabel(100 - lo);
  const highLabel = balanceLabel(100 - hi);
  return lowLabel === highLabel ? lowLabel : `${lowLabel} to ${highLabel}`;
}

function buildBalanceModel(sativaRatio: number, samples?: number[]) {
  const cleanSamples = (samples ?? []).filter((value) =>
    Number.isFinite(value)
  );

  if (cleanSamples.length > 0) {
    const stats = computeHuberConsensus(sativaSamplesToVotes(cleanSamples));
    return {
      sativa: 100 - Math.round(stats.huberMean),
      spread: {
        points: stats.weightedVotes.map((vote) => ({
          value: vote.indicaPercent,
          weight: vote.count * vote.weight,
        })),
        totalWeight: stats.totalWeighted,
        typicalLow: stats.typicalLow,
        typicalHigh: stats.typicalHigh,
      },
    };
  }

  const sativa = Math.max(0, Math.min(100, sativaRatio));
  const indicaCenter = Math.max(5, Math.min(95, 100 - sativa));
  const points = SPREAD_OFFSETS.map(({ offset, weight }) => ({
    value: Math.max(0, Math.min(100, indicaCenter + offset)),
    weight,
  }));

  return {
    sativa,
    spread: {
      points,
      totalWeight: points.reduce((sum, point) => sum + point.weight, 0),
      typicalLow: weightedPercentile(points, 0.25),
      typicalHigh: weightedPercentile(points, 0.75),
    },
  };
}

export function BalanceRidgeChart({
  sativaRatio,
  samples,
  className = '',
  wide = false,
}: {
  /** Percentage of sativa, 0–100. */
  sativaRatio: number;
  /** Approved perceived-sativa votes (0–100) that shape the ridge. */
  samples?: number[];
  className?: string;
  /** Profile layout: a wider viewBox that fills a full-width card. */
  wide?: boolean;
}) {
  const uid = useId();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverIndica, setHoverIndica] = useState<number | null>(null);

  const viewW = wide ? WIDE_VIEW_W : VIEW_W;
  const plotW = viewW - PAD_X * 2;

  const model = useMemo(
    () => buildBalanceModel(sativaRatio, samples),
    [sativaRatio, samples]
  );
  const sativa = Math.max(0, Math.min(100, model.sativa));
  const indica = 100 - sativa;
  const markerColor = spectrumColor(sativa);

  const spread = model.spread;

  const { areaPath, strokePath, densityAt } = useMemo(() => {
    const evalDensity = (x: number) => {
      let sum = 0;
      for (const point of spread.points) {
        const z = (x - point.value) / BANDWIDTH;
        sum += point.weight * Math.exp(-0.5 * z * z);
      }
      return sum / spread.totalWeight;
    };

    const steps = 180;
    const samples: number[] = [];
    let maxDensity = 0;
    for (let i = 0; i <= steps; i += 1) {
      const density = evalDensity((i / steps) * 100);
      if (density > maxDensity) maxDensity = density;
      samples.push(density);
    }

    const safeMax = maxDensity > 0 ? maxDensity : 1;
    const toX = (value: number) => PAD_X + (value / 100) * plotW;

    const line = samples
      .map((density, index) => {
        const x = toX((index / steps) * 100);
        const y = BASE_Y - (density / safeMax) * PEAK_H;
        return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
      })
      .join(' ');

    return {
      strokePath: line,
      areaPath: `${line} L ${(PAD_X + plotW).toFixed(2)} ${BASE_Y} L ${PAD_X} ${BASE_Y} Z`,
      densityAt: (value: number) => evalDensity(value) / safeMax,
    };
  }, [spread, plotW]);

  const clampX = (value: number) => PAD_X + (value / 100) * plotW;
  const pinX = clampX(indica);
  const pinY = BASE_Y - densityAt(indica) * PEAK_H;

  const typicalX1 = clampX(spread.typicalLow);
  const typicalX2 = clampX(spread.typicalHigh);
  const typicalAccent = spectrumColor(100 - (spread.typicalLow + spread.typicalHigh) / 2);

  const pillFor = (text: string, centerX: number, pinTop: number) => {
    const height = 20;
    const width = Math.max(62, text.length * 6.4 + 16);
    const x = Math.max(PAD_X, Math.min(viewW - PAD_X - width, centerX - width / 2));
    return { text, x, y: Math.max(0, pinTop - height - 9), width, height };
  };

  const restPill = pillFor(balanceLabel(sativa), pinX, pinY);

  const hoverX = hoverIndica === null ? null : clampX(hoverIndica);
  const hoverY =
    hoverIndica === null ? null : BASE_Y - densityAt(hoverIndica) * PEAK_H;
  const hoverSativa = hoverIndica === null ? null : 100 - hoverIndica;
  const hoverColor = hoverSativa === null ? '#FFFFFF' : spectrumColor(hoverSativa);
  const hoverPill =
    hoverIndica === null || hoverX === null || hoverY === null
      ? null
      : pillFor(balanceLabel(100 - hoverIndica), hoverX, hoverY);

  // Likelihood in the same plain language the grow-metric ridges use. No
  // phantom "share of consensus".
  const hoverDetail = (() => {
    if (hoverIndica === null) return null;
    // Hover snaps to 5-point steps; half a step catches the white pin even
    // when the catalog ratio falls between steps.
    if (Math.abs(hoverIndica - indica) <= 2.5) return 'Reported average';
    if (hoverIndica >= spread.typicalLow && hoverIndica <= spread.typicalHigh) {
      return 'Typical';
    }
    const density = densityAt(hoverIndica);
    if (density >= 0.78) return 'Peak likelihood';
    return density >= 0.22 ? 'Less common' : 'Rarely reported';
  })();

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const svgX = ((event.clientX - rect.left) / rect.width) * viewW;
    const raw = ((svgX - PAD_X) / plotW) * 100;
    setHoverIndica(Math.round(Math.max(0, Math.min(100, raw)) / 5) * 5);
  };

  const isHovering = hoverIndica !== null;

  const strokeGradientId = `balance-stroke-${uid}`;
  const fillGradientId = `balance-fill-${uid}`;
  const fadeId = `balance-fade-${uid}`;

  return (
    <div className={`flex w-full flex-col gap-1.5 ${className}`}>
      {/* Label and value, the same first line the grow-metric ridges use. The
          value is the catalog's ratio, not an average of votes. */}
      <div className="flex flex-wrap items-baseline justify-end gap-x-3 gap-y-0.5">
        <span className="shrink-0 font-mono text-xs tabular-nums">
          {isHovering && hoverDetail && hoverSativa !== null ? (
            <>
              <span className="font-semibold" style={{ color: hoverColor }}>
                {balanceLabel(hoverSativa)}
              </span>
              <span aria-hidden="true" className="px-1 text-mist-600">
                ·
              </span>
              <span className="text-mist-400">{hoverDetail}</span>
            </>
          ) : (
            <span className="font-semibold" style={{ color: markerColor }}>
              {balanceLabel(sativa)}
            </span>
          )}
        </span>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${viewW} ${VIEW_H}`}
        style={wide ? undefined : { maxWidth: MAX_WIDTH }}
        className="h-auto w-full cursor-crosshair touch-none select-none overflow-visible"
        role="img"
        aria-label={`Sativa to indica balance: ${balanceLabel(sativa)}. Typical range ${typicalRangeLabel(spread.typicalLow, spread.typicalHigh)}.`}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerMove}
        onPointerLeave={() => setHoverIndica(null)}
      >
        <defs>
          <linearGradient id={strokeGradientId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={SPECTRUM_SATIVA} />
            <stop offset="50%" stopColor={SPECTRUM_BALANCED} />
            <stop offset="100%" stopColor={SPECTRUM_INDICA} />
          </linearGradient>

          <linearGradient id={fillGradientId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={SPECTRUM_SATIVA} stopOpacity="0.42" />
            <stop offset="50%" stopColor={SPECTRUM_BALANCED} stopOpacity="0.4" />
            <stop offset="100%" stopColor={SPECTRUM_INDICA} stopOpacity="0.48" />
          </linearGradient>

          <linearGradient id={fadeId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
            <stop offset="85%" stopColor="#FFFFFF" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.14" />
          </linearGradient>
          <mask id={`${fadeId}-mask`}>
            <rect
              x={PAD_X}
              y={RIDGE_TOP - 8}
              width={plotW}
              height={PEAK_H + 10}
              fill={`url(#${fadeId})`}
            />
          </mask>
        </defs>

        {/* Quarter guides, with the balanced midpoint dashed. */}
        {[25, 50, 75].map((percent) => (
          <line
            key={percent}
            x1={roundCoord(clampX(percent))}
            y1={RIDGE_TOP}
            x2={roundCoord(clampX(percent))}
            y2={BASE_Y}
            stroke={
              percent === 50 ? 'rgba(52, 211, 153, 0.24)' : 'rgba(255, 255, 255, 0.06)'
            }
            strokeWidth={1}
            strokeDasharray={percent === 50 ? '3 3' : undefined}
          />
        ))}

        <path d={areaPath} fill={`url(#${fillGradientId})`} mask={`url(#${fadeId}-mask)`} />
        <path
          d={strokePath}
          fill="none"
          stroke={`url(#${strokeGradientId})`}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <line
          x1={PAD_X}
          y1={BASE_Y}
          x2={PAD_X + plotW}
          y2={BASE_Y}
          stroke="rgba(255, 255, 255, 0.14)"
          strokeWidth={1.5}
        />

        {/* Typical range along the baseline. */}
        <rect
          x={roundCoord(typicalX1)}
          y={BASE_Y - 2.2}
          width={roundCoord(Math.max(4, typicalX2 - typicalX1))}
          height={4.4}
          rx={2.2}
          fill={typicalAccent}
          opacity={0.95}
        />

        {/* Pin and value pill, dimmed while scrubbing. */}
        <g
          style={{
            opacity: isHovering ? 0.38 : 1,
            transition: 'opacity 140ms ease',
          }}
        >
          <line
            x1={roundCoord(pinX)}
            y1={roundCoord(pinY)}
            x2={roundCoord(pinX)}
            y2={BASE_Y + 4}
            stroke="#FFFFFF"
            strokeWidth={2}
            strokeLinecap="round"
          />
          <circle
            cx={roundCoord(pinX)}
            cy={roundCoord(pinY)}
            r={5}
            fill="#FFFFFF"
            stroke="#0D0F12"
            strokeWidth={2}
          />
          {!isHovering && (
            <>
              <rect
                x={roundCoord(restPill.x)}
                y={roundCoord(restPill.y)}
                width={roundCoord(restPill.width)}
                height={roundCoord(restPill.height)}
                rx={5}
                fill="#1C2230"
                stroke="rgba(255, 255, 255, 0.28)"
                strokeWidth={1}
              />
              <text
                x={roundCoord(restPill.x + restPill.width / 2)}
                y={roundCoord(restPill.y + 13.5)}
                textAnchor="middle"
                fill="#F3F5F8"
                fontSize={10.5}
                fontWeight={600}
                fontFamily="JetBrains Mono, ui-monospace, monospace"
              >
                {restPill.text}
              </text>
            </>
          )}
        </g>

        {/* Hover scrubber. */}
        {isHovering && hoverX !== null && hoverY !== null && hoverPill && (
          <g className="pointer-events-none">
            <line
              x1={roundCoord(hoverX)}
              y1={roundCoord(hoverY)}
              x2={roundCoord(hoverX)}
              y2={BASE_Y + 4}
              stroke={hoverColor}
              strokeOpacity={0.75}
              strokeWidth={1.6}
              strokeDasharray="3 3"
            />
            <circle
              cx={roundCoord(hoverX)}
              cy={roundCoord(hoverY)}
              r={5.5}
              fill={hoverColor}
              stroke="#0D0F12"
              strokeWidth={2}
            />
            <rect
              x={roundCoord(hoverPill.x)}
              y={roundCoord(hoverPill.y)}
              width={roundCoord(hoverPill.width)}
              height={roundCoord(hoverPill.height)}
              rx={5}
              fill="#1C2230"
              stroke={hoverColor}
              strokeOpacity={0.65}
              strokeWidth={1}
            />
            <text
              x={roundCoord(hoverPill.x + hoverPill.width / 2)}
              y={roundCoord(hoverPill.y + 13.5)}
              textAnchor="middle"
              fill="#F3F5F8"
              fontSize={10.5}
              fontWeight={600}
              fontFamily="JetBrains Mono, ui-monospace, monospace"
            >
              {hoverPill.text}
            </text>
          </g>
        )}

        {/* Spectrum ticks. */}
        {[
          { percent: 0, label: 'Sativa', color: SPECTRUM_SATIVA, anchor: 'start' as const },
          { percent: 50, label: 'Balanced', color: SPECTRUM_BALANCED, anchor: 'middle' as const },
          { percent: 100, label: 'Indica', color: SPECTRUM_INDICA, anchor: 'end' as const },
        ].map((tick) => (
          <text
            key={tick.percent}
            x={roundCoord(clampX(tick.percent))}
            y={BASE_Y + 17}
            textAnchor={tick.anchor}
            fill={tick.color}
            fontSize={10.5}
            fontWeight={600}
            fontFamily="JetBrains Mono, ui-monospace, monospace"
          >
            {tick.label}
          </text>
        ))}
      </svg>

      {/* Typical summary. */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 font-mono text-[11px] tabular-nums">
        <span style={{ color: typicalAccent }} className="font-medium">
          Typical: {typicalRangeLabel(spread.typicalLow, spread.typicalHigh)}
        </span>
      </div>
    </div>
  );
}
