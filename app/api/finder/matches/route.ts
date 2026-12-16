import { NextResponse } from 'next/server';
import { parseCriteria } from '@/lib/finder/options';
import { runFinder } from '@/lib/finder/query';
import { isUuid } from '@/lib/cookies';

/**
 * Finder matches.
 *
 * The client never receives the catalog; it asks for a page of ranked matches
 * whenever its criteria or reference change. Scoring still runs in memory on
 * the server at this catalog size; pagination is the seam that lets scoring
 * move into SQL later without changing the client contract.
 */

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  // Reuse the URL parser so query-string criteria and the finder agree on
  // exactly which traits and values are valid.
  const params: Record<string, string> = {};
  for (const [key, value] of searchParams.entries()) {
    if (key !== 'ref' && key !== 'limit' && key !== 'offset') {
      params[key] = value;
    }
  }

  const criteria = parseCriteria(params);
  const ref = searchParams.get('ref');
  const referenceStrainId = ref && isUuid(ref) ? ref : null;

  const limit = Number(searchParams.get('limit') ?? '5');
  const offset = Number(searchParams.get('offset') ?? '0');

  const result = await runFinder(criteria, referenceStrainId, {
    limit: Number.isFinite(limit) ? limit : 5,
    offset: Number.isFinite(offset) ? offset : 0,
  });

  return NextResponse.json(result, {
    headers: { 'cache-control': 'no-store' },
  });
}
