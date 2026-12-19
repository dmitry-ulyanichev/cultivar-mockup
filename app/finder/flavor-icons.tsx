'use client';

/**
 * Flavor icons for the finder's option pills.
 *
 * The pills used to mark a flavor with a flat color dot. A dot only says
 * "this value has a hue"; a lemon, a pine tree or a cheese wedge says what
 * the flavor is. Each icon keeps the flavor's chart color, so a note reads
 * the same in the picker, the flight animation and the comparison charts.
 *
 * Drawn on the same 24-unit grid, 1.8 rounded stroke and currentColor as
 * `chart-icons.tsx`, which keeps one visual family across list and chart views.
 */

interface FlavorIconProps {
  flavor: string;
  /** The flavor's chart color. Falls back to currentColor when omitted. */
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

function FlavorPaths({ flavor }: { flavor: string }) {
  switch (flavor) {
    case 'berries':
      return (
        <>
          <circle cx="7.4" cy="16.4" r="4.2" fill="currentColor" fillOpacity=".14" />
          <circle cx="16.6" cy="16.4" r="4.2" fill="currentColor" fillOpacity=".14" />
          <path d="M8.5 12.35A4.1 4.1 0 1 1 15.5 12.35" fill="currentColor" fillOpacity=".14" />
          <path d="M12 6.1V3.1" />
          <path d="M12.2 4.7c1.4-1.6 3.6-2.1 5.6-1.5-.4 2-2.2 3.3-4.6 3.1" />
        </>
      );
    case 'buttery':
      return (
        <>
          <path d="M6 12.2c-2.2.5-3.5 1.6-3.5 3.1 0 2.2 4.2 3.9 9.5 3.9s9.5-1.7 9.5-3.9c0-1.9-1.3-3.4-3.5-4.1v1.5l-3.6 3.1H6v-3.6z" fill="currentColor" fillOpacity=".18" stroke="none" />
          <path d="M6 12.2c-2.2.5-3.5 1.6-3.5 3.1 0 2.2 4.2 3.9 9.5 3.9s9.5-1.7 9.5-3.9c0-1.9-1.3-3.4-3.5-4.1" />
          <path d="M6 9.6 9.6 5.8h8.4l-3.6 3.8H6z" fill="currentColor" fillOpacity=".10" />
          <path d="M6 9.6h8.4v6.2H6z" />
          <path d="M14.4 9.6 18 5.8v6.9l-3.6 3.1" />
        </>
      );
    case 'candy':
      return (
        <>
          <g transform="rotate(-45 12 12)">
            <ellipse cx="12" cy="12" rx="4.9" ry="3.8" fill="currentColor" fillOpacity=".12" />
            <path d="M7.1 12 2.4 8.2v7.6L7.1 12zM16.9 12l4.7-3.8v7.6L16.9 12z" />
          </g>
        </>
      );
    case 'cheese':
      return (
        <>
          <path d="M2.8 18.2 12.6 5.4h7.6a1 1 0 0 1 1 1v11.8a1 1 0 0 1-1 1H3.8a1 1 0 0 1-1-1z" fill="currentColor" fillOpacity=".10" />
          <circle cx="8.4" cy="15.8" r="1.15" />
          <circle cx="14.2" cy="11.2" r="1.4" />
          <circle cx="17.2" cy="16.2" r="1.0" />
        </>
      );
    case 'chocolate':
      return (
        <>
          <rect x="4.6" y="3" width="14.8" height="18" rx="1.6" fill="currentColor" fillOpacity=".10" />
          <path d="M4.6 9h14.8M4.6 15h14.8M12 3v18" />
        </>
      );
    case 'citrus':
      return (
        <>
          <circle cx="12" cy="12" r="9.1" fill="currentColor" fillOpacity=".10" strokeWidth="1.65" />
          <path d="M12 12 20.79 14.35M12 12 14.35 20.79M12 12 5.57 18.43M12 12 3.21 9.65M12 12 9.65 3.21M12 12 18.43 5.57" strokeWidth="1.35" />
        </>
      );
    case 'earthy':
      return (
        <>
          <path d="M3.8 18.4C4.8 12.4 7.7 7.6 11.4 7.6c3.2 0 5.6 3.5 6.8 8.4" fill="currentColor" fillOpacity=".14" />
          <path d="M13.8 18.4c.7-2.6 2-4.2 3.7-4.2 1.7 0 2.9 1.6 3.5 4.2" fill="currentColor" fillOpacity=".14" />
          <path d="M2.6 18.4h18.8" />
          <circle cx="8.6" cy="15.4" r="1.0" fill="currentColor" stroke="none" />
          <circle cx="12.2" cy="12.0" r=".95" fill="currentColor" stroke="none" />
          <circle cx="17.3" cy="16.2" r=".75" fill="currentColor" stroke="none" />
        </>
      );
    case 'floral':
      return (
        <>
          <circle cx="12" cy="12" r="2.6" />
          <path d="M12 16.5A4.5 4.5 0 1 1 7.5 12 4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 1 1 4.5 4.5 4.5 4.5 0 1 1-4.5 4.5" />
        </>
      );
    case 'fruity':
      return (
        <>
          <path d="M12 7.8c-1.4-1.3-3.5-2.1-5.2-1-2.2 1.2-2.7 3.9-2.1 6.4.7 3 2.7 6.8 5 6.8.9 0 1.6-.6 2.3-.6s1.4.6 2.3.6c2.3 0 4.3-3.8 5-6.8.6-2.5.1-5.2-2.1-6.4-1.7-1.1-3.8-.3-5.2 1z" fill="currentColor" fillOpacity=".10" />
          <path d="M12 7.8V3.2" />
          <path d="M12.3 5.2c1.4-1.6 3.5-2.1 5.4-1.5-.5 2-2.1 3.3-4.3 3.3" />
        </>
      );
    case 'fuel':
      return (
        <>
          <path d="M4.6 20.6V4.6A1.6 1.6 0 0 1 6.2 3h5.6a1.6 1.6 0 0 1 1.6 1.6v16" fill="currentColor" fillOpacity=".10" />
          <path d="M2.8 20.6h12.4" />
          <path d="M7.2 6.6h3.6v3.8H7.2z" />
          <path d="M13.4 9.8h2a2.2 2.2 0 0 1 2.2 2.2v3.6a1.7 1.7 0 0 0 3.4 0V8.8L18.4 6.2" />
        </>
      );
    case 'herbs':
      return (
        <>
          <path d="M12 21V8.6" />
          <path d="M12 17.6c-3.8 0-6.8-2.6-6.8-6.4 3.8 0 6.8 2.6 6.8 6.4z" fill="currentColor" fillOpacity=".12" />
          <path d="M12 14.8c3.8 0 6.8-2.6 6.8-6.4-3.8 0-6.8 2.6-6.8 6.4z" fill="currentColor" fillOpacity=".12" />
          <path d="M12 9.8c0-3.2 2.4-5.8 5.6-5.8 0 3.2-2.4 5.8-5.6 5.8z" fill="currentColor" fillOpacity=".12" />
          <path d="M12 8c-2.6 0-4.8-2.1-4.8-4.8C9.8 3.2 12 5.4 12 8z" fill="currentColor" fillOpacity=".12" />
        </>
      );
    case 'mint':
      return (
        <>
          <path d="M12 20.8V13" />
          <path d="M12 13c-4.8 0-8.8-3.4-8.8-8.6C8 4.4 12 8.4 12 13z" fill="currentColor" fillOpacity=".14" />
          <path d="M12 13c4.8 0 8.8-3.4 8.8-8.6C16 4.4 12 8.4 12 13z" fill="currentColor" fillOpacity=".14" />
          <path d="M12 13V6.8" />
        </>
      );
    case 'nutty':
      return (
        <>
          <path d="M4.8 10.2C4.8 6.8 7.8 4.8 12 4.8s7.2 2 7.2 5.4z" fill="currentColor" fillOpacity=".16" />
          <path d="M5.6 10.2c0 5.4 2.4 9.6 6.4 10.8 4-1.2 6.4-5.4 6.4-10.8" />
          <path d="M12 4.8V2.8" />
          <circle cx="8.9" cy="7.9" r=".85" fill="currentColor" stroke="none" />
          <circle cx="12" cy="7.3" r=".85" fill="currentColor" stroke="none" />
          <circle cx="15.1" cy="7.9" r=".85" fill="currentColor" stroke="none" />
        </>
      );
    case 'pine':
      return (
        <>
          <path d="M12 3 6.4 10.2h3.4L4.2 16.8h15.6l-5.6-6.6h3.4L12 3z" fill="currentColor" fillOpacity=".12" />
          <path d="M12 16.8V21M8.2 21h7.6" />
        </>
      );
    case 'skunk':
      return (
        <>
          <path d="M2.6 15.6c0-1.2 1-2.1 2.4-2.5 2.4-.7 5.2-1.5 8.8-1.3-.3-4.2 1.8-7.4 4.9-7.8 1.5-.2 2.7.9 2.7 2.4 0 1.5-1.1 2.5-2.1 3.3-1.2 1-1.3 2.5-.6 4.4.8 2-.2 3.9-2.1 4.3v1.6h-2.2v-1.6H9.6V20H7.4v-1.6H5.2c-1.5 0-2.6-1.2-2.6-2.8z" fill="currentColor" fillOpacity=".13" />
          <path d="M8.8 14.5c2.1-.5 4.2-.6 6.2-.3.5-3.4 1.6-6.2 3.8-7.8" strokeWidth="1.55" />
          <circle cx="5.5" cy="14.9" r=".8" fill="currentColor" stroke="none" />
        </>
      );
    case 'sour':
      return (
        <>
          <path d="M3.6 20.4A16.8 16.8 0 0 1 20.4 3.6v16.8H3.6z" fill="currentColor" fillOpacity=".12" />
          <path d="M20.4 20.4 5.85 12M20.4 20.4 12 5.85" strokeWidth="1.4" />
        </>
      );
    case 'sweet':
      return (
        <>
          <circle cx="12" cy="9.2" r="6.8" fill="currentColor" fillOpacity=".10" />
          <path d="M13.1 9.2A1.1 1.1 0 0 1 10.9 9.2A2.5 2.5 0 0 1 15.9 9.2A3.9 3.9 0 1 1 12 5.3" strokeWidth="1.55" />
          <path d="M12 16v5.2" />
        </>
      );
    case 'woody':
      return (
        <>
          <g transform="rotate(-45 12 12)">
            <path d="M6.4 7H17.6a3.6 5 0 0 1 0 10H6.4" fill="currentColor" fillOpacity=".10" />
            <ellipse cx="6.4" cy="12" rx="3.4" ry="5" fill="currentColor" fillOpacity=".18" />
            <circle cx="6.4" cy="12" r="1.2" fill="currentColor" stroke="none" />
            <path d="M12.2 10.4h5.2M11.6 13.8h3.4" strokeWidth="1.4" />
          </g>
        </>
      );
    default:
      return (
        <>
          <path d="M5 19c0-7.7 6.3-14 14-14 0 7.7-6.3 14-14 14z" />
          <path d="M5 19 19 5" />
        </>
      );
  }
}

export function FlavorIcon({ flavor, color, className }: FlavorIconProps) {
  return (
    <svg
      {...baseProps}
      className={className}
      style={color ? { color } : undefined}
    >
      <FlavorPaths flavor={flavor} />
    </svg>
  );
}
