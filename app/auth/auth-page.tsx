import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getAuthUser } from '@/lib/auth';
import { AuthForm } from './auth-form';

/**
 * Sign in / register.
 *
 * Reads the auth cookie, so it lives inside Suspense: with Cache Components the
 * route's static shell must not depend on per-request state.
 */

async function AuthContent({ mode }: { mode: 'login' | 'register' }) {
  const user = await getAuthUser();
  if (user) redirect('/account');

  return (
    <>
      <header className="max-w-2xl">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-leaf-400">
          {mode === 'login' ? 'Welcome back' : 'Create an account'}
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight">
          {mode === 'login' ? 'Sign in' : 'Register'}
        </h1>
        <p className="mt-3 text-sm text-mist-400">
          Reviews, likes, and replies need an account. Anything you did as a
          guest — including finder drafts — is kept and carried over.
        </p>
      </header>

      <div className="mt-8">
        <AuthForm mode={mode} />
      </div>

      <p className="mt-6 text-sm text-mist-500">
        {mode === 'login' ? (
          <>
            No account yet?{' '}
            <Link href="/auth/register" className="text-leaf-300 hover:underline">
              Register
            </Link>
          </>
        ) : (
          <>
            Already registered?{' '}
            <Link href="/auth/login" className="text-leaf-300 hover:underline">
              Sign in
            </Link>
          </>
        )}
      </p>
    </>
  );
}

export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-16">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-white/5" />}>
        <AuthContent mode={mode} />
      </Suspense>
    </main>
  );
}
