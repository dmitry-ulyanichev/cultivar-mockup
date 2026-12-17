'use client';

import { useState } from 'react';
import { normalizeOdor } from '@/lib/finder/charts';
import type { OdorBreakdown } from '@/lib/finder/types';

/**
 * Odor-level stacked bar, ported from the mockup's `SmellStackedBar` used on
 * the full strain profile, reduced to what the catalog actually stores.
 *
 * The catalog has an early-flower level ("low", "medium", "high") rather than
 * a four-way grower breakdown, so `normalizeOdor` uses the mockup's per-level
 * fallback distribution. Its "none" and "weak" buckets fold into "Weaker":
 * an early-flower report of no odor does not guarantee a late-flower absence,
 * only a plant that is probably below average.
 *
 * No subtitle here — the chart heading ("ODOR LEVEL") carries the label.
 */

interface Segment {
  key: keyof OdorBreakdown;
  label: string;
  bg: string;
  textClass: string;
}

const SEGMENTS: Segment[] = [
  {
    key: 'weaker',
    label: 'Weaker',
    bg: '#34D399',
    textClass: 'text-[#0B1410]',
  },
  {
    key: 'average',
    label: 'Average',
    bg: '#F59E0B',
    textClass: 'text-[#181104]',
  },
  {
    key: 'stronger',
    label: 'Stronger',
    bg: '#F43F5E',
    textClass: 'text-white',
  },
];

/** Matches the other comparison charts so one stack shares a column width. */
const MAX_WIDTH = 460;

export function OdorStackedBar({ odorLevel }: { odorLevel: string | null }) {
  const [hoveredKey, setHoveredKey] = useState<keyof OdorBreakdown | null>(null);
  const shares = normalizeOdor(odorLevel);

  if (!shares) {
    return (
      <p className="text-xs text-mist-500">
        No odor data for this strain yet.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div
        style={{ maxWidth: MAX_WIDTH }}
        className="flex h-7 w-full overflow-hidden rounded-md border border-white/10 bg-ink-800"
        role="img"
        aria-label={`Odor level: ${shares.weaker}% Weaker, ${shares.average}% Average, ${shares.stronger}% Stronger`}
      >
        {SEGMENTS.map((segment) => {
          const share = shares[segment.key];
          if (share <= 0) return null;
          const isDimmed = hoveredKey !== null && hoveredKey !== segment.key;
          return (
            <div
              key={segment.key}
              style={{
                width: `${share}%`,
                backgroundColor: segment.bg,
                opacity: isDimmed ? 0.45 : 1,
              }}
              onMouseEnter={() => setHoveredKey(segment.key)}
              onMouseLeave={() => setHoveredKey(null)}
              className={`flex h-full cursor-default items-center justify-center font-mono text-[11px] font-semibold tabular-nums transition-opacity duration-150 ${segment.textClass}`}
              title={`${segment.label}: ${share}%`}
            >
              {share >= 14 ? `${share}%` : ''}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        {SEGMENTS.map((segment) => {
          const share = shares[segment.key];
          const isActive = hoveredKey === segment.key;
          return (
            <span
              key={segment.key}
              onMouseEnter={() => setHoveredKey(segment.key)}
              onMouseLeave={() => setHoveredKey(null)}
              className={`flex cursor-default items-center gap-1.5 transition-colors ${
                isActive ? 'text-mist-50' : 'text-mist-300'
              }`}
            >
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                style={{ backgroundColor: segment.bg }}
              />
              <span>{segment.label}</span>
              <span className="font-mono tabular-nums text-mist-50">
                {share}%
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
