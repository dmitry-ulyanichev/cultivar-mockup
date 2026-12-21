import { NextResponse } from 'next/server';
import { isSecureRequest } from '@/lib/cookies';
import { safeNextPath } from '@/lib/auth-next';
import {
  buildAuthorizeUrl,
  createOAuthState,
  getOAuthConfig,
  isOAuthProvider,
  oauthStateCookieName,
  resolveRedirectUri,
} from '@/lib/oauth';

/**
 * Starts a social sign-in handshake.
 *
 * Stored parameters live in `oauth_states`; the browser gets only an httpOnly
 * state cookie scoped to /auth. If a provider is not configured the visitor is
 * sent back to the form with an explanation rather than a dead redirect.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  const { provider } = await params;
  if (!isOAuthProvider(provider)) {
    return NextResponse.json({ error: 'unknown_provider' }, { status: 404 });
  }

  const url = new URL(request.url);
  const mode = url.searchParams.get('mode') === 'register' ? 'register' : 'login';
  const nextPath = safeNextPath(url.searchParams.get('next')) ?? undefined;

  const fail = (error: string) => {
    const target = new URL(
      mode === 'register' ? '/auth/register' : '/auth/login',
      request.url
    );
    target.searchParams.set('error', error);
    if (nextPath) target.searchParams.set('next', nextPath);
    return NextResponse.redirect(target);
  };

  let config;
  try {
    config = getOAuthConfig(provider);
  } catch (error) {
    console.error('[oauth] provider configuration failed', provider, error);
    return fail('oauth_not_configured');
  }

  if (!config) return fail('oauth_not_configured');

  try {
    const redirectUri = resolveRedirectUri(request, provider);
    const handshake = await createOAuthState({
      provider,
      mode,
      redirectUri,
      nextPath,
    });
    const authorizeUrl = buildAuthorizeUrl(config, {
      redirectUri,
      state: handshake.state,
      codeChallenge: handshake.codeChallenge,
      nonce: handshake.nonce,
    });

    const response = NextResponse.redirect(authorizeUrl);
    const secure = isSecureRequest({
      protocol: url.protocol,
      forwardedProto:
        request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ?? null,
    });

    response.cookies.set({
      name: oauthStateCookieName(provider),
      value: handshake.state,
      httpOnly: true,
      // Apple posts back cross-site (response_mode=form_post), so its state
      // cookie must be SameSite=None; Secure to be visible on the callback.
      sameSite: provider === 'apple' ? 'none' : 'lax',
      secure: provider === 'apple' ? true : secure,
      path: '/auth',
      maxAge: 600,
    });

    return response;
  } catch (error) {
    console.error('[oauth] could not start sign-in', provider, error);
    return fail('oauth_failed');
  }
}
