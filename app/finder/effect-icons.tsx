'use client';

/**
 * Effect icons for the finder's option pills.
 *
 * The effect pills used to carry a flat color dot; these glyphs name the
 * effect itself (a bolt for energetic, a moon for sleepy, a speech bubble for
 * talkative) while keeping the effect's own color in the picker and the
 * flight animation.
 *
 * Drawn on the same 24-unit grid, 1.8 rounded stroke and currentColor as
 * `flavor-icons.tsx` and `chart-icons.tsx`.
 */

interface EffectIconProps {
  effect: string;
  /** The effect's color. Falls back to currentColor when omitted. */
  color?: string;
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

function EffectPaths({ effect }: { effect: string }) {
  switch (effect) {
    case 'energetic':
      return (
        <>
          <path d="M13.4 2.8 4.8 13.6h6.4l-1.2 7.6 9.2-11.2h-6.4l.6-7.2z" fill="currentColor" fillOpacity=".14" />
        </>
      );
    case 'uplifted':
      return (
        <>
          <path d="M2.8 17.6h18.4" />
          <path d="M6.6 17.6a5.4 5.4 0 0 1 10.8 0" fill="currentColor" fillOpacity=".16" />
          <path d="M12 4.6v3.4M5.6 8.2l2.3 2.3M18.4 8.2l-2.3 2.3" strokeWidth="1.65" />
        </>
      );
    case 'creative':
      return (
        <>
          <path d="M9 17.2v-1.8c-2.1-1.1-3.4-3.3-3.4-5.9a6.4 6.4 0 1 1 12.8 0c0 2.6-1.3 4.8-3.4 5.9v1.8" fill="currentColor" fillOpacity=".13" />
          <path d="M9.2 17.8h5.6M10.2 21h3.6" />
          <path d="M12 15v-3.6m-1.8-1.6 1.8 1.6 1.8-1.6" strokeWidth="1.35" />
        </>
      );
    case 'hungry':
      return (
        <>
          <path d="M5 3.2v5a2.4 2.4 0 0 0 4.8 0v-5M7.4 3.2v17.6" strokeWidth="1.5" />
          <path d="M18.4 3.2c-2.6.8-3.8 3.6-3.8 7.2V13h3.8V3.2z" fill="currentColor" fillOpacity=".16" />
          <path d="M18.4 13v7.8" />
        </>
      );
    case 'sleepy':
      return (
        <>
          <path d="M20.2 14.2A8.8 8.8 0 0 1 9.8 3.8a8.8 8.8 0 1 0 10.4 10.4z" fill="currentColor" fillOpacity=".22" />
          <path d="M15.8 4.4h4.6l-4.6 4.8h4.6" strokeWidth="1.5" />
        </>
      );
    case 'relaxed':
      return (
        <>
          <path d="M5.6 11.4V8.2a2.6 2.6 0 0 1 2.6-2.6h7.6a2.6 2.6 0 0 1 2.6 2.6v3.2" fill="currentColor" fillOpacity=".12" />
          <path d="M3.2 13.6a2 2 0 0 1 4 0v2.6h9.6v-2.6a2 2 0 0 1 4 0v4a1.6 1.6 0 0 1-1.6 1.6H4.8a1.6 1.6 0 0 1-1.6-1.6v-4z" fill="currentColor" fillOpacity=".16" />
          <path d="M6.2 19.2v1.6M17.8 19.2v1.6" />
        </>
      );
    case 'happy':
      return (
        <>
          <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity=".10" />
          <path d="M8.2 14.2c1.1 1.7 2.4 2.5 3.8 2.5s2.7-.8 3.8-2.5" />
          <circle cx="9" cy="9.8" r="1.05" fill="currentColor" stroke="none" />
          <circle cx="15" cy="9.8" r="1.05" fill="currentColor" stroke="none" />
        </>
      );
    case 'euphoric':
      return (
        <>
          <path d="M10.2 5.4c.4 4.8 2.4 6.8 7.2 7.2-4.8.4-6.8 2.4-7.2 7.2-.4-4.8-2.4-6.8-7.2-7.2 4.8-.4 6.8-2.4 7.2-7.2z" fill="currentColor" fillOpacity=".14" />
          <path d="M18.4 3.2c.2 1.8 1 2.6 2.8 2.8-1.8.2-2.6 1-2.8 2.8-.2-1.8-1-2.6-2.8-2.8 1.8-.2 2.6-1 2.8-2.8z" fill="currentColor" fillOpacity=".18" strokeWidth="1.45" />
        </>
      );
    case 'giggly':
      return (
        <>
          <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity=".10" />
          <path d="M7.2 10.6c.4-1.2 1.1-1.6 1.8-1.6s1.4.4 1.8 1.6M13.2 10.6c.4-1.2 1.1-1.6 1.8-1.6s1.4.4 1.8 1.6" strokeWidth="1.5" />
          <path d="M7.6 13.6h8.8a4.4 4.4 0 0 1-8.8 0z" fill="currentColor" fillOpacity=".22" />
        </>
      );
    case 'talkative':
      return (
        <>
          <path d="M20.8 11.4c0 4-3.9 7.2-8.8 7.2-1.4 0-2.7-.2-3.9-.7L3.4 20l1.4-3.8C3.8 14.9 3.2 13.2 3.2 11.4c0-4 3.9-7.2 8.8-7.2s8.8 3.2 8.8 7.2z" fill="currentColor" fillOpacity=".12" />
          <circle cx="8.2" cy="11.4" r="1.15" fill="currentColor" stroke="none" />
          <circle cx="12" cy="11.4" r="1.15" fill="currentColor" stroke="none" />
          <circle cx="15.8" cy="11.4" r="1.15" fill="currentColor" stroke="none" />
        </>
      );
    default:
      return (
        <>
          <path d="M12 3.5c.6 4.6 1.9 7.9 8.5 8.5-6.6.6-7.9 3.9-8.5 8.5-.6-4.6-1.9-7.9-8.5-8.5 6.6-.6 7.9-3.9 8.5-8.5z" />
        </>
      );
  }
}

export function EffectIcon({ effect, color, className }: EffectIconProps) {
  return (
    <svg
      {...baseProps}
      className={className}
      style={color ? { color } : undefined}
    >
      <EffectPaths effect={effect} />
    </svg>
  );
}
