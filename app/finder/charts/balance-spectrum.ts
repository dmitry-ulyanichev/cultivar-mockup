/**
 * Sativa–indica spectrum vocabulary, shared by the finder's slider and its
 * balance charts.
 *
 * Day-to-night: gold at 100% sativa, emerald at balanced, indigo at 100%
 * indica. Every balance surface in the app samples these, so a position reads
 * the same wherever it appears.
 */

export const SPECTRUM_SATIVA = '#FBBF24';
export const SPECTRUM_BALANCED = '#34D399';
export const SPECTRUM_INDICA = '#818CF8';

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const bl = Math.round(b1 + (b2 - b1) * t);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

/** Color for a sativa percentage (0 = pure indica, 100 = pure sativa). */
export function spectrumColor(sativaPercent: number): string {
  const t = Math.max(0, Math.min(1, sativaPercent / 100));
  return t < 0.5
    ? lerpHex(SPECTRUM_INDICA, SPECTRUM_BALANCED, t * 2)
    : lerpHex(SPECTRUM_BALANCED, SPECTRUM_SATIVA, (t - 0.5) * 2);
}

/** Short position label: "Balanced", "75% Sativa", "85% Indica". */
export function balanceLabel(sativaPercent: number): string {
  const rounded = Math.round(sativaPercent);
  if (rounded >= 47 && rounded <= 53) return 'Balanced';
  return rounded > 53 ? `${rounded}% Sativa` : `${100 - rounded}% Indica`;
}
