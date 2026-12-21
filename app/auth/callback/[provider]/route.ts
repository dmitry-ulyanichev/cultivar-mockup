import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { isSecureRequest } from '@/lib/cookies';
import { safeNextPath } from '@/lib/auth-next';
import { loginWithOAuth } from '@/lib/account';
import {
  consumeOAuthState,
  exchangeCode,
  getOAuthConfig,
  isOAuthProvider,
  oauthStateCookieName,
  type OAuthProvider,
} from '@/lib/oauth';

/**
 * Completes a Google/Apple sign-in.
 *
 * GET serves Google's query callback; POST serves Apple's form_post callback.
 * The state row is consumed atomically, so a replayed callback cannot sign
 * anyone in twice even if the cookie is still around.
 */

function clearStateCookie(
  cookieStore: Awaited<ReturnType<typeof cookies>>,
  provider: OAuthProvider,
  request: Request
) {
  const secure = isSecureRequest({
    protocol: new URL(request.url).protocol,
    forwardedProto:
      request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ?? null,
  });

  cookieStore.set({
    name: oauthStateCookieName(provider),
    value: '',
    path: '/auth',
    maxAge: 0,
    httpOnly: true,
    sameSite: provider === 'apple' ? 'none' : 'lax',
    secure: provider === 'apple' ? true : secure,
  });
}

function paramsFromFormData(form: FormData): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of form.entries()) {
    if (typeof value === 'string') params.set(key, value);
  }
  return params;
}

function appleDisplayName(raw: string | null): string | null {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as {
      name?: { firstName?: string; lastName?: string };
    };
    const parts = [parsed.name?.firstName, parsed.name?.lastName]
      .map((part) => part?.trim())
      .filter(Boolean);
    return parts.length > 0 ? parts.join(' ') : null;
  } catch {
    return null;
  }
}

async function handleCallback(
  request: Request,
  providerParam: string,
  params: URLSearchParams
): Promise<Response> {
  if (!isOAuthProvider(providerParam)) {
    return NextResponse.json({ error: 'unknown_provider' }, { status: 404 });
  }

  const provider = providerParam;
  const cookieStore = await cookies();
  const cookieState = cookieStore.get(oauthStateCookieName(provider))?.value;
  const state = params.get('state');

  const consumed =
    state !== null
      ? await consumeOAuthState({ provider, state, cookieState })
      : null;
  const mode = consumed?.mode ?? 'login';

  clearStateCookie(cookieStore, provider, request);

  const nextPath = safeNextPath(consumed?.nextPath) ?? undefined;

  const fail = (error: string) => {
    const target = new URL(
      mode === 'register' ? '/auth/register' : '/auth/login',
      request.url
    );
    target.searchParams.set('error', error);
    if (nextPath) target.searchParams.set('next', nextPath);
    return NextResponse.redirect(target);
  };

  const providerError = params.get('error');
  if (providerError) {
    const cancelled =
      providerError === 'access_denied' ||
      providerError === 'user_cancelled_authorize' ||
      providerError === 'user_cancelled_login';
    return fail(cancelled ? 'oauth_cancelled' : 'oauth_failed');
  }

  const code = params.get('code');
  if (!code) return fail('oauth_failed');
  if (!consumed) return fail('oauth_state');

  let config;
  try {
    config = getOAuthConfig(provider);
  } catch (error) {
    console.error('[oauth] provider configuration failed', provider, error);
    return fail('oauth_not_configured');
  }

  if (!config) return fail('oauth_not_configured');

  let identity;
  try {
    identity = await exchangeCode(config, {
      code,
      redirectUri: consumed.redirectUri,
      codeVerifier: consumed.codeVerifier,
      nonce: consumed.nonce,
    });
  } catch (error) {
    console.error('[oauth] token exchange failed', provider, error);
    return fail('oauth_failed');
  }

  if (!identity.email || !identity.emailVerified) {
    return fail('oauth_email_unavailable');
  }

  const displayName =
    identity.name ??
    (provider === 'apple' ? appleDisplayName(params.get('user')) : null);

  const result = await loginWithOAuth({
    provider,
    providerAccountId: identity.providerAccountId,
    email: identity.email,
    emailVerified: identity.emailVerified,
    displayName,
  });

  if (!result.ok) {
    return fail(
      result.error === 'email_unavailable'
        ? 'oauth_email_unavailable'
        : result.error === 'account_exists'
          ? 'oauth_account_exists'
          : 'oauth_failed'
    );
  }

  revalidatePath('/', 'layout');
  return NextResponse.redirect(
    new URL(nextPath ?? '/account', request.url)
  );
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  const { provider } = await params;
  return handleCallback(
    request,
    provider,
    new URL(request.url).searchParams
  );
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  const { provider } = await params;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'invalid_form' }, { status: 400 });
  }

  return handleCallback(request, provider, paramsFromFormData(form));
}
