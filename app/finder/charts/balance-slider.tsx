'use client';

import {
  SPECTRUM_BALANCED,
  SPECTRUM_INDICA,
  SPECTRUM_SATIVA,
  balanceLabel,
  spectrumColor,
} from './balance-spectrum';

/**
 * The finder's Effects Balance slider.
 *
 * An input rather than a display, but it shares the profile chart's axis and
 * color language: sativa on the left, indica on the right, gold → green →
 * indigo. The stored value is the sativa percentage; the input's own value is
 * the indica share so dragging right moves the thumb toward indica the way the
 * gradient reads, with no mirroring trick.
 */
export function BalanceSlider({
  value,
  min,
  max,
  step,
  onChange,
  onDone,
}: {
  /** Sativa percentage. */
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  onDone: () => void;
}) {
  const sativa = Math.max(min, Math.min(max, value));
  const indica = max + min - sativa;
  const markerColor = spectrumColor(sativa);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-ink-900 p-3">
      <span className="text-sm font-semibold" style={{ color: markerColor }}>
        {balanceLabel(sativa)}
      </span>

      <div className="relative">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2 rounded-full"
          style={{
            background: `linear-gradient(to right, ${SPECTRUM_SATIVA}, ${SPECTRUM_BALANCED} 50%, ${SPECTRUM_INDICA})`,
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2 rounded-full bg-ink-950/45"
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={indica}
          onChange={(event) => onChange(max + min - Number(event.target.value))}
          aria-label="Sativa to indica balance"
          aria-valuetext={balanceLabel(sativa)}
          style={{ ['--thumb-color' as string]: markerColor }}
          // `block` is load-bearing: an inline input's line box adds descender
          // space below it, so the absolutely positioned track — centred on the
          // taller box — sits 2px below the thumb.
          className="relative block h-6 w-full cursor-pointer appearance-none bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-leaf-400 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-ink-950 [&::-moz-range-thumb]:bg-[var(--thumb-color)] [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-ink-950 [&::-webkit-slider-thumb]:bg-[var(--thumb-color)] [&::-webkit-slider-thumb]:shadow"
        />
      </div>

      <div className="flex justify-between text-[10px] font-medium uppercase tracking-wider">
        <span style={{ color: SPECTRUM_SATIVA }}>Sativa</span>
        <span style={{ color: SPECTRUM_BALANCED }}>Balanced</span>
        <span style={{ color: SPECTRUM_INDICA }}>Indica</span>
      </div>

      <button
        type="button"
        onClick={onDone}
        className="self-end whitespace-nowrap rounded-lg bg-leaf-400 px-4 py-2 text-xs font-semibold text-ink-950 transition-colors hover:bg-leaf-300"
      >
        Continue
      </button>
    </div>
  );
}
