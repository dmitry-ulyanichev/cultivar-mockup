import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { rateLimit, sweepRateLimits } from '@/lib/rate-limit';
import {
  MEDIA_LIMITS,
  mediaLimitFor,
  sniffMedia,
  stripMediaMetadata,
} from '@/lib/media-upload';
import {
  cleanupExpiredUploads,
  createStagedUpload,
  deleteStagedUpload,
} from '@/lib/review-media';

/**
 * Review media upload.
 *
 * One file per request so a review with several clips does not hit a single
 * oversized body. The file is owned by the signed-in profile and staged until
 * the review is submitted. Proxy skips this route (see proxy.ts), so cookies
 * are checked here directly.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jsonError(
  error: string,
  message: string,
  status: number,
  headers?: HeadersInit
) {
  return NextResponse.json({ error, message }, { status, headers });
}

export async function POST(request: Request) {
  const user = await getAuthUser();
  if (!user) {
    return jsonError('unauthenticated', 'Please sign in to upload media.', 401);
  }

  sweepRateLimits();
  const limit = rateLimit(`media-upload:${user.profileId}`, {
    windowMs: 10 * 60 * 1000,
    max: 30,
  });
  if (!limit.ok) {
    return jsonError(
      'rate_limited',
      'Too many uploads. Please wait a moment and try again.',
      429,
      { 'Retry-After': String(limit.retryAfterSeconds) }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError('invalid_body', 'Upload could not be read.', 400);
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return jsonError('file_required', 'Choose a photo or video to upload.', 400);
  }

  if (file.size <= 0) {
    return jsonError('empty_file', 'That file is empty.', 400);
  }

  if (file.size > Math.max(MEDIA_LIMITS.maxImageBytes, MEDIA_LIMITS.maxVideoBytes)) {
    return jsonError('too_large', 'That file is too large.', 413);
  }

  const raw = Buffer.from(await file.arrayBuffer());
  const detected = sniffMedia(raw);
  if (!detected) {
    return jsonError(
      'unsupported_type',
      'Use a JPG, PNG, WebP, MP4, WebM, or MOV file.',
      415
    );
  }

  const maxBytes = mediaLimitFor(detected.kind);
  if (raw.length > maxBytes) {
    return jsonError(
      'too_large',
      detected.kind === 'photo'
        ? 'Photos must be 10 MB or smaller.'
        : 'Videos must be 40 MB or smaller.',
      413
    );
  }

  let clean: Buffer;
  try {
    clean = stripMediaMetadata(raw, detected);
  } catch {
    return jsonError('invalid_file', 'That file could not be processed.', 400);
  }

  await cleanupExpiredUploads(user.profileId);

  try {
    const upload = await createStagedUpload({
      profileId: user.profileId,
      kind: detected.kind,
      mimeType: detected.mimeType,
      extension: detected.extension,
      buffer: clean,
      originalName: file.name,
    });
    return NextResponse.json(upload, {
      status: 201,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return jsonError(
      'upload_failed',
      'The upload could not be saved. Please try again.',
      500
    );
  }
}

export async function DELETE(request: Request) {
  const user = await getAuthUser();
  if (!user) {
    return jsonError('unauthenticated', 'Please sign in to remove media.', 401);
  }

  const id = new URL(request.url).searchParams.get('id');
  if (!id || !UUID.test(id)) {
    return jsonError('not_found', 'Upload not found.', 404);
  }

  const removed = await deleteStagedUpload(user.profileId, id);
  if (!removed) {
    return jsonError('not_found', 'Upload not found.', 404);
  }

  return new Response(null, { status: 204 });
}
