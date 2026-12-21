'use server';

import { revalidatePath } from 'next/cache';
import { strainPath } from '@/lib/strain-url';
import {
  submitReview,
  type ReviewDifficulty,
  type ReviewEnvironment,
  type ReviewOdor,
} from '@/lib/reviews';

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

function asNumber(raw: string): number | null {
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

export async function submitReviewAction(
  _prev: ReviewFormState,
  formData: FormData
): Promise<ReviewFormState> {
  const breederSlug = asText(formData.get('breederSlug'));
  const strainSlug = asText(formData.get('strainSlug'));
  const rawRating = asText(formData.get('rating'));
  const body = asText(formData.get('body')) || null;

  const rating = asNumber(rawRating);
  if (rating === null || rating < 1 || rating > 5) {
    return {
      status: 'error',
      message: 'Select a 1 to 5 star rating before submitting.',
    };
  }

  const rawSativa = asText(formData.get('sativaPerceivedPct'));
  const sativaParsed = asNumber(rawSativa);
  const sativaPerceivedPct =
    sativaParsed !== null && sativaParsed >= 0 && sativaParsed <= 100
      ? Math.round(sativaParsed)
      : null;

  const mediaIds = formData
    .getAll('mediaId')
    .filter((value): value is string => typeof value === 'string');

  const flavors = formData
    .getAll('flavor')
    .filter((value): value is string => typeof value === 'string');
  const effects = formData
    .getAll('effect')
    .filter((value): value is string => typeof value === 'string');

  const likedTraits = [
    ...flavors.map((value) => `flavor:${value}`),
    ...effects.map((value) => `effect:${value}`),
  ];

  const environmentRaw = asText(formData.get('environment')).toLowerCase();
  const environment: ReviewEnvironment | null =
    environmentRaw === 'indoor' ||
    environmentRaw === 'outdoor' ||
    environmentRaw === 'greenhouse'
      ? environmentRaw
      : null;

  const difficultyRaw = asText(formData.get('growDifficulty')).toLowerCase();
  const growDifficulty: ReviewDifficulty | null =
    difficultyRaw === 'easy' ||
    difficultyRaw === 'medium' ||
    difficultyRaw === 'hard'
      ? difficultyRaw
      : null;

  const odorRaw = asText(formData.get('odorLevel')).toLowerCase();
  const odorLevel: ReviewOdor | null =
    odorRaw === 'low' || odorRaw === 'medium' || odorRaw === 'high'
      ? odorRaw
      : null;

  const rawDuration = asNumber(asText(formData.get('durationWeeks')));
  const durationWeeks =
    rawDuration !== null && rawDuration >= 1 && rawDuration <= 52
      ? rawDuration
      : null;

  const rawYield = asNumber(asText(formData.get('yieldGPlant')));
  const yieldGPlant =
    rawYield !== null && rawYield >= 0 && rawYield <= 10000 ? rawYield : null;

  const rawHeight = asNumber(asText(formData.get('matureHeightCm')));
  const matureHeightCm =
    rawHeight !== null && rawHeight >= 1 && rawHeight <= 1000 ? rawHeight : null;

  // Grow-only answers only make sense when a cultivation environment was
  // chosen. If the reviewer skipped grow questions, clear the whole block.
  const grew = environment !== null;

  const result = await submitReview({
    breederSlug,
    strainSlug,
    rating,
    body,
    sativaPerceivedPct,
    likedTraits,
    dislikedTraits: [],
    environment,
    growDifficulty: grew ? growDifficulty : null,
    odorLevel: grew ? odorLevel : null,
    durationWeeks: grew ? durationWeeks : null,
    yieldGPlant: grew ? yieldGPlant : null,
    matureHeightCm: grew ? matureHeightCm : null,
    mediaIds,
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
