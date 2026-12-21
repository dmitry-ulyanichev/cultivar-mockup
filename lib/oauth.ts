import 'server-only';
import {
  createHash,
  createPrivateKey,
  randomBytes,
  sign,
  timingSafeEqual,
} from 'node:crypto';
import { query } from './db';

/**
 * Social sign-in with Google and Apple.
 *
 * Authorization Code flow with PKCE, state, and nonce per attempt. The state
 * row lives in Postgres so the browser only needs an opaque httpOnly cookie,
 * and the exact redirect_uri is carried through the handshake.
 *
 * Scopes are deliberately minimal: verified email plus basic profile (used
 * only to propose a public handle). No contacts, posts, or friend lists.
 */

export type OAuthProvider = 'google' | 'apple';
export type OAuthMode = 'login' | 'register';

export interface OAuthConfig {
  provider: OAuthProvider;
  clientId: string;
  clientSecret: string;
  authorizeUrl: string;
  tokenUrl: string;
  scope: string;
}

export interface OAuthIdentity {
  providerAccountId: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
}

export interface OAuthStateRecord {
  codeVerifier: string;
  nonce: string;
  redirectUri: string;
  mode: OAuthMode;
  nextPath: string | null;
}

const STATE_TTL_MINUTES = 10;

const env = (name: string): string | null => {
  const value = process.env[name]?.trim();
  return value ? value : null;
};

const hashToken = (value: string) =>
  createHash('sha256').update(value).digest('hex');

function base64urlJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/**
 * Apple's client secret is a short-lived ES256 JWT signed by the team's
 * private key. `APPLE_PRIVATE_KEY` may contain literal `\n` sequences when
 * supplied through an environment file.
 */
function appleClientSecret(clientId: string): string | null {
  const teamId = env('APPLE_TEAM_ID');
  const keyId = env('APPLE_KEY_ID');
  const rawKey = env('APPLE_PRIVATE_KEY');
  if (!teamId || !keyId || !rawKey) return null;

  const pem = rawKey.includes('\\n') ? rawKey.replace(/\\n/g, '\n') : rawKey;
  const now = Math.floor(Date.now() / 1000);
  const header = base64urlJson({ alg: 'ES256', kid: keyId });
  const payload = base64urlJson({
    iss: teamId,
    iat: now,
    exp: now + 300,
    aud: 'https://appleid.apple.com',
    sub: clientId,
  });
  const signingInput = `${header}.${payload}`;
  const signature = sign('sha256', Buffer.from(signingInput), {
    key: createPrivateKey(pem),
    dsaEncoding: 'ieee-p1363',
  });

  return `${signingInput}.${signature.toString('base64url')}`;
}

export function isOAuthProvider(value: string): value is OAuthProvider {
  return value === 'google' || value === 'apple';
}

export function oauthStateCookieName(provider: OAuthProvider): string {
  return `strainyard_oauth_state_${provider}`;
}

export function getOAuthConfig(provider: OAuthProvider): OAuthConfig | null {
  if (provider === 'google') {
    const clientId = env('GOOGLE_CLIENT_ID');
    const clientSecret = env('GOOGLE_CLIENT_SECRET');
    if (!clientId || !clientSecret) return null;

    return {
      provider,
      clientId,
      clientSecret,
      authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      scope: 'openid email profile',
    };
  }

  const clientId = env('APPLE_CLIENT_ID');
  if (!clientId) return null;
  const clientSecret = appleClientSecret(clientId);
  if (!clientSecret) return null;

  return {
    provider,
    clientId,
    clientSecret,
    authorizeUrl: 'https://appleid.apple.com/auth/authorize',
    tokenUrl: 'https://appleid.apple.com/auth/token',
    scope: 'name email',
  };
}

export function resolveRedirectUri(
  request: Request,
  provider: OAuthProvider
): string {
  const configured = env('APP_URL')?.replace(/\/+$/, '');
  if (configured) return `${configured}/auth/callback/${provider}`;

  const url = new URL(request.url);
  const forwardedProto = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim();
  const forwardedHost = request.headers
    .get('x-forwarded-host')
    ?.split(',')[0]
    ?.trim();
  const protocol = forwardedProto || url.protocol.replace(':', '');
  const host = forwardedHost || request.headers.get('host') || url.host;

  return `${protocol}://${host}/auth/callback/${provider}`;
}

export async function createOAuthState(input: {
  provider: OAuthProvider;
  mode: OAuthMode;
  redirectUri: string;
  nextPath?: string | null;
}): Promise<{ state: string; codeChallenge: string; nonce: string }> {
  const state = randomBytes(32).toString('base64url');
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  const nonce = randomBytes(24).toString('base64url');

  await query(
    `insert into oauth_states
       (state_hash, provider, code_verifier, nonce, redirect_uri, mode, next_path, expires_at)
     values ($1, $2, $3, $4, $5, $6, $7, now() + ($8 || ' minutes')::interval)`,
    [
      hashToken(state),
      input.provider,
      codeVerifier,
      nonce,
      input.redirectUri,
      input.mode,
      input.nextPath ?? null,
      String(STATE_TTL_MINUTES),
    ]
  );

  return { state, codeChallenge, nonce };
}

export async function consumeOAuthState(input: {
  provider: OAuthProvider;
  state: string;
  cookieState: string | undefined;
}): Promise<OAuthStateRecord | null> {
  if (
    !input.cookieState ||
    input.cookieState.length !== input.state.length
  ) {
    return null;
  }

  const a = Buffer.from(input.cookieState);
  const b = Buffer.from(input.state);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  const rows = await query<{
    code_verifier: string;
    nonce: string;
    redirect_uri: string;
    mode: OAuthMode;
    next_path: string | null;
  }>(
    `update oauth_states
        set consumed_at = now()
      where state_hash = $1
        and provider = $2
        and consumed_at is null
        and expires_at > now()
      returning code_verifier, nonce, redirect_uri, mode, next_path`,
    [hashToken(input.state), input.provider]
  );

  const row = rows[0];
  if (!row) return null;

  return {
    codeVerifier: row.code_verifier,
    nonce: row.nonce,
    redirectUri: row.redirect_uri,
    mode: row.mode,
    nextPath: row.next_path,
  };
}

export function buildAuthorizeUrl(
  config: OAuthConfig,
  params: {
    redirectUri: string;
    state: string;
    codeChallenge: string;
    nonce: string;
  }
): URL {
  const url = new URL(config.authorizeUrl);
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', config.scope);
  url.searchParams.set('state', params.state);
  url.searchParams.set('nonce', params.nonce);
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');

  // Apple posts the authorization response cross-site when scopes are asked.
  if (config.provider === 'apple') {
    url.searchParams.set('response_mode', 'form_post');
  }

  return url;
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('oauth_invalid_id_token');

  try {
    return JSON.parse(
      Buffer.from(parts[1], 'base64url').toString('utf8')
    ) as Record<string, unknown>;
  } catch {
    throw new Error('oauth_invalid_id_token');
  }
}

/**
 * Exchanges the authorization code and validates the ID token claims.
 *
 * The token comes straight from the provider's token endpoint over TLS, so
 * claim validation (issuer, audience, expiry, nonce) is what matters here.
 */
export async function exchangeCode(
  config: OAuthConfig,
  input: {
    code: string;
    redirectUri: string;
    codeVerifier: string;
    nonce: string;
  }
): Promise<OAuthIdentity> {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: input.code,
    redirect_uri: input.redirectUri,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    code_verifier: input.codeVerifier,
  });

  const response = await fetch(config.tokenUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      accept: 'application/json',
    },
    body,
  });

  if (!response.ok) {
    throw new Error(`oauth_token_exchange_failed_${response.status}`);
  }

  const payload = (await response.json()) as { id_token?: unknown };
  if (typeof payload.id_token !== 'string') {
    throw new Error('oauth_missing_id_token');
  }

  const claims = decodeJwtPayload(payload.id_token);
  const now = Math.floor(Date.now() / 1000);
  const validIssuers =
    config.provider === 'google'
      ? ['https://accounts.google.com', 'accounts.google.com']
      : ['https://appleid.apple.com'];

  if (typeof claims.iss !== 'string' || !validIssuers.includes(claims.iss)) {
    throw new Error('oauth_invalid_issuer');
  }

  const audiences =
    typeof claims.aud === 'string'
      ? [claims.aud]
      : Array.isArray(claims.aud)
        ? claims.aud
        : [];
  if (!audiences.includes(config.clientId)) {
    throw new Error('oauth_invalid_audience');
  }

  if (
    typeof claims.exp !== 'number' ||
    claims.exp < now - 60 ||
    claims.nonce !== input.nonce
  ) {
    throw new Error('oauth_invalid_claims');
  }

  if (typeof claims.sub !== 'string' || !claims.sub) {
    throw new Error('oauth_missing_subject');
  }

  return {
    providerAccountId: claims.sub,
    email: typeof claims.email === 'string' ? claims.email : null,
    emailVerified:
      claims.email_verified === true || claims.email_verified === 'true',
    name: typeof claims.name === 'string' ? claims.name : null,
  };
}
