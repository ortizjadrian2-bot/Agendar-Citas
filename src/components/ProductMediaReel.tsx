import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { ProductItem } from '../types';

export const DEFAULT_REEL_INTERVAL_MS = 2400;

export function getProductGallery(
  product: Pick<ProductItem, 'image' | 'images'>
): string[] {
  if (Array.isArray(product.images) && product.images.length > 0) {
    return product.images.filter((src): src is string => typeof src === 'string' && src.length > 0);
  }
  return typeof product.image === 'string' && product.image.length > 0 ? [product.image] : [];
}

interface ProductMediaReelProps {
  image?: string;
  images?: string[];
  alt: string;
  intervalMs?: number;
  fallback?: ReactNode;
  className?: string;
  /** Allow tapping the frame to manually step to the next photo */
  allowTapAdvance?: boolean;
  /** Compact mode hides the corner counter label on very small cards */
  compact?: boolean;
}

/**
 * Displays a product's 4:3 Auto-Estudio image.
 * When 2 or more photos are present, automatically cycles through them like a smooth
 * studio GIF loop with crossfade transitions and slim bottom progress segments.
 */
export function ProductMediaReel({
  image,
  images,
  alt,
  intervalMs = DEFAULT_REEL_INTERVAL_MS,
  fallback,
  className = '',
  allowTapAdvance = true,
  compact = false,
}: ProductMediaReelProps) {
  const prefersReducedMotion = useReducedMotion();

  const frames = useMemo(() => {
    if (Array.isArray(images) && images.length > 0) {
      return images.filter((src): src is string => typeof src === 'string' && src.length > 0);
    }
    return typeof image === 'string' && image.length > 0 ? [image] : [];
  }, [image, images]);

  const safeInterval = Math.min(6000, Math.max(1000, Math.round(intervalMs || DEFAULT_REEL_INTERVAL_MS)));
  const isReel = frames.length >= 2;

  const [activeIdx, setActiveIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Keep index valid if frames array shrinks
  const currentIdx = frames.length > 0 ? activeIdx % frames.length : 0;

  useEffect(() => {
    if (!isReel || isPaused || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % frames.length);
    }, safeInterval);
    return () => window.clearInterval(timer);
  }, [isReel, isPaused, prefersReducedMotion, frames.length, safeInterval]);

  if (frames.length === 0) {
    return <>{fallback ?? null}</>;
  }

  if (!isReel) {
    return (
      <img
        src={frames[0]}
        alt={alt}
        referrerPolicy="no-referrer"
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }

  const handleAdvance = () => {
    if (!allowTapAdvance) return;
    setActiveIdx((prev) => (prev + 1) % frames.length);
  };

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onClick={allowTapAdvance ? handleAdvance : undefined}
      role={allowTapAdvance ? 'button' : undefined}
      tabIndex={allowTapAdvance ? 0 : undefined}
      onKeyDown={
        allowTapAdvance
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleAdvance();
              }
            }
          : undefined
      }
      aria-label={
        allowTapAdvance ? `${alt} (${currentIdx + 1}/${frames.length})` : undefined
      }
      className={`relative h-full w-full overflow-hidden select-none ${
        allowTapAdvance ? 'cursor-pointer' : ''
      } ${className}`}
    >
      {/* Crossfading stacked frames (compositor-only opacity + gentle scale) */}
      {frames.map((src, idx) => {
        const isActive = idx === currentIdx;
        return (
          <img
            key={`${idx}-${src.slice(-24)}`}
            src={src}
            alt={idx === 0 ? alt : `${alt} ${idx + 1}`}
            referrerPolicy="no-referrer"
            aria-hidden={!isActive}
            className={`absolute inset-0 h-full w-full object-cover transition-all duration-500 ease-out ${
              isActive ? 'opacity-100 scale-100 z-10' : 'opacity-0 scale-[1.03] z-0'
            }`}
          />
        );
      })}

      {/* Measured subtle bottom gradient scrim for legibility of progress segments */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/70 via-black/25 to-transparent z-20"
      />

      {/* Quiet GIF reel frame counter (unboxed typography over scrim) */}
      {!compact && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 left-2.5 z-30 flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wide text-white/90 drop-shadow-sm tabular-nums"
        >
          <span className="text-[var(--niche-accent)]">GIF</span>
          <span className="text-white/50">·</span>
          <span>
            {currentIdx + 1}/{frames.length}
          </span>
        </div>
      )}

      {/* Slim editorial story-style progress segments */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-2.5 bottom-1.5 z-30 flex items-center gap-1"
      >
        {frames.map((_, idx) => {
          const isPast = idx < currentIdx;
          const isCurrent = idx === currentIdx;
          return (
            <div
              key={idx}
              className="h-[2.5px] flex-1 rounded-full bg-white/25 overflow-hidden"
            >
              {isPast ? (
                <div className="h-full w-full bg-white/85" />
              ) : isCurrent ? (
                prefersReducedMotion || isPaused ? (
                  <div className="h-full w-full bg-[var(--niche-accent)]" />
                ) : (
                  <motion.div
                    key={`${currentIdx}-${safeInterval}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: safeInterval / 1000, ease: 'linear' }}
                    className="h-full w-full origin-left bg-[var(--niche-accent)]"
                  />
                )
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
