/**
 * Derives a public handle for an account created through social sign-in.
 *
 * Handles are public, so they are built from the provider name or email local
 * part but never equal the full email address. Pure module so it can be tested
 * without the server-only database stack.
 */

const MAX_LENGTH = 24;
const MIN_LENGTH = 3;

export function deriveHandleBase(input: {
  email: string;
  displayName?: string | null;
}): string {
  const localPart = input.email.split('@')[0] ?? '';
  const raw = input.displayName?.trim() || localPart || 'grower';

  let handle = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_\W]+|[_\W]+$/g, '')
    .toLowerCase()
    .slice(0, MAX_LENGTH);

  if (handle.length < MIN_LENGTH) {
    handle = handle.padEnd(MIN_LENGTH, '0');
  }

  return handle;
}

export function handleCandidate(base: string, attempt: number): string {
  if (attempt === 0) return base;

  const suffix = `_${attempt}`;
  const stem = base.slice(0, MAX_LENGTH - suffix.length).replace(/[_-]+$/, '');
  const safeStem = stem.length >= 1 ? stem : 'grower';

  return `${safeStem}${suffix}`;
}
