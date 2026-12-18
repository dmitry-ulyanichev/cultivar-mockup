'use client';

import { useState } from 'react';
import {
  FLAVOR_COLORS,
  OTHER_FLAVOR_COLOR,
  getChartFlavors,
  roundCoord,
  titleCase,
  type ChartFlavorItem,
} from '@/lib/finder/charts';

/**
 * Flavor pie comparison, ported from the mockup.
 *
 * Match on the left, reference ("Your pick") on the right, sharing one color
 * key so the two pies are read against the same legend. Hovering a legend item
 * or slice isolates it; minor notes are folded into "Other" but stay inspectable.
 */

export function getFlavorColor(flavor: string): string {
  if (flavor === 'other') return OTHER_FLAVOR_COLOR;
  return FLAVOR_COLORS[flavor] ?? OTHER_FLAVOR_COLOR;
}

interface Slice {
  flavor: string;
  percent: number;
  color: string;
  path: string;
  labelX: number;
  labelY: number;
  midAngle: number;
  isHighlighted: boolean;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: roundCoord(cx + r * Math.cos(rad)),
    y: roundCoord(cy + r * Math.sin(rad)),
  };
}

function createSlicePath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  const sweep = endAngle - startAngle;
  if (sweep >= 359.99) {
    return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`;
  }
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArc = sweep > 180 ? 1 : 0;
  return [
    `M ${cx} ${cy}`,
    `L ${start.x.toFixed(2)} ${start.y.toFixed(2)}`,
    `A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function buildSlices(
  items: ChartFlavorItem[],
  cx: number,
  cy: number,
  radius: number,
  labelRadius: number,
  highlighted: string[]
): Slice[] {
  const total = items.reduce((sum, item) => sum + item.exactPercent, 0) || 100;

  let currentAngle = 0;
  const raw = items.map((item) => {
    const angle = (item.exactPercent / total) * 360;
    const startAngle = currentAngle;
    const endAngle = currentAngle + angle;
    const midAngle = startAngle + angle / 2;
    currentAngle = endAngle;

    return {
      flavor: item.flavor,
      percent: item.percent,
      color: getFlavorColor(item.flavor),
      midAngle,
      path: createSlicePath(cx, cy, radius, startAngle, endAngle),
      isHighlighted:
        !item.isOther && highlighted.includes(item.flavor),
    };
  });

  // Gentle anti-collision keeps percentage labels from stacking on small slices.
  const placed: Array<{ x: number; y: number }> = [];
  return raw.map((slice) => {
    let r = labelRadius;
    let pos = polarToCartesian(cx, cy, r, slice.midAngle);
    if (placed.length > 0) {
      const prev = placed[placed.length - 1];
      const dx = pos.x - prev.x;
      const dy = pos.y - prev.y;
      if (dx * dx + dy * dy < 17 * 17) {
        r = labelRadius + 7;
        pos = polarToCartesian(cx, cy, r, slice.midAngle);
      }
    }
    placed.push(pos);
    return { ...slice, labelX: pos.x, labelY: pos.y };
  });
}

function PieSvg({
  strainName,
  items,
  highlighted,
  hovered,
  onHover,
  size,
  radius,
  labelRadius,
}: {
  strainName: string;
  items: ChartFlavorItem[];
  highlighted: string[];
  hovered: string | null;
  onHover: (flavor: string | null) => void;
  size: number;
  radius: number;
  labelRadius: number;
}) {
  const slices = buildSlices(
    items,
    size / 2,
    size / 2,
    radius,
    labelRadius,
    highlighted
  );
  const hasHighlight = highlighted.length > 0;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`Flavor profile pie chart for ${strainName}`}
      className="block h-auto w-full shrink-0 select-none overflow-visible"
    >
      {slices.map((slice) => {
        const isHovered = hovered === slice.flavor;
        const isPopped = slice.isHighlighted || isHovered;
        const isDimmed =
          (hovered !== null && !isHovered) ||
          (hovered === null && hasHighlight && !slice.isHighlighted);

        const popRad = ((slice.midAngle - 90) * Math.PI) / 180;
        const popDist = isPopped ? 6 : 0;
        const dx = Math.cos(popRad) * popDist;
        const dy = Math.sin(popRad) * popDist;

        return (
          <g
            key={slice.flavor}
            transform={`translate(${dx.toFixed(2)}, ${dy.toFixed(2)})`}
            style={{
              transition:
                'transform 180ms cubic-bezier(0.16, 1, 0.3, 1), opacity 150ms ease',
              opacity: isDimmed ? 0.38 : 1,
              cursor: 'pointer',
            }}
            onMouseEnter={() => onHover(slice.flavor)}
            onMouseLeave={() => onHover(null)}
            onClick={() => onHover(hovered === slice.flavor ? null : slice.flavor)}
          >
            <path
              d={slice.path}
              fill={slice.color}
              stroke={isPopped ? '#F3F5F8' : '#15181D'}
              strokeWidth={isPopped ? 1.8 : 1.1}
              strokeLinejoin="round"
            />
            {slice.percent >= 5 && (
              <text
                x={slice.labelX}
                y={slice.labelY}
                textAnchor="middle"
                dominantBaseline="central"
                className="pointer-events-none font-mono tabular-nums"
                style={{
                  fontSize: size <= 200 ? '10px' : '11px',
                  fontWeight: isPopped ? 600 : 500,
                  fill: isPopped ? '#F3F5F8' : '#C6CDD6',
                }}
              >
                {slice.percent}%
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

interface Props {
  matchedName: string;
  matchedTraits: Record<string, number>;
  referenceName?: string;
  referenceTraits?: Record<string, number>;
  highlightedFlavors?: string[];
  /** Profile page layout: larger single pie centered on the effects dial's axis. */
  profile?: boolean;
}

export function FlavorPieComparison({
  matchedName,
  matchedTraits,
  referenceName,
  referenceTraits,
  highlightedFlavors = [],
  profile = false,
}: Props) {
  const [hovered, setHovered] = useState<string | null>(null);

  const hasReference = Boolean(referenceName && referenceTraits);
  const referenceLabel = referenceName ?? '';
  const hasHighlight = highlightedFlavors.length > 0;
  const useProfileLayout = profile && !hasReference;
  const matchedItems = getChartFlavors(matchedTraits, highlightedFlavors, 3);
  const refItems = referenceTraits
    ? getChartFlavors(referenceTraits, highlightedFlavors, 3)
    : [];
  // One legend for named flavors across both pies. Minor notes are grouped into
  // the "Other" slice but kept out of the legend column; their breakdown is
  // listed beneath the chart instead, matching the mockup's profile pie.
  const flavorUnion = (() => {
    const totals = new Map<string, number>();

    const add = (list: ChartFlavorItem[]) => {
      for (const item of list) {
        if (!item.isOther) {
          totals.set(item.flavor, (totals.get(item.flavor) ?? 0) + item.exactPercent);
        }
      }
    };
    add(matchedItems);
    add(refItems);

    return [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([f]) => f);
  })();

  const matchedOther = matchedItems.find((item) => item.isOther);
  const refOther = refItems.find((item) => item.isOther);
  const hasOtherBreakdown = Boolean(
    matchedOther?.otherBreakdown || refOther?.otherBreakdown
  );
  const isOtherHovered = hovered === 'other';
  const isOtherDimmed =
    (hovered !== null && !isOtherHovered) ||
    (hovered === null && hasHighlight);


  // Container query breakpoints. The chart is a size container so the legend
  // can sit beside the pie only when the column is wide enough for the
  // centred pie to clear it; narrower columns stack the legend below.
  const legendOverlayClasses = hasReference
    ? '@min-[750px]:col-start-1 @min-[750px]:row-start-1 @min-[750px]:flex @min-[750px]:w-[96px] @min-[750px]:flex-col @min-[750px]:gap-1.5 @min-[750px]:justify-self-start @min-[750px]:self-center'
    : '@min-[364px]:col-start-1 @min-[364px]:row-start-1 @min-[364px]:flex @min-[364px]:w-[96px] @min-[364px]:flex-col @min-[364px]:gap-1.5 @min-[364px]:justify-self-start @min-[364px]:self-center';

  return (
    <div
      // Size container for the legend/pie row below.
      style={{ containerType: 'inline-size' }}
      className="flex flex-col gap-3"
    >
      <div
        className={`flex flex-col items-center gap-4 ${
          hasReference
            ? '@min-[750px]:grid @min-[750px]:grid-cols-1'
            : '@min-[364px]:grid @min-[364px]:grid-cols-1 @min-[364px]:items-start'
        }`}
      >
        {/* Shared color key. */}
        <ul
          className={`order-2 grid w-full shrink-0 grid-cols-3 gap-x-2.5 gap-y-1.5 ${legendOverlayClasses}`}
        >
          {flavorUnion.map((flavor) => {
            const isHighlighted =
              flavor !== 'other' && highlightedFlavors.includes(flavor);
            const isHovered = hovered === flavor;
            const isDimmed =
              (hovered !== null && !isHovered) ||
              (hovered === null && hasHighlight && !isHighlighted);

            return (
              <li key={flavor}>
                <button
                  type="button"
                  onMouseEnter={() => setHovered(flavor)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(flavor)}
                  onBlur={() => setHovered(null)}
                  onClick={() =>
                    setHovered((prev) => (prev === flavor ? null : flavor))
                  }
                  className={`flex w-full items-center gap-2 rounded px-1 py-0.5 text-left transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-leaf-400 ${
                    isDimmed ? 'opacity-40' : 'opacity-100'
                  }`}
                >
                  <span
                    className="h-2.5 w-4 shrink-0 rounded-[2px]"
                    style={{
                      backgroundColor: getFlavorColor(flavor),
                      boxShadow:
                        isHighlighted || isHovered
                          ? '0 0 0 1.5px #F3F5F8'
                          : undefined,
                    }}
                  />
                  <span
                    className={`truncate text-xs ${
                      isHighlighted || isHovered
                        ? 'font-semibold text-mist-50'
                        : flavor === 'other'
                          ? 'text-mist-500'
                          : 'text-mist-300'
                    }`}
                  >
                    {flavor === 'other' ? 'Other' : titleCase(flavor)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* Pies: Match on the left, Your pick on the right. */}
        <div
          className={
            hasReference
              ? 'order-1 grid w-full grid-cols-1 items-center gap-4 sm:grid-cols-2 sm:divide-x sm:divide-white/[0.06] @min-[750px]:col-start-1 @min-[750px]:row-start-1 @min-[750px]:justify-self-center'
              : // Match the effects dial's chart box height so the pie midpoint
                // sits on the same horizontal line as the dial. The fixed-height
                // box is top-aligned and independent of the legend height: a
                // long flavor list can grow downward without moving the centre.
                useProfileLayout
                ? 'order-1 flex h-[280px] w-full items-center justify-center @min-[364px]:col-start-1 @min-[364px]:row-start-1 @min-[364px]:self-start'
                : 'order-1 flex h-[min(232px,84.05797cqw)] w-full items-center justify-center @min-[364px]:col-start-1 @min-[364px]:row-start-1 @min-[364px]:self-start'
          }
        >
          <div className="flex flex-col items-center">
            <div
              className={
                hasReference
                  ? 'w-[170px] max-w-full'
                  : useProfileLayout
                    ? 'w-[224px] max-w-full @min-[364px]:w-[min(224px,calc(100cqw-194px))]'
                    : // Once the legend sits beside the pie, shrink the pie only
                      // as far as needed (at tiny columns the legend moves below
                      // instead, so the pie keeps its full size there).
                      'w-[196px] max-w-full @min-[364px]:w-[min(196px,calc(100cqw-194px))]'
              }
            >
              <PieSvg
                strainName={matchedName}
                items={matchedItems}
                highlighted={highlightedFlavors}
                hovered={hovered}
                onHover={setHovered}
                size={hasReference ? 170 : useProfileLayout ? 224 : 196}
                radius={hasReference ? 54 : useProfileLayout ? 72 : 62}
                labelRadius={hasReference ? 70 : useProfileLayout ? 91 : 79}
              />
            </div>
          </div>

          {hasReference && (
            <div className="flex flex-col items-center sm:pl-4">
              <div className="w-[170px] max-w-full">
                <PieSvg
                  strainName={referenceLabel}
                  items={refItems}
                  highlighted={highlightedFlavors}
                  hovered={hovered}
                  onHover={setHovered}
                  size={170}
                  radius={54}
                  labelRadius={70}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {hasOtherBreakdown && (
        <div className="w-full self-start border-t border-white/[0.06] pt-2.5">
          <button
            type="button"
            onMouseEnter={() => setHovered('other')}
            onMouseLeave={() => setHovered(null)}
            onFocus={() => setHovered('other')}
            onBlur={() => setHovered(null)}
            onClick={() =>
              setHovered((prev) => (prev === 'other' ? null : 'other'))
            }
            className={`block w-full rounded px-1 py-0.5 text-left text-xs leading-relaxed transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-leaf-400 ${
              isOtherDimmed ? 'opacity-40' : 'opacity-100'
            }`}
          >
            <span className="mr-1 inline-flex items-center gap-1.5 align-baseline">
              <span
                className="inline-block h-2.5 w-4 shrink-0 translate-y-[0.5px] rounded-[2px] transition-shadow duration-150"
                style={{
                  backgroundColor: getFlavorColor('other'),
                  boxShadow: isOtherHovered
                    ? '0 0 0 1.5px #F3F5F8'
                    : undefined,
                }}
              />
              <span
                className={
                  isOtherHovered
                    ? 'font-semibold text-mist-50'
                    : 'font-medium text-mist-300'
                }
              >
                Other:
              </span>
            </span>

            {!hasReference && matchedOther?.otherBreakdown && (
              <span
                className={isOtherHovered ? 'text-mist-200' : 'text-mist-500'}
              >
                {matchedOther.otherBreakdown.map((item, index) => (
                  <span key={item.flavor}>
                    {index > 0 && ' · '}
                    {titleCase(item.flavor)}{' '}
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        isOtherHovered ? 'text-mist-300' : 'text-mist-600'
                      }`}
                    >
                      {item.percent}%
                    </span>
                  </span>
                ))}
              </span>
            )}

            {hasReference && (
              <span className="mt-0.5 block text-[11px] leading-relaxed text-mist-500">
                {matchedOther?.otherBreakdown && (
                  <span className="block">
                    <span className="font-medium text-mist-300">
                      {matchedName} — Other:{' '}
                    </span>
                    {matchedOther.otherBreakdown.map((item, index) => (
                      <span key={item.flavor}>
                        {index > 0 && ' · '}
                        {titleCase(item.flavor)}{' '}
                        <span className="font-mono tabular-nums text-mist-600">
                          {item.percent}%
                        </span>
                      </span>
                    ))}
                  </span>
                )}
                {refOther?.otherBreakdown && (
                  <span className="block">
                    <span className="font-medium text-mist-300">
                      {referenceName} — Other:{' '}
                    </span>
                    {refOther.otherBreakdown.map((item, index) => (
                      <span key={item.flavor}>
                        {index > 0 && ' · '}
                        {titleCase(item.flavor)}{' '}
                        <span className="font-mono tabular-nums text-mist-600">
                          {item.percent}%
                        </span>
                      </span>
                    ))}
                  </span>
                )}
              </span>
            )}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Single-strain flavor pie for the tile comparison view. The shared legend
 * lives above the tiles, so this chart carries only the pie itself and shares
 * the hovered flavor with its siblings.
 */
export function FlavorTilePie({
  strainName,
  traits,
  highlightedFlavors = [],
  hovered,
  onHover,
}: {
  strainName: string;
  traits: Record<string, number>;
  highlightedFlavors?: string[];
  hovered: string | null;
  onHover: (flavor: string | null) => void;
}) {
  const items = getChartFlavors(traits, highlightedFlavors, 3);

  if (items.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-mist-500">
        No flavor data for this strain.
      </p>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[188px]">
      <PieSvg
        strainName={strainName}
        items={items}
        highlighted={highlightedFlavors}
        hovered={hovered}
        onHover={onHover}
        size={188}
        radius={59}
        labelRadius={75}
      />
    </div>
  );
}
