'use server';

import { revalidatePath } from 'next/cache';
import { strainPath } from '@/lib/strain-url';
import { submitReview } from '@/lib/reviews';

/**
 * Review submission action.
 *
 * Returns a state object instead of redirecting so a rejected submission can
 * show the AI's reason in place. The strain page stays put either way.
 */

export interface ReviewFormState {
  status: 'idle' | 'submitted' | 'rejected' | 'error';
  message: string | null;
}

const asText = (value: FormDataEntryValue | null) =>
  typeof value === 'string' ? value.trim() : '';

export async function submitReviewAction(
  _prev: ReviewFormState,
  formData: FormData
): Promise<ReviewFormState> {
  const breederSlug = asText(formData.get('breederSlug'));
  const strainSlug = asText(formData.get('strainSlug'));
  const rawRating = asText(formData.get('rating'));
  const body = asText(formData.get('body')) || null;

  const rating = rawRating ? Number(rawRating) : null;
  if (rating !== null && (Number.isNaN(rating) || rating < 1 || rating > 5)) {
    return { status: 'error', message: 'Rating must be between 1 and 5.' };
  }

  const rawSativa = asText(formData.get('sativaPerceivedPct'));
  const sativaParsed = rawSativa ? Number(rawSativa) : null;
  const sativaPerceivedPct =
    sativaParsed !== null &&
    !Number.isNaN(sativaParsed) &&
    sativaParsed >= 0 &&
    sativaParsed <= 100
      ? sativaParsed
      : null;

  const likedTraits = formData
    .getAll('likedTraits')
    .filter((value): value is string => typeof value === 'string');

  const result = await submitReview({
    breederSlug,
    strainSlug,
    rating,
    body,
    sativaPerceivedPct,
    likedTraits,
    dislikedTraits: [],
  });

  if (!result.ok) {
    return {
      status: 'error',
      message:
        result.error === 'unauthenticated'
          ? 'Please sign in to review.'
          : result.error === 'already_reviewed'
            ? 'You have already reviewed this strain.'
            : 'That strain could not be found.',
    };
  }

  revalidatePath(strainPath(breederSlug, strainSlug));

  if (result.status === 'rejected') {
    return {
      status: 'rejected',
      message: result.reason ?? 'This review could not be accepted.',
    };
  }

  return {
    status: 'submitted',
    message: 'Thanks — your review is awaiting approval.',
  };
}
