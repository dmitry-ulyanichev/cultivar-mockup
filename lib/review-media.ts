import 'server-only';
import { randomUUID } from 'node:crypto';
import { query } from '@/lib/db';
import { captionFromFilename } from '@/lib/media-upload';
import {
  deleteMediaFile,
  writeMediaFile,
} from '@/lib/media-storage';

/**
 * Staged review media.
 *
 * The composer uploads each file as soon as it is chosen, then submits the
 * resulting ids with the review. Staged rows belong to one profile, expire
 * after 24 hours, and are promoted to `opinion_media` on submission.
 */

const STAGING_TTL_HOURS = 24;

export interface StagedUploadInput {
  profileId: string;
  kind: 'photo' | 'video';
  mimeType: string;
  extension: string;
  buffer: Buffer;
  originalName: string;
}

export interface StagedUpload {
  id: string;
  type: 'photo' | 'video';
  url: string;
  caption: string | null;
  mimeType: string;
}

export async function createStagedUpload(
  input: StagedUploadInput
): Promise<StagedUpload> {
  const id = randomUUID();
  const storageKey = `${id}.${input.extension}`;
  const cleanName = input.originalName.trim().slice(0, 180) || null;

  await writeMediaFile(storageKey, input.buffer);

  try {
    await query(
      `insert into review_media_uploads (
         id, profile_id, type, storage_key, mime_type, byte_size, original_name
       ) values ($1, $2, $3::media_type, $4, $5, $6, $7)`,
      [
        id,
        input.profileId,
        input.kind === 'photo' ? 'image' : 'video',
        storageKey,
        input.mimeType,
        input.buffer.length,
        cleanName,
      ]
    );
  } catch (error) {
    await deleteMediaFile(storageKey).catch(() => {});
    throw error;
  }

  return {
    id,
    type: input.kind,
    url: `/api/media/${id}`,
    caption: cleanName ? captionFromFilename(cleanName) : null,
    mimeType: input.mimeType,
  };
}

export async function deleteStagedUpload(
  profileId: string,
  id: string
): Promise<boolean> {
  const rows = await query<{ storage_key: string }>(
    `delete from review_media_uploads
      where id = $1 and profile_id = $2
      returning storage_key`,
    [id, profileId]
  );
  const row = rows[0];
  if (!row) return false;
  await deleteMediaFile(row.storage_key).catch(() => {});
  return true;
}

/** Opportunistically clears one profile's expired, never-submitted uploads. */
export async function cleanupExpiredUploads(profileId: string): Promise<void> {
  const rows = await query<{ storage_key: string }>(
    `delete from review_media_uploads
      where profile_id = $1
        and created_at < now() - ($2 || ' hours')::interval
      returning storage_key`,
    [profileId, String(STAGING_TTL_HOURS)]
  );
  await Promise.all(
    rows.map((row) => deleteMediaFile(row.storage_key).catch(() => {}))
  );
}
