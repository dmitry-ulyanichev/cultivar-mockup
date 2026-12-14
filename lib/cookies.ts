/**
 * Cookie names and shared options.
 *
 * No `server-only` import: proxy.ts and route handlers both need this, and the
 * proxy runs in a restricted runtime where bundler-only guards are unhelpful.
 */

export const PROFILE_COOKIE = 'strainyard_profile';
export const PROFILE_HEADER = 'x-strainyard-profile';
export const SESSION_COOKIE = 'strainyard_session';

/** ~400 days, matching the practical cap in Chromium. */
export const PROFILE_MAX_AGE = 60 * 60 * 24 * 400;

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

/**
 * `Secure` must reflect the actual scheme. Deriving it from NODE_ENV breaks
 * local HTTP testing and is wrong behind a TLS-terminating proxy.
 */
export function isSecureRequest(input: {
  protocol: string;
  forwardedProto: string | null;
}): boolean {
  return input.protocol === 'https:' || input.forwardedProto === 'https';
}
