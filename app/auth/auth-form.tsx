'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { loginAction, registerAction, type AuthFormState } from './actions';

/**
 * Sign-in / register forms.
 *
 * Follows the mockup's auth gate layout: one card with segmented view switch
 * at the top and focused fields below. Each mode keeps its own
 * `useActionState` so switching routes cannot carry error state across.
 */

const initial: AuthFormState = { error: null };

const field =
  'h-11 w-full rounded-lg border border-white/[0.12] bg-ink-950 px-3.5 text-sm text-mist-50 placeholder:text-mist-600 focus:border-leaf-400/80 focus:outline-none focus:ring-1 focus:ring-leaf-400/50';

const label = 'text-xs font-medium text-mist-300';
const hint = 'font-normal text-mist-600';

export function AuthForm({
  mode,
  nextPath,
}: {
  mode: 'login' | 'register';
  nextPath?: string;
}) {
  return mode === 'login' ? (
    <LoginForm nextPath={nextPath} />
  ) : (
    <RegisterForm nextPath={nextPath} />
  );
}

function RegisterForm({ nextPath }: { nextPath?: string }) {
  const [state, formAction, pending] = useActionState(registerAction, initial);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {nextPath && <input type="hidden" name="next" value={nextPath} />}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="reg-handle" className={label}>
          Nickname
        </label>
        <input
          id="reg-handle"
          name="handle"
          type="text"
          required
          autoComplete="username"
          pattern="[A-Za-z0-9_-]{3,24}"
          title="3–24 letters, numbers, underscores or hyphens"
          placeholder="e.g. north_tent"
          className={field}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="reg-email" className={label}>
          Email address
        </label>
        <input
          id="reg-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          className={field}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="reg-pass" className={label}>
          Password <span className={hint}>(8+ characters)</span>
        </label>
        <input
          id="reg-pass"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          placeholder="Create a strong password"
          className={field}
        />
      </div>

      <label className="flex cursor-pointer items-start gap-2.5 pt-1 text-xs leading-relaxed text-mist-400">
        <input
          type="checkbox"
          required
          className="mt-0.5 rounded border-white/25 bg-ink-950 text-leaf-400 focus:ring-leaf-400"
        />
        <span>
          I confirm that the reviews and grow data I share reflect my personal
          experience and understand that submissions are screened before
          publication.
        </span>
      </label>

      {state.error && (
        <p role="alert" className="text-xs text-rose-300">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="min-h-[44px] w-full rounded-lg bg-leaf-400 px-4 py-2.5 text-sm font-semibold text-ink-950 transition-colors hover:bg-leaf-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-300 disabled:opacity-60"
      >
        {pending ? 'Creating account…' : 'Create account'}
      </button>
    </form>
  );
}

function LoginForm({ nextPath }: { nextPath?: string }) {
  const [state, formAction, pending] = useActionState(loginAction, initial);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {nextPath && <input type="hidden" name="next" value={nextPath} />}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="signin-email" className={label}>
          Email address
        </label>
        <input
          id="signin-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          className={field}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="signin-pass" className={label}>
          Password
        </label>
        <input
          id="signin-pass"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          placeholder="Your password"
          className={field}
        />
      </div>

      {state.error && (
        <p role="alert" className="text-xs text-rose-300">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="min-h-[44px] w-full rounded-lg bg-leaf-400 px-4 py-2.5 text-sm font-semibold text-ink-950 transition-colors hover:bg-leaf-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-300 disabled:opacity-60"
      >
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
