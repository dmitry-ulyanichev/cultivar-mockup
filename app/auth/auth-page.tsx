import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getAuthUser } from '@/lib/auth';
import { authPath, postAuthRedirect, safeNextPath } from '@/lib/auth-next';
import { AuthForm } from './auth-form';

/**
 * Sign in / register.
 *
 * Reads the auth cookie, so it lives inside Suspense: with Cache Components the
 * route's static shell must not depend on per-request state.
 *
 * Layout follows the mockup's auth gate: one compact card with lock icon,
 * explanation, segmented account-access switch, and the focused form.
 */

function LockIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

type AuthSearchParams = Promise<{
  error?: string | string[] | undefined;
  next?: string | string[] | undefined;
}>;

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  oauth_cancelled: 'Sign-in was cancelled.',
  oauth_not_configured:
    'That sign-in provider is not configured yet. Use email and password instead.',
  oauth_state: 'Your sign-in session expired. Please try again.',
  oauth_email_unavailable:
    'We could not read a verified email address from that account.',
  oauth_account_exists:
    'An account with that email already exists. Sign in with your email and password instead.',
  oauth_failed: 'Could not sign in with that provider. Please try again.',
};

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4">
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.27-2.09 3.57-5.17 3.57-8.82Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-3.01c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.28v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28a7.2 7.2 0 0 1 0-4.56V6.63H1.28a12 12 0 0 0 0 10.74l3.99-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.52 11.52 0 0 0 12 0 12 12 0 0 0 1.28 6.63l3.99 3.09C6.22 6.88 8.87 4.77 12 4.77Z"
      />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-4 w-4">
      <path d="M16.84 12.66c-.02-2.3 1.88-3.42 1.97-3.47-1.07-1.57-2.74-1.78-3.33-1.8-1.4-.14-2.77.85-3.48.85-.73 0-1.84-.84-3.03-.82-1.55.02-2.99.91-3.79 2.3-1.62 2.81-.41 6.97 1.16 9.25.78 1.11 1.7 2.36 2.9 2.31 1.17-.05 1.61-.75 3.02-.75 1.4 0 1.8.75 3.03.73 1.25-.02 2.03-1.14 2.79-2.26.89-1.3 1.26-2.55 1.28-2.62-.03-.01-2.48-.95-2.52-3.72ZM14.58 5.94c.64-.78 1.07-1.86.95-2.94-.93.04-2.06.62-2.73 1.4-.6.69-1.12 1.8-.98 2.86 1.04.08 2.1-.53 2.76-1.32Z" />
    </svg>
  );
}

const socialButton =
  'flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg border border-white/[0.12] bg-ink-950 px-4 py-2.5 text-sm font-medium text-mist-100 transition-colors hover:border-white/25 hover:bg-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-300/60';

function SocialLogin({
  mode,
  nextPath,
}: {
  mode: 'login' | 'register';
  nextPath?: string;
}) {
  const nextQuery = nextPath ? `&next=${encodeURIComponent(nextPath)}` : '';
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <a
          href={`/auth/oauth/google?mode=${mode}${nextQuery}`}
          className={socialButton}
        >
          <GoogleIcon />
          Continue with Google
        </a>
        <a
          href={`/auth/oauth/apple?mode=${mode}${nextQuery}`}
          className={socialButton}
        >
          <AppleIcon />
          Continue with Apple
        </a>
      </div>
      <p className="text-[11px] leading-relaxed text-mist-600">
        Google and Apple share only your verified email and basic profile. Your
        email and real name are never shown publicly.
      </p>
      <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-mist-600">
        <span aria-hidden="true" className="h-px flex-1 bg-white/[0.08]" />
        or continue with email
        <span aria-hidden="true" className="h-px flex-1 bg-white/[0.08]" />
      </div>
    </div>
  );
}

async function AuthContent({
  mode,
  searchParams,
}: {
  mode: 'login' | 'register';
  searchParams?: AuthSearchParams;
}) {
  const query = searchParams ? await searchParams : {};
  const nextPath = safeNextPath(query.next) ?? undefined;

  const user = await getAuthUser();
  if (user) redirect(postAuthRedirect(nextPath));

  const errorCode = typeof query.error === 'string' ? query.error : null;
  const oauthError = errorCode
    ? (OAUTH_ERROR_MESSAGES[errorCode] ?? OAUTH_ERROR_MESSAGES.oauth_failed)
    : null;

  const tabClass = (active: boolean) =>
    `flex items-center justify-center whitespace-nowrap rounded-md py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-leaf-400 ${
      active
        ? 'bg-ink-800 text-mist-50'
        : 'text-mist-500 hover:text-mist-300'
    }`;

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
      <section className="flex flex-col gap-5 rounded-xl border border-white/[0.08] bg-ink-900 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div
            aria-hidden="true"
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-ink-800 text-leaf-300"
          >
            <LockIcon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-xl font-semibold tracking-tight text-mist-50 sm:text-2xl">
              {mode === 'login'
                ? 'Sign in to share your grow'
                : 'Create an account'}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-mist-500 sm:text-sm">
              Only registered members can submit reviews, media, and strain
              data.
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Account access"
          className="grid grid-cols-2 gap-1 rounded-lg border border-white/[0.08] bg-ink-950 p-1"
        >
          <Link
            href={authPath('register', nextPath)}
            role="tab"
            aria-selected={mode === 'register'}
            className={tabClass(mode === 'register')}
          >
            Create account
          </Link>
          <Link
            href={authPath('login', nextPath)}
            role="tab"
            aria-selected={mode === 'login'}
            className={tabClass(mode === 'login')}
          >
            Sign in
          </Link>
        </div>

        {oauthError && (
          <p
            role="alert"
            className="rounded-lg border border-rose-400/20 bg-rose-400/10 px-3 py-2 text-xs text-rose-200"
          >
            {oauthError}
          </p>
        )}

        <SocialLogin mode={mode} nextPath={nextPath} />

        <AuthForm mode={mode} nextPath={nextPath} />
      </section>
    </div>
  );
}

export default function AuthPage({
  mode,
  searchParams,
}: {
  mode: 'login' | 'register';
  searchParams?: AuthSearchParams;
}) {
  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-16">
      <Suspense
        fallback={
          <div className="mx-auto h-96 max-w-[560px] animate-pulse rounded-xl bg-white/5" />
        }
      >
        <AuthContent mode={mode} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
