import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';

/**
 * Restrained Brand Accent Text — solid Warm Brass, zero shimmering gradient clichés.
 */
export function AnimatedGradientText({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <span className={`text-[#C9A25B] ${className}`}>{children}</span>;
}

/**
 * Magic UI — Number Ticker (MIT)
 * Smoothly animates KPI / ROI numbers when scrolled into view, respecting prefers-reduced-motion.
 */
export function NumberTicker({
  value,
  prefix = '',
  suffix = '',
  className = '',
  locale = 'pt-BR',
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  locale?: string;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (!inView || prefersReduced) {
      setDisplay(value);
      return;
    }
    const start = Math.round(value * 0.4);
    const durationMs = 650;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(start + (value - start) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, inView, prefersReduced]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {prefix}
      {display.toLocaleString(locale)}
      {suffix}
    </span>
  );
}

/**
 * Intentionally no-op: spinning neon conic border beams are disabled for an architectural, non-AI aesthetic.
 */
export function BorderBeam(_props: {
  className?: string;
  colorFrom?: string;
  colorTo?: string;
}) {
  return null;
}

/**
 * Magic UI — Infinite Marquee (MIT)
 * Smooth infinite horizontal ribbon with edge fade & pause-on-hover.
 */
export function Marquee({
  children,
  className = '',
  durationSec = 28,
}: {
  children: React.ReactNode;
  className?: string;
  durationSec?: number;
}) {
  return (
    <div
      className={`group relative flex overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)] ${className}`}
    >
      <style>{`
        @keyframes turnoMarqueeScroll {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .turno-marquee-track {
          display: flex;
          width: max-content;
          animation: turnoMarqueeScroll var(--turno-marquee-dur, 28s) linear infinite;
        }
        .group:hover .turno-marquee-track {
          animation-play-state: paused;
        }
        @media (prefers-reduced-motion: reduce) {
          .turno-marquee-track { animation: none !important; }
        }
      `}</style>
      <div
        className="turno-marquee-track gap-3 pr-3"
        style={{ ['--turno-marquee-dur' as string]: `${durationSec}s` }}
      >
        <div className="flex shrink-0 items-center gap-3">{children}</div>
        <div className="flex shrink-0 items-center gap-3" aria-hidden="true">
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Motion Primitives — Smooth Spring Reveal Card (MIT)
 * Subtle entrance animation for high-craft UI sections.
 */
export function MotionRevealCard({
  children,
  className = '',
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.35, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
