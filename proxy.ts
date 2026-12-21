import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  PROFILE_COOKIE,
  PROFILE_HEADER,
  PROFILE_MAX_AGE,
  isSecureRequest,
} from './lib/cookies';

/**
 * Issues the anonymous profile cookie.
 *
 * The cookie is only an identifier. No database work happens here: proxy may
 * run at the CDN edge, so it must stay fast and stateless. The profile row is
 * created lazily by lib/identity.ts on the first server-side read.
 *
 * The id is also forwarded as a request header so the *first* render can see
 * it. A response cookie alone would not be visible to the incoming request.
 */

export function proxy(request: NextRequest) {
  const existing = request.cookies.get(PROFILE_COOKIE)?.value;
  const profileId = existing ?? crypto.randomUUID();

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(PROFILE_HEADER, profileId);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  if (!existing) {
    response.cookies.set({
      name: PROFILE_COOKIE,
      value: profileId,
      httpOnly: true,
      sameSite: 'lax',
      secure: isSecureRequest({
        protocol: request.nextUrl.protocol,
        forwardedProto: request.headers.get('x-forwarded-proto'),
      }),
      path: '/',
      maxAge: PROFILE_MAX_AGE,
    });
  }

  return response;
}

export const config = {
  // Skip static assets and image optimization; only HTML routes need identity.
  // Media uploads are also excluded so Proxy does not buffer large bodies;
  // the upload route checks the auth cookie itself.
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api/reviews/media|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)',
  ],
};
