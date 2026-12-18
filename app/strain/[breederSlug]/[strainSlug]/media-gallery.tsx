'use client';

import { useEffect, useState, type ReactNode } from 'react';

export interface GalleryMediaItem {
  id: string;
  type: 'photo' | 'video';
  url: string;
  posterUrl: string | null;
  caption: string | null;
  stage: string | null;
  durationSeconds: number | null;
  durationLabel: string | null;
  authorHandle: string;
  createdAtLabel: string;
}

function baseIconProps(className = '') {
  return {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    className,
  };
}

function CameraIcon({ className }: { className?: string }) {
  return (
    <svg {...baseIconProps(className)}>
      <path d="M4 8.5h2.2l1.3-2h9l1.3 2H20a1 1 0 0 1 1 1v8.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13.5" r="3.2" />
    </svg>
  );
}

function ImageOffIcon({ className }: { className?: string }) {
  return (
    <svg {...baseIconProps(className)}>
      <path d="M4 5.5h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Z" />
      <path d="m4 16 4.5-4.5 3 3 2.5-2.5L20 18" />
      <path d="m3 3 18 18" />
    </svg>
  );
}

function PlayIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M8.5 5.8v12.4L18.5 12 8.5 5.8Z" />
    </svg>
  );
}

function FilmIcon({ className }: { className?: string }) {
  return (
    <svg {...baseIconProps(className)}>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <path d="M8 5v14M16 5v14M3.5 10h4.5M16 10h4.5M3.5 14h4.5M16 14h4.5" />
    </svg>
  );
}

function CloseIcon({ className }: { className?: string }) {
  return (
    <svg {...baseIconProps(className)}>
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  );
}

function ChevronIcon({ direction, className }: { direction: 'left' | 'right'; className?: string }) {
  return (
    <svg {...baseIconProps(className)}>
      {direction === 'left' ? <path d="m14.5 5-7 7 7 7" /> : <path d="m9.5 5 7 7-7 7" />}
    </svg>
  );
}

function MediaPreview({
  item,
  className,
}: {
  item: GalleryMediaItem;
  className: string;
}) {
  const [failed, setFailed] = useState(false);
  const imageSrc =
    item.type === 'video' ? item.posterUrl : item.url;

  if (failed || (item.type === 'photo' && !imageSrc)) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-ink-800 to-ink-950 p-3 text-mist-500">
        <ImageOffIcon className="h-5 w-5" />
        <span className="max-w-full truncate text-center text-[11px]">
          {item.stage ?? 'Grower media'}
        </span>
      </div>
    );
  }

  if (item.type === 'video' && !imageSrc) {
    return (
      <video
        src={item.url}
        muted
        playsInline
        preload="metadata"
        className={className}
      />
    );
  }

  return (
    <img
      src={imageSrc ?? item.url}
      alt={item.caption ?? `Grower ${item.type} by ${item.authorHandle}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

interface MediaTileProps {
  item: GalleryMediaItem;
  onClick: () => void;
  extraCount?: number;
  className?: string;
}

function MediaTile({ item, onClick, extraCount = 0, className = '' }: MediaTileProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative overflow-hidden rounded-lg border border-white/[0.07] bg-ink-950 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400 ${className}`}
    >
      <MediaPreview
        item={item}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"
      />

      {item.type === 'video' && extraCount === 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/65 text-mist-50 backdrop-blur-sm transition-colors group-hover:border-leaf-300 group-hover:bg-leaf-400 group-hover:text-ink-950">
            <PlayIcon className="h-4 w-4 translate-x-[1px]" />
          </span>
        </div>
      )}

      {extraCount === 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 px-3 py-2.5">
          <div className="min-w-0">
            {item.stage && (
              <span className="block truncate text-[11px] font-medium text-mist-50">
                {item.stage}
              </span>
            )}
            <span className="block truncate text-[11px] text-mist-300">
              @{item.authorHandle}
            </span>
          </div>
          {item.type === 'video' && item.durationLabel && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded bg-black/65 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-mist-50">
              <FilmIcon className="h-3 w-3" />
              {item.durationLabel}
            </span>
          )}
        </div>
      )}

      {extraCount > 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/65 text-mist-50 backdrop-blur-[1px]">
          <span className="font-mono text-lg font-semibold tabular-nums">
            +{extraCount}
          </span>
          <span className="text-xs text-mist-300">more</span>
        </div>
      )}
    </button>
  );
}

export function MediaLightbox({
  items,
  activeIndex,
  onClose,
  onChangeIndex,
}: {
  items: GalleryMediaItem[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex: (index: number) => void;
}) {
  useEffect(() => {
    if (activeIndex === null) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft' && items.length > 1) {
        onChangeIndex((activeIndex - 1 + items.length) % items.length);
      }
      if (event.key === 'ArrowRight' && items.length > 1) {
        onChangeIndex((activeIndex + 1) % items.length);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, items.length, onClose, onChangeIndex]);

  if (activeIndex === null || !items[activeIndex]) return null;
  const item = items[activeIndex];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Community media viewer"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/10 bg-ink-850 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3">
          <div className="min-w-0 truncate text-xs text-mist-400">
            <span className="font-medium text-mist-50">
              @{item.authorHandle}
            </span>
            {item.stage && (
              <>
                <span aria-hidden="true"> · </span>
                <span>{item.stage}</span>
              </>
            )}
            <span aria-hidden="true"> · </span>
            <span>{item.createdAtLabel}</span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {items.length > 1 && (
              <span className="font-mono text-xs tabular-nums text-mist-500">
                {activeIndex + 1} / {items.length}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close media viewer"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-mist-400 transition-colors hover:bg-white/[0.08] hover:text-mist-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="relative flex aspect-[4/3] max-h-[68vh] items-center justify-center overflow-hidden bg-ink-950">
          {item.type === 'video' ? (
            <video
              src={item.url}
              poster={item.posterUrl ?? undefined}
              controls
              autoPlay
              playsInline
              className="h-full w-full object-contain"
            />
          ) : (
            <img
              src={item.url}
              alt={item.caption ?? `Grower photo by ${item.authorHandle}`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
          )}

          {items.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  onChangeIndex((activeIndex - 1 + items.length) % items.length)
                }
                aria-label="Previous media item"
                className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/65 text-mist-50 transition-colors hover:bg-black/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400"
              >
                <ChevronIcon direction="left" className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => onChangeIndex((activeIndex + 1) % items.length)}
                aria-label="Next media item"
                className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/65 text-mist-50 transition-colors hover:bg-black/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400"
              >
                <ChevronIcon direction="right" className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        {item.caption && (
          <div className="border-t border-white/[0.07] px-4 py-3 text-sm leading-relaxed text-mist-300">
            {item.caption}
          </div>
        )}
      </div>
    </div>
  );
}

export function MediaGallery({
  items,
  addMediaLink,
}: {
  items: GalleryMediaItem[];
  addMediaLink?: ReactNode;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const photoCount = items.filter((item) => item.type === 'photo').length;
  const videoCount = items.filter((item) => item.type === 'video').length;

  if (items.length === 0) {
    return (
      <section
        aria-label="Community photos and videos"
        className="flex flex-col gap-3.5 rounded-xl border border-white/[0.08] bg-ink-900 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex min-w-0 items-center gap-3.5">
          <div
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.07] bg-ink-800 text-mist-500"
          >
            <CameraIcon className="h-4 w-4" />
          </div>
          <h2 className="text-sm font-semibold text-mist-50">
            No photos or videos yet
          </h2>
        </div>
        {addMediaLink}
      </section>
    );
  }

  const countParts: string[] = [];
  if (photoCount > 0) {
    countParts.push(`${photoCount} ${photoCount === 1 ? 'photo' : 'photos'}`);
  }
  if (videoCount > 0) {
    countParts.push(`${videoCount} ${videoCount === 1 ? 'video' : 'videos'}`);
  }

  const visible = items.slice(0, 4);
  const overflow = items.length > 4 ? items.length - 4 : 0;

  return (
    <>
      <section
        aria-label="Community photos and videos"
        className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-ink-900 p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-mist-50 sm:text-lg">
              Photos &amp; Videos
            </h2>
            <p className="mt-0.5 text-xs text-mist-500">
              {countParts.join(' · ')}
            </p>
          </div>
          {addMediaLink}
        </div>

        {items.length === 1 ? (
          <MediaTile
            item={items[0]}
            onClick={() => setActiveIndex(0)}
            className="aspect-[4/3] w-full max-w-[440px]"
          />
        ) : items.length === 2 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {items.map((item, index) => (
              <MediaTile
                key={item.id}
                item={item}
                onClick={() => setActiveIndex(index)}
                className="aspect-[4/3] w-full"
              />
            ))}
          </div>
        ) : items.length === 3 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {items.map((item, index) => (
              <MediaTile
                key={item.id}
                item={item}
                onClick={() => setActiveIndex(index)}
                className="aspect-[4/3] w-full"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {visible.map((item, index) => (
              <MediaTile
                key={item.id}
                item={item}
                onClick={() => setActiveIndex(index)}
                extraCount={index === 3 ? overflow : 0}
                className="aspect-[4/3] w-full"
              />
            ))}
          </div>
        )}
      </section>

      <MediaLightbox
        items={items}
        activeIndex={activeIndex}
        onClose={() => setActiveIndex(null)}
        onChangeIndex={setActiveIndex}
      />
    </>
  );
}

export function ReviewMediaStrip({ items }: { items: GalleryMediaItem[] }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (items.length === 0) return null;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {items.map((item, index) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveIndex(index)}
            aria-label={item.caption ?? `Open ${item.type} by ${item.authorHandle}`}
            className="group relative h-[72px] w-24 overflow-hidden rounded-lg border border-white/10 bg-ink-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-400"
          >
            <MediaPreview
              item={item}
              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
            />
            {item.type === 'video' && (
              <span className="absolute bottom-1 right-1 inline-flex items-center gap-0.5 rounded bg-black/75 px-1 py-0.5 font-mono text-[10px] text-mist-50">
                <FilmIcon className="h-2.5 w-2.5" />
                {item.durationLabel ?? 'Clip'}
              </span>
            )}
          </button>
        ))}
      </div>

      <MediaLightbox
        items={items}
        activeIndex={activeIndex}
        onClose={() => setActiveIndex(null)}
        onChangeIndex={setActiveIndex}
      />
    </>
  );
}
