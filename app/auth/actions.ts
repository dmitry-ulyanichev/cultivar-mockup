'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { login, register } from '@/lib/account';
import { destroyAuthSession } from '@/lib/auth';
import { postAuthRedirect } from '@/lib/auth-next';

/**
 * Auth actions.
 *
 * Server Actions are the right home for these because they may set cookies,
 * which Server Components cannot. Each returns an error string for the form to
 * render rather than throwing, so a wrong password is a normal UI state.
 */

export interface AuthFormState {
  error: string | null;
}

const asText = (value: FormDataEntryValue | null) =>
  typeof value === 'string' ? value.trim() : '';

export async function registerAction(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = asText(formData.get('email'));
  const handle = asText(formData.get('handle'));
  const password = asText(formData.get('password'));

  if (!email || !handle || !password) {
    return { error: 'All fields are required.' };
  }

  if (password.length < 8) {
    return { error: 'Use at least 8 characters for the password.' };
  }

  const result = await register({ email, handle, password });

  if (!result.ok) {
    return {
      error:
        result.error === 'email_taken'
          ? 'That email is already registered.'
          : result.error === 'handle_taken'
            ? 'That handle is taken.'
            : 'Could not create the account.',
    };
  }

  revalidatePath('/', 'layout');
  redirect(postAuthRedirect(formData.get('next')));
}

export async function loginAction(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = asText(formData.get('email'));
  const password = asText(formData.get('password'));

  if (!email || !password) {
    return { error: 'Email and password are required.' };
  }

  const result = await login({ email, password });

  if (!result.ok) {
    return { error: 'Email or password is incorrect.' };
  }

  revalidatePath('/', 'layout');
  redirect(postAuthRedirect(formData.get('next')));
}

export async function signOutAction(): Promise<void> {
  await destroyAuthSession();
  revalidatePath('/', 'layout');
  redirect('/');
}
