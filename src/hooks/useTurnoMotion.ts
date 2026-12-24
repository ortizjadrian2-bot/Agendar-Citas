import { type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP, ScrollTrigger);

export const TURNO_EASE = 'power3.out';
export const TURNO_CINEMATIC_EASE = 'power4.out';

interface StaggerOptions {
  selector?: string;
  y?: number;
  x?: number;
  duration?: number;
  stagger?: number;
  delay?: number;
}

/**
 * Scoped GSAP staggered entrance for cards, KPI tiles, nav items, and list rows.
 * Strictly GPU-only (transform + opacity), respects prefers-reduced-motion via gsap.matchMedia(),
 * and clears inline transform/opacity after completion so sticky/hover states stay pristine.
 */
export function useStaggerEntrance(
  scopeRef: RefObject<HTMLElement | null>,
  dependencies: unknown[] = [],
  options: StaggerOptions = {}
) {
  const {
    selector = '[data-gsap-stagger]',
    y = 14,
    x = 0,
    duration = 0.42,
    stagger = 0.045,
    delay = 0.02,
  } = options;

  useGSAP(
    () => {
      const root = scopeRef.current;
      if (!root) return;
      const targets = root.querySelectorAll(selector);
      if (!targets.length) return;

      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          targets,
          { opacity: 0, y, x },
          {
            opacity: 1,
            y: 0,
            x: 0,
            duration,
            stagger: { amount: Math.min(0.32, targets.length * stagger), from: 'start' },
            delay,
            ease: TURNO_EASE,
            clearProps: 'transform,opacity',
            overwrite: 'auto',
          }
        );
      });

      return () => mm.revert();
    },
    { scope: scopeRef, dependencies, revertOnUpdate: true }
  );
}

/**
 * Smooth GSAP view/tab transition for screen switches and panel section switches.
 * Runs a crisp compositor-only fade + subtle upward glide, plus optional staggered children inside.
 */
export function useViewTransition(
  containerRef: RefObject<HTMLElement | null>,
  viewKey: string | number,
  options: { scrollTop?: boolean; staggerChildren?: boolean; slideX?: number } = {}
) {
  const { scrollTop = false, staggerChildren = true, slideX = 0 } = options;

  useGSAP(
    () => {
      const el = containerRef.current;
      if (!el) return;

      if (scrollTop && typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }

      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          el,
          { opacity: 0, y: slideX ? 0 : 10, x: slideX },
          {
            opacity: 1,
            y: 0,
            x: 0,
            duration: 0.34,
            ease: TURNO_EASE,
            clearProps: 'transform,opacity',
            overwrite: 'auto',
          }
        );

        if (staggerChildren) {
          const children = el.querySelectorAll('[data-gsap-stagger]');
          if (children.length > 0) {
            gsap.fromTo(
              children,
              { opacity: 0, y: 14 },
              {
                opacity: 1,
                y: 0,
                duration: 0.38,
                stagger: { amount: Math.min(0.3, children.length * 0.045), from: 'start' },
                delay: 0.04,
                ease: TURNO_EASE,
                clearProps: 'transform,opacity',
                overwrite: 'auto',
              }
            );
          }
        }
      });

      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [viewKey], revertOnUpdate: true }
  );
}

/**
 * Flagship WOW Choreography for Presentations (Landing), Business Web Links, and Booking Flows:
 * 1. Cinematic Hero Timeline: staggered text/CTA entrance + smooth editorial camera settle on media.
 * 2. ScrollTrigger.batch(): crisp scroll-driven reveals on sections & service/gallery cards.
 * 3. Subtle desktop magnetic micro-follow (gsap.quickTo) on primary [data-wow-magnetic] buttons.
 */
export function useShowcaseChoreography(
  scopeRef: RefObject<HTMLElement | null>,
  dependencies: unknown[] = []
) {
  useGSAP(
    () => {
      const root = scopeRef.current;
      if (!root) return;

      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const heroEls = root.querySelectorAll('[data-wow-hero]');
        const mediaEls = root.querySelectorAll('[data-wow-media]');

        if (heroEls.length > 0 || mediaEls.length > 0) {
          const tl = gsap.timeline({ defaults: { ease: TURNO_CINEMATIC_EASE } });
          if (heroEls.length > 0) {
            tl.fromTo(
              heroEls,
              { opacity: 0, y: 20 },
              {
                opacity: 1,
                y: 0,
                duration: 0.65,
                stagger: 0.075,
                clearProps: 'transform,opacity',
              },
              0.02
            );
          }
          if (mediaEls.length > 0) {
            tl.fromTo(
              mediaEls,
              { opacity: 0, scale: 1.055, y: 14 },
              {
                opacity: 1,
                scale: 1,
                y: 0,
                duration: 0.9,
                ease: TURNO_EASE,
                clearProps: 'transform,opacity',
              },
              0.08
            );
          }
        }

        // Scroll-choreographed reveals for sections, cards, and editorial grids
        const revealEls = root.querySelectorAll<HTMLElement>('[data-wow-reveal]');
        if (revealEls.length > 0) {
          gsap.set(revealEls, { opacity: 0, y: 22 });
          ScrollTrigger.batch(revealEls, {
            once: true,
            start: 'top 90%',
            onEnter: (batch) => {
              gsap.to(batch, {
                opacity: 1,
                y: 0,
                duration: 0.56,
                stagger: 0.065,
                ease: TURNO_EASE,
                clearProps: 'transform,opacity',
                overwrite: 'auto',
              });
            },
          });
        }

        // Subtle magnetic pull on flagship CTAs (desktop fine pointer only)
        const cleanups: Array<() => void> = [];
        if (typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches) {
          const magnetics = root.querySelectorAll<HTMLElement>('[data-wow-magnetic]');
          magnetics.forEach((btn) => {
            const xTo = gsap.quickTo(btn, 'x', { duration: 0.35, ease: 'power3.out' });
            const yTo = gsap.quickTo(btn, 'y', { duration: 0.35, ease: 'power3.out' });

            const onMove = (e: MouseEvent) => {
              const rect = btn.getBoundingClientRect();
              const relX = (e.clientX - rect.left) / rect.width - 0.5;
              const relY = (e.clientY - rect.top) / rect.height - 0.5;
              xTo(relX * 8);
              yTo(relY * 6);
            };
            const onLeave = () => {
              xTo(0);
              yTo(0);
            };

            btn.addEventListener('mousemove', onMove);
            btn.addEventListener('mouseleave', onLeave);
            cleanups.push(() => {
              btn.removeEventListener('mousemove', onMove);
              btn.removeEventListener('mouseleave', onLeave);
              gsap.set(btn, { clearProps: 'x,y' });
            });
          });
        }

        return () => {
          cleanups.forEach((fn) => fn());
        };
      });

      return () => mm.revert();
    },
    { scope: scopeRef, dependencies, revertOnUpdate: true }
  );
}

/**
 * Live Brand-Morph feedback for the 4-Step Business Creation Wizard preview card
 * when the owner switches niches or templates.
 */
export function usePreviewMorph(
  previewRef: RefObject<HTMLElement | null>,
  triggerKey: string
) {
  useGSAP(
    () => {
      const el = previewRef.current;
      if (!el) return;

      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          el,
          { opacity: 0.65, scale: 0.975, y: 6 },
          {
            opacity: 1,
            scale: 1,
            y: 0,
            duration: 0.38,
            ease: TURNO_EASE,
            clearProps: 'transform,opacity',
            overwrite: 'auto',
          }
        );
      });

      return () => mm.revert();
    },
    { scope: previewRef, dependencies: [triggerKey], revertOnUpdate: true }
  );
}
