'use client';

import { normalizeEase } from '@/lib/finder/charts';
import type { EaseBreakdown } from '@/lib/finder/types';

/**
 * Ease-of-growing stacked bar, a faithful port of the mockup's
 * `EaseStackedBar`: one 100% bar plus an unboxed tabular legend beneath it.
 *
 * Colours are fixed by meaning (easy = green, hard = rose) rather than by
 * strain, so two compared bars read against the same key. The mockup has no
 * hover state on this chart — the legend already carries every number — so
 * neither does this.
 */

interface Segment {
  key: keyof EaseBreakdown;
  label: string;
  color: string;
  /** Text colour that stays legible on the segment. */
  textClass: string;
  /** Share below which the in-segment label would clip. */
  labelThreshold: number;
}

const SEGMENTS: Segment[] = [
  {
    key: 'easy',
    label: 'Easier',
    color: '#34D399',
    textClass: 'text-[#0B1410]',
    labelThreshold: 16,
  },
  {
    key: 'medium',
    label: 'Average',
    color: '#F59E0B',
    textClass: 'text-[#181104]',
    labelThreshold: 16,
  },
  {
    key: 'hard',
    label: 'Harder',
    color: '#F43F5E',
    textClass: 'text-white',
    labelThreshold: 14,
  },
];

/**
 * Matches the balance ridge's cap so the charts in one comparison stack share a
 * column width instead of the bar stretching across the whole results panel.
 */
const MAX_WIDTH = 460;

export function EaseStackedBar({ ease }: { ease: EaseBreakdown | null }) {
  if (!ease) {
    return (
      <p className="text-xs text-mist-500">
        No grower reports for this strain yet.
      </p>
    );
  }

  // Round here rather than trusting the payload: a 100% bar has to close.
  const shares = normalizeEase(ease);

  return (
    <div className="flex flex-col gap-2">
      <div
        style={{ maxWidth: MAX_WIDTH }}
        className="flex h-7 w-full overflow-hidden rounded-md border border-white/10 bg-ink-800"
        role="img"
        aria-label={`Grow difficulty: ${shares.easy}% Easier, ${shares.medium}% Average, ${shares.hard}% Harder`}
      >
        {SEGMENTS.map((segment) => {
          const share = shares[segment.key];
          if (share <= 0) return null;
          return (
            <div
              key={segment.key}
              style={{ width: `${share}%`, backgroundColor: segment.color }}
              className={`flex h-full items-center justify-center font-mono text-[11px] font-semibold tabular-nums ${segment.textClass}`}
              title={`${segment.label}: ${share}%`}
            >
              {share >= segment.labelThreshold ? `${share}%` : ''}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        {SEGMENTS.map((segment) => (
          <span
            key={segment.key}
            className="flex items-center gap-1.5 text-mist-300"
          >
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
              style={{ backgroundColor: segment.color }}
            />
            <span>{segment.label}</span>
            <span className="font-mono tabular-nums text-mist-50">
              {shares[segment.key]}%
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
