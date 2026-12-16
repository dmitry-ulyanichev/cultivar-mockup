import { NextResponse } from 'next/server';
import { searchStrains } from '@/lib/finder/candidates';

/**
 * Strain suggestions for the reference picker.
 *
 * Queried against Postgres per keystroke rather than filtered from a shipped
 * catalog. The result set is small (at most `limit` summaries), so the client
 * stays light as the catalog grows.
 */

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const term = (searchParams.get('q') ?? '').slice(0, 64);
  const limitRaw = Number(searchParams.get('limit') ?? '8');
  const limit = Number.isFinite(limitRaw) ? Math.min(20, Math.max(1, limitRaw)) : 8;

  const results = await searchStrains(term, limit);

  return NextResponse.json(
    { results },
    { headers: { 'cache-control': 'no-store' } }
  );
}
