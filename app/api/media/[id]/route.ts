import { getAuthUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { readMediaFile } from '@/lib/media-storage';

/**
 * Serves uploaded review media.
 *
 * Approved media on an approved review is public and cacheable. Pending or
 * rejected media is only visible to its author and to admins reviewing the
 * queue. Staged uploads are visible only to their author. Everything else is a
 * 404 so private uploads cannot be probed by id.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface MediaRow {
  storage_key: string | null;
  mime_type: string | null;
  owner_profile_id: string;
  is_public: boolean;
  is_staged: boolean;
}

function parseRange(
  header: string,
  size: number
): { start: number; end: number } | 'invalid' | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return 'invalid';

  const [, startRaw, endRaw] = match;
  if (!startRaw && !endRaw) return 'invalid';

  if (!startRaw) {
    const suffix = Number(endRaw);
    if (!Number.isFinite(suffix) || suffix <= 0) return 'invalid';
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }

  const start = Number(startRaw);
  const end = endRaw ? Math.min(Number(endRaw), size - 1) : size - 1;
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start > end ||
    start >= size
  ) {
    return 'invalid';
  }
  return { start, end };
}

async function loadMedia(id: string): Promise<MediaRow | null> {
  const rows = await query<{
    storage_key: string | null;
    mime_type: string | null;
    owner_profile_id: string;
    is_public: boolean;
  }>(
    `select m.storage_key,
            m.mime_type,
            o.profile_id as owner_profile_id,
            (o.status = 'approved'
             and o.deleted_at is null
             and m.status = 'approved'
             and m.deleted_at is null) as is_public
       from opinion_media m
       join strain_opinions o on o.id = m.opinion_id
      where m.id = $1
        and m.deleted_at is null
      limit 1`,
    [id]
  );
  if (rows[0]) return { ...rows[0], is_staged: false };

  const staged = await query<{
    storage_key: string;
    mime_type: string;
    owner_profile_id: string;
  }>(
    `select storage_key, mime_type, profile_id as owner_profile_id
       from review_media_uploads
      where id = $1
      limit 1`,
    [id]
  );
  const upload = staged[0];
  if (!upload) return null;

  return {
    storage_key: upload.storage_key,
    mime_type: upload.mime_type,
    owner_profile_id: upload.owner_profile_id,
    is_public: false,
    is_staged: true,
  };
}

async function serve(request: Request, id: string, includeBody: boolean) {
  if (!UUID.test(id)) return new Response('Not found', { status: 404 });

  const media = await loadMedia(id);
  if (!media || !media.storage_key || !media.mime_type) {
    return new Response('Not found', { status: 404 });
  }

  if (!media.is_public) {
    const viewer = await getAuthUser();
    const allowed =
      viewer !== null &&
      (viewer.profileId === media.owner_profile_id ||
        (viewer.isAdmin && !media.is_staged));
    if (!allowed) return new Response('Not found', { status: 404 });
  }

  const file = await readMediaFile(media.storage_key);
  if (!file) return new Response('Not found', { status: 404 });

  const headers = new Headers({
    'Content-Type': media.mime_type,
    'Accept-Ranges': 'bytes',
    'Cache-Control': media.is_public
      ? 'public, max-age=31536000, immutable'
      : 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'inline',
  });

  if (!includeBody) {
    headers.set('Content-Length', String(file.length));
    return new Response(null, { status: 200, headers });
  }

  const rangeHeader = request.headers.get('range');
  if (rangeHeader) {
    const range = parseRange(rangeHeader, file.length);
    if (range === 'invalid') {
      headers.set('Content-Range', `bytes */${file.length}`);
      return new Response(null, { status: 416, headers });
    }
    if (range) {
      const chunk = file.subarray(range.start, range.end + 1);
      headers.set('Content-Range', `bytes ${range.start}-${range.end}/${file.length}`);
      headers.set('Content-Length', String(chunk.length));
      return new Response(new Uint8Array(chunk), { status: 206, headers });
    }
  }

  headers.set('Content-Length', String(file.length));
  return new Response(new Uint8Array(file), { status: 200, headers });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return serve(request, id, true);
}

export async function HEAD(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return serve(request, id, false);
}
