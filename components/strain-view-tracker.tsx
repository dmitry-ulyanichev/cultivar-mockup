'use client';

import { useEffect, useRef } from 'react';

/**
 * Records exactly one engagement event per visit, on hide.
 *
 * Why on hide: a single event carries both the fact of the visit and its
 * engagement (dwell, scroll depth, clicks). Sending on mount would lose all of
 * that and cannot represent the visit's length.
 *
 * Strict Mode: React runs effects mount → cleanup → mount in development. If
 * cleanup always flushed, every dev visit would emit a 0 ms event from the
 * first mount instance, before the user had read anything. So teardown only
 * flushes when the visit was real (see MIN_DWELL_FOR_TEARDOWN_MS).
 *
 * Reliability: `pagehide`, `visibilitychange` (hidden), and unmount cover
 * navigation, tab close, mobile backgrounding, client routing, and bfcache.
 * `sendBeacon` survives the page going away. A generated `viewId` makes the
 * handlers idempotent, so a browser firing two of them cannot create two rows.
 *
 * Failures are swallowed: telemetry must never break the page.
 */

interface Props {
  /** Omit for page-level surfaces that are not about one strain. */
  strainId?: string;
  source: string;
}

/** Teardown sooner than this is treated as a re-mount, not a real exit. */
const MIN_DWELL_FOR_TEARDOWN_MS = 1_000;

function beacon(body: Record<string, unknown>) {
  const payload = JSON.stringify(body);

  if (navigator.sendBeacon) {
    const blob = new Blob([payload], { type: 'application/json' });
    if (navigator.sendBeacon('/api/events', blob)) return;
  }

  void fetch('/api/events', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: payload,
    keepalive: true,
  }).catch(() => {});
}

export function StrainViewTracker({ strainId, source }: Props) {
  const startedAt = useRef(0);
  const maxScroll = useRef(0);
  const clicks = useRef(0);
  const flushed = useRef(false);
  const viewId = useRef('');

  useEffect(() => {
    startedAt.current = Date.now();
    maxScroll.current = 0;
    clicks.current = 0;
    flushed.current = false;
    // The view id is generated on first flush rather than here. Calling
    // crypto.randomUUID() during render-adjacent setup trips Next 16's
    // prerender check for unstable values on cached strain pages.
    viewId.current = '';

    const onScroll = () => {
      const doc = document.documentElement;
      const scrollable = doc.scrollHeight - window.innerHeight;
      const percent =
        scrollable > 0 ? Math.round((window.scrollY / scrollable) * 100) : 100;
      if (percent > maxScroll.current) maxScroll.current = percent;
    };

    const onClick = () => {
      clicks.current += 1;
    };

    const flush = () => {
      if (flushed.current) return;
      flushed.current = true;

      // Minted here, inside an event handler, so prerendering never sees it.
      const id = viewId.current || crypto.randomUUID();
      viewId.current = id;

      beacon({
        type: 'strain_viewed',
        strainId: strainId ?? null,
        viewId: id,
        dwellMs: Math.max(0, Date.now() - startedAt.current),
        maxScrollPct: maxScroll.current,
        clickCount: clicks.current,
        source,
      });
    };

    // A real exit: the page is going away or being hidden.
    const flushOnHide = () => flush();

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('click', onClick);
    window.addEventListener('pagehide', flushOnHide);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('click', onClick);
      window.removeEventListener('pagehide', flushOnHide);
      document.removeEventListener('visibilitychange', onVisibility);

      // Client-side navigation unmounts without pagehide, so flush here — but
      // ignore the immediate teardown Strict Mode performs after mount.
      if (Date.now() - startedAt.current >= MIN_DWELL_FOR_TEARDOWN_MS) {
        flush();
      }
    };
  }, [strainId, source]);

  return null;
}
