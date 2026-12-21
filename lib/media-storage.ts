import 'server-only';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Local media storage.
 *
 * Files live outside `public/` and are only reachable through `/api/media/<id>`,
 * which enforces moderation status and author/admin visibility. The storage root
 * can be moved with MEDIA_STORAGE_DIR; a swap to object storage only needs to
 * replace this module.
 */

const SAFE_KEY = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;

function storageRoot(): string {
  return process.env.MEDIA_STORAGE_DIR ?? path.join(process.cwd(), '.data', 'media');
}

function resolveKey(storageKey: string): string {
  if (!SAFE_KEY.test(storageKey)) {
    throw new Error('invalid_storage_key');
  }
  return path.join(storageRoot(), storageKey);
}

export async function writeMediaFile(
  storageKey: string,
  data: Buffer
): Promise<void> {
  const target = resolveKey(storageKey);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data, { mode: 0o600 });
}

export async function readMediaFile(
  storageKey: string
): Promise<Buffer | null> {
  try {
    return await readFile(resolveKey(storageKey));
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      (error as NodeJS.ErrnoException).code === 'ENOENT'
    ) {
      return null;
    }
    throw error;
  }
}

export async function deleteMediaFile(storageKey: string): Promise<void> {
  try {
    await unlink(resolveKey(storageKey));
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      (error as NodeJS.ErrnoException).code === 'ENOENT'
    ) {
      return;
    }
    throw error;
  }
}
