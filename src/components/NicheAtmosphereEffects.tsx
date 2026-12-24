import {
  Dumbbell,
  Eye,
  Flower2,
  Gem,
  PenTool,
  Scissors,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { BusinessNiche } from '../types';

export interface NicheMotionProfile {
  spring: {
    type: 'spring';
    stiffness: number;
    damping: number;
    mass: number;
  };
  ease: [number, number, number, number];
  cardHoverY: number;
  tapScale: number;
  slotStagger: number;
  heroRevealDuration: number;
}

export const NICHE_MOTION_PROFILES: Record<BusinessNiche, NicheMotionProfile> = {
  barberia: {
    spring: { type: 'spring', stiffness: 470, damping: 32, mass: 0.85 },
    ease: [0.22, 1, 0.36, 1],
    cardHoverY: -2,
    tapScale: 0.985,
    slotStagger: 0.015,
    heroRevealDuration: 0.32,
  },
  salon_unas: {
    spring: { type: 'spring', stiffness: 300, damping: 24, mass: 0.96 },
    ease: [0.16, 1, 0.3, 1],
    cardHoverY: -3,
    tapScale: 0.98,
    slotStagger: 0.022,
    heroRevealDuration: 0.4,
  },
  estetica_pestanas: {
    spring: { type: 'spring', stiffness: 280, damping: 27, mass: 1.0 },
    ease: [0.22, 1, 0.36, 1],
    cardHoverY: -2.5,
    tapScale: 0.986,
    slotStagger: 0.02,
    heroRevealDuration: 0.42,
  },
  salon_belleza: {
    spring: { type: 'spring', stiffness: 320, damping: 28, mass: 0.95 },
    ease: [0.16, 1, 0.3, 1],
    cardHoverY: -2.5,
    tapScale: 0.985,
    slotStagger: 0.019,
    heroRevealDuration: 0.38,
  },
  spa_estetica: {
    spring: { type: 'spring', stiffness: 225, damping: 28, mass: 1.1 },
    ease: [0.25, 0.9, 0.35, 1],
    cardHoverY: -2,
    tapScale: 0.988,
    slotStagger: 0.025,
    heroRevealDuration: 0.46,
  },
  clinica_salud: {
    spring: { type: 'spring', stiffness: 540, damping: 44, mass: 0.78 },
    ease: [0.2, 0.8, 0.2, 1],
    cardHoverY: -1.5,
    tapScale: 0.992,
    slotStagger: 0.01,
    heroRevealDuration: 0.26,
  },
  fitness_entrenamiento: {
    spring: { type: 'spring', stiffness: 610, damping: 26, mass: 0.7 },
    ease: [0.18, 0.95, 0.25, 1],
    cardHoverY: -3.5,
    tapScale: 0.97,
    slotStagger: 0.011,
    heroRevealDuration: 0.24,
  },
  tatuajes_arte: {
    spring: { type: 'spring', stiffness: 440, damping: 30, mass: 0.88 },
    ease: [0.19, 1, 0.22, 1],
    cardHoverY: -2.5,
    tapScale: 0.978,
    slotStagger: 0.016,
    heroRevealDuration: 0.34,
  },
};

export function NicheGlyphIcon({
  niche,
  className = 'h-4 w-4',
}: {
  niche: BusinessNiche;
  className?: string;
}) {
  switch (niche) {
    case 'barberia':
      return <Scissors className={className} aria-hidden="true" />;
    case 'salon_unas':
      return <Gem className={className} aria-hidden="true" />;
    case 'estetica_pestanas':
      return <Eye className={className} aria-hidden="true" />;
    case 'salon_belleza':
      return <Sparkles className={className} aria-hidden="true" />;
    case 'spa_estetica':
      return <Flower2 className={className} aria-hidden="true" />;
    case 'clinica_salud':
      return <Stethoscope className={className} aria-hidden="true" />;
    case 'fitness_entrenamiento':
      return <Dumbbell className={className} aria-hidden="true" />;
    case 'tatuajes_arte':
      return <PenTool className={className} aria-hidden="true" />;
  }
}

/**
 * Restrained architectural framing per niche — zero floating orbs, sparkles, or scanning lasers.
 */
export function NicheHeroAtmosphere({ niche }: { niche: BusinessNiche }) {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {niche === 'estetica_pestanas' && (
        <>
          <span className="absolute top-3 left-3 h-4 w-4 border-t border-l border-[var(--niche-accent)]/35" />
          <span className="absolute top-3 right-3 h-4 w-4 border-t border-r border-[var(--niche-accent)]/35" />
          <span className="absolute bottom-3 left-3 h-4 w-4 border-b border-l border-[var(--niche-accent)]/35" />
          <span className="absolute bottom-3 right-3 h-4 w-4 border-b border-r border-[var(--niche-accent)]/35" />
        </>
      )}
      <div className="absolute inset-x-0 bottom-0 h-px bg-[var(--niche-border)]" />
    </div>
  );
}

/**
 * Clean selection indicator — no glossy diagonal sheen or sparkle gimmicks.
 */
export function NicheCardSheen(_props: {
  active: boolean;
  niche?: BusinessNiche;
}) {
  return null;
}

/**
 * Subtle single confirmation ring around the check icon when a booking confirms.
 */
export function NicheConfirmationBurst({ niche }: { niche: BusinessNiche }) {
  const prefersReducedMotion = useReducedMotion();
  if (prefersReducedMotion) return null;

  const isSharp =
    niche === 'barberia' || niche === 'fitness_entrenamiento' || niche === 'tatuajes_arte';
  const ringRadius = isSharp ? 'rounded-md' : 'rounded-full';

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      <motion.span
        initial={{ scale: 0.9, opacity: 0.55 }}
        animate={{ scale: 1.55, opacity: 0 }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        className={`absolute inset-0 ${ringRadius} border border-[var(--niche-accent)]`}
      />
    </span>
  );
}
