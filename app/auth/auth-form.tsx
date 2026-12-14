'use client';

import { useActionState } from 'react';
import { loginAction, registerAction, type AuthFormState } from './actions';

/**
 * Sign-in / register form.
 *
 * One component, two modes, because the fields are nearly identical and the
 * failure states are the same shape. `useActionState` gives progressive
 * enhancement for free: the form still submits without JS.
 */

const initial: AuthFormState = { error: null };

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const action = mode === 'login' ? loginAction : registerAction;
  const [state, formAction, pending] = useActionState(action, initial);

  const field =
    'w-full rounded-lg border border-white/10 bg-ink-950 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-600 focus:border-leaf-400/60 focus:outline-none';

  return (
    <form action={formAction} className="flex max-w-sm flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-xs text-mist-400">
        Email
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className={field}
        />
      </label>

      {mode === 'register' && (
        <label className="flex flex-col gap-1.5 text-xs text-mist-400">
          Handle
          <input
            name="handle"
            required
            autoComplete="username"
            pattern="[A-Za-z0-9_-]{3,24}"
            title="3–24 letters, numbers, underscores or hyphens"
            className={field}
          />
        </label>
      )}

      <label className="flex flex-col gap-1.5 text-xs text-mist-400">
        Password
        <input
          name="password"
          type="password"
          required
          minLength={mode === 'register' ? 8 : undefined}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          className={field}
        />
      </label>

      {state.error && (
        <p role="alert" className="text-sm text-red-400">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-leaf-400 px-4 py-2.5 text-sm font-semibold text-ink-950 transition-colors hover:bg-leaf-300 disabled:opacity-60"
      >
        {pending
          ? 'Working…'
          : mode === 'login'
            ? 'Sign in'
            : 'Create account'}
      </button>
    </form>
  );
}
