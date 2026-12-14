'use server';

import { revalidatePath } from 'next/cache';
import { getAuthUser } from '@/lib/auth';
import { approveReview, rejectReview } from '@/lib/review-moderation';

/**
 * Manual approval actions.
 *
 * Admin-only. The check lives here rather than in the UI so a forged form
 * submission cannot approve content.
 */

export async function approveAction(formData: FormData): Promise<void> {
  const user = await getAuthUser();
  if (!user?.isAdmin) return;

  const opinionId = formData.get('opinionId');
  if (typeof opinionId !== 'string') return;

  await approveReview(opinionId, user.userId);
  revalidatePath('/account');
}

export async function rejectAction(formData: FormData): Promise<void> {
  const user = await getAuthUser();
  if (!user?.isAdmin) return;

  const opinionId = formData.get('opinionId');
  if (typeof opinionId !== 'string') return;

  await rejectReview(opinionId, user.userId);
  revalidatePath('/account');
}
