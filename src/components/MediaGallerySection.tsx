import React, { useEffect, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Film,
  ImageOff,
  Play,
  Plus,
  X,
} from 'lucide-react';
import { ReviewMediaItem } from '../types/strain';

interface MediaTileProps {
  item: ReviewMediaItem;
  onClick: () => void;
  extraCount?: number;
  className?: string;
}

const MediaTile: React.FC<MediaTileProps> = ({
  item,
  onClick,
  extraCount = 0,
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const previewSrc = item.type === 'video' ? (item.posterUrl ?? item.url) : item.url;
  const isBlobVideo = item.type === 'video' && item.url.startsWith('blob:') && !item.posterUrl;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative overflow-hidden rounded-lg bg-[#111418] border border-white/[0.07] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${className}`}
    >
      {isBlobVideo ? (
        <video
          src={item.url}
          muted
          playsInline
          preload="metadata"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : imgError ? (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-[#181C23] to-[#111418] text-[#7D8793] p-3">
          <ImageOff className="w-5 h-5" />
          <span className="text-[11px] text-center truncate max-w-full">
            {item.stage ?? 'Grower media'}
          </span>
        </div>
      ) : (
        <img
          src={previewSrc}
          alt={item.caption ?? `Grower ${item.type} by ${item.authorHandle}`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      )}

      {/* Measured contrast scrim for overlay legibility */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none"
      />

      {/* Video center play affordance */}
      {item.type === 'video' && extraCount === 0 && (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
        >
          <span className="w-11 h-11 rounded-full bg-black/65 border border-white/25 backdrop-blur-sm flex items-center justify-center text-[#F3F5F8] group-hover:bg-emerald-400 group-hover:text-[#0B1410] group-hover:border-emerald-300 transition-colors">
            <Play className="w-4 h-4 fill-current translate-x-[1px]" />
          </span>
        </div>
      )}

      {/* Bottom caption / stage + video duration */}
      {extraCount === 0 && (
        <div className="absolute inset-x-0 bottom-0 px-3 py-2.5 flex items-end justify-between gap-2 pointer-events-none">
          <div className="min-w-0">
            {item.stage && (
              <span className="text-[11px] font-medium text-[#F3F5F8] block truncate">
                {item.stage}
              </span>
            )}
            <span className="text-[11px] text-[#C6CDD6] block truncate">
              @{item.authorHandle}
            </span>
          </div>
          {item.type === 'video' && item.durationLabel && (
            <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-[#F3F5F8] bg-black/65 px-1.5 py-0.5 rounded shrink-0">
              <Film className="w-3 h-3" />
              {item.durationLabel}
            </span>
          )}
        </div>
      )}

      {/* Overflow counter scrim on final visible tile */}
      {extraCount > 0 && (
        <div className="absolute inset-0 bg-black/65 backdrop-blur-[1px] flex flex-col items-center justify-center text-[#F3F5F8]">
          <span className="font-mono text-lg font-semibold tabular-nums">
            +{extraCount}
          </span>
          <span className="text-xs text-[#D0D6DE]">more</span>
        </div>
      )}
    </button>
  );
};

interface MediaLightboxProps {
  items: ReviewMediaItem[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex: (index: number) => void;
}

export const MediaLightbox: React.FC<MediaLightboxProps> = ({
  items,
  activeIndex,
  onClose,
  onChangeIndex,
}) => {
  useEffect(() => {
    if (activeIndex === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && items.length > 1) {
        onChangeIndex((activeIndex - 1 + items.length) % items.length);
      }
      if (e.key === 'ArrowRight' && items.length > 1) {
        onChangeIndex((activeIndex + 1) % items.length);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, items.length, onClose, onChangeIndex]);

  if (activeIndex === null || !items[activeIndex]) return null;
  const item = items[activeIndex];
  const isPlayableVideo =
    item.type === 'video' &&
    (item.url.startsWith('blob:') ||
      item.url.endsWith('.mp4') ||
      item.url.endsWith('.webm'));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Community media viewer"
      className="fixed inset-0 z-50 bg-black/88 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-xl bg-[#15181D] border border-white/12 overflow-hidden shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="text-xs text-[#A5AEB9] truncate">
            <span className="font-medium text-[#F3F5F8]">
              @{item.authorHandle}
            </span>
            {item.stage && (
              <>
                <span aria-hidden="true"> · </span>
                <span>{item.stage}</span>
              </>
            )}
            <span aria-hidden="true"> · </span>
            <span>{item.createdAt}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {items.length > 1 && (
              <span className="font-mono text-xs tabular-nums text-[#858F9B]">
                {activeIndex + 1} / {items.length}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close media viewer"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[#A5AEB9] hover:text-[#F3F5F8] hover:bg-white/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Media Viewport */}
        <div className="relative bg-[#0B0D10] aspect-[4/3] max-h-[68vh] flex items-center justify-center overflow-hidden">
          {isPlayableVideo ? (
            <video
              src={item.url}
              controls
              autoPlay
              playsInline
              className="w-full h-full object-contain"
            />
          ) : (
            <>
              <img
                src={item.type === 'video' ? (item.posterUrl ?? item.url) : item.url}
                alt={item.caption ?? `Grower ${item.type} by ${item.authorHandle}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
              {item.type === 'video' && (
                <div className="absolute bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:bottom-4 px-3 py-2 rounded-lg bg-black/75 border border-white/15 backdrop-blur-sm flex items-center gap-2 text-xs text-[#E5EAF0]">
                  <Film className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span>
                    Video clip preview
                    {item.durationLabel ? ` · ${item.durationLabel}` : ''}
                  </span>
                </div>
              )}
            </>
          )}

          {items.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  onChangeIndex((activeIndex - 1 + items.length) % items.length)
                }
                aria-label="Previous media item"
                className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/65 border border-white/15 text-[#F3F5F8] hover:bg-black/85 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => onChangeIndex((activeIndex + 1) % items.length)}
                aria-label="Next media item"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/65 border border-white/15 text-[#F3F5F8] hover:bg-black/85 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {/* Caption */}
        {item.caption && (
          <div className="px-4 py-3 border-t border-white/[0.07] text-sm text-[#D0D6DE] leading-relaxed">
            {item.caption}
          </div>
        )}
      </div>
    </div>
  );
};

interface MediaGallerySectionProps {
  strainName: string;
  media: ReviewMediaItem[];
  onAddMedia: () => void;
  onOpenLightbox: (index: number) => void;
  isMobileLayout?: boolean;
}

export const MediaGallerySection: React.FC<MediaGallerySectionProps> = ({
  strainName,
  media,
  onAddMedia,
  onOpenLightbox,
  isMobileLayout = false,
}) => {
  const photoCount = media.filter((m) => m.type === 'photo').length;
  const videoCount = media.filter((m) => m.type === 'video').length;

  // Compact, refined empty state that preserves the data-first flow without a giant empty box
  if (media.length === 0) {
    return (
      <section
        aria-label="Community photos and videos"
        className="rounded-xl bg-[#15181D] border border-white/[0.08] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
      >
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div
            aria-hidden="true"
            className="w-9 h-9 rounded-lg bg-[#1C2026] border border-white/[0.07] flex items-center justify-center text-[#969FA9] shrink-0"
          >
            <Camera className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#F3F5F8]">
              No grower photos or videos yet
            </h2>
            <p className="text-xs text-[#969FA9] mt-0.5 leading-relaxed">
              Grown {strainName}? Share harvest photos or a short canopy clip to
              start the gallery.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onAddMedia}
          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#1C2026] hover:bg-[#252B34] border border-white/12 text-xs font-medium text-[#ECEFF4] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
            isMobileLayout ? 'min-h-[44px] w-full' : 'min-h-[38px]'
          }`}
        >
          <Plus className="w-3.5 h-3.5 text-emerald-300" />
          <span>Add media</span>
        </button>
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

  return (
    <section
      aria-label="Community photos and videos"
      className="rounded-xl bg-[#15181D] border border-white/[0.08] p-5 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base sm:text-lg font-semibold text-[#F3F5F8]">
            Grower Photos &amp; Videos
          </h2>
          <p className="text-xs text-[#969FA9] mt-0.5">
            {countParts.join(' · ')}
            <span aria-hidden="true"> · </span>
            <span>Real community harvests</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onAddMedia}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1C2026] hover:bg-[#252B34] border border-white/10 text-xs font-medium text-[#ECEFF4] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
            isMobileLayout ? 'min-h-[44px]' : 'min-h-[36px]'
          }`}
        >
          <Plus className="w-3.5 h-3.5 text-emerald-300" />
          <span>Add photo or video</span>
        </button>
      </div>

      {/* Mobile horizontal rail */}
      {isMobileLayout ? (
        <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 -mx-1 px-1 studio-scroll">
          {media.map((item, idx) => (
            <MediaTile
              key={item.id}
              item={item}
              onClick={() => onOpenLightbox(idx)}
              className="w-[250px] aspect-[4/3] shrink-0 snap-start"
            />
          ))}
        </div>
      ) : media.length === 1 ? (
        /* Single-item editorial split */
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,440px)_1fr] gap-5 items-stretch">
          <MediaTile
            item={media[0]}
            onClick={() => onOpenLightbox(0)}
            className="w-full aspect-[4/3]"
          />
          <div className="flex flex-col justify-between gap-4 py-1">
            <div>
              <p className="text-xs text-[#858F9B]">
                Shared by{' '}
                <span className="text-[#D8DEE6] font-medium">
                  @{media[0].authorHandle}
                </span>
                <span aria-hidden="true"> · </span>
                <span>{media[0].createdAt}</span>
              </p>
              {media[0].caption && (
                <p className="text-sm text-[#D0D6DE] leading-relaxed mt-2">
                  {media[0].caption}
                </p>
              )}
            </div>
            <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3">
              <span className="text-xs text-[#8B95A1]">
                Have another angle or harvest stage of {strainName}?
              </span>
              <button
                type="button"
                onClick={onAddMedia}
                className="text-xs font-medium text-emerald-300 hover:text-emerald-200 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400 rounded"
              >
                Share yours
              </button>
            </div>
          </div>
        </div>
      ) : media.length === 2 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {media.map((item, idx) => (
            <MediaTile
              key={item.id}
              item={item}
              onClick={() => onOpenLightbox(idx)}
              className="w-full aspect-[4/3]"
            />
          ))}
        </div>
      ) : (
        /* 3+ items: uniform 3-up or 4-up editorial strip */
        <div
          className={`grid gap-3 ${
            media.length === 3
              ? 'grid-cols-1 sm:grid-cols-3'
              : 'grid-cols-2 lg:grid-cols-4'
          }`}
        >
          {media.slice(0, 4).map((item, idx) => {
            const overflow = idx === 3 && media.length > 4 ? media.length - 4 : 0;
            return (
              <MediaTile
                key={item.id}
                item={item}
                onClick={() => onOpenLightbox(idx)}
                extraCount={overflow}
                className="w-full aspect-[4/3]"
              />
            );
          })}
        </div>
      )}
    </section>
  );
};
