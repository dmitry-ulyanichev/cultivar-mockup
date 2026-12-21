import type { Route } from 'next';

/**
 * Validates a post-auth destination before it is used in a redirect.
 *
 * Only same-origin relative paths are allowed, so a crafted `next` value can
 * never bounce a user to another site. Auth routes and their error states are
 * rejected as well, otherwise a failed sign-in could redirect back into the
 * auth form forever.
 */
export function safeNextPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;

  const value = raw.trim();
  if (!value || value.length > 2048) return null;
  if (!value.startsWith('/') || value.startsWith('//')) return null;
  // Browsers normalize backslashes to slashes in URLs; reject them outright.
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return null;

  let url: URL;
  try {
    url = new URL(value, 'http://strainyard.local');
  } catch {
    return null;
  }

  if (url.origin !== 'http://strainyard.local') return null;
  if (url.pathname === '/auth' || url.pathname.startsWith('/auth/')) {
    return null;
  }

  return `${url.pathname}${url.search}${url.hash}`;
}

/** Redirect target after a successful sign-in/registration. */
export function postAuthRedirect(raw: unknown): Route {
  return (safeNextPath(raw) ?? '/account') as Route;
}

export function authPath(
  mode: 'login' | 'register',
  nextPath?: string | null
): Route {
  const base = mode === 'register' ? '/auth/register' : '/auth/login';
  const safe = safeNextPath(nextPath);
  return (safe ? `${base}?next=${encodeURIComponent(safe)}` : base) as Route;
}
