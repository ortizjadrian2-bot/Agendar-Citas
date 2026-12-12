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

const SPARKLE_POSITIONS = [
  { top: '14%', right: '10%', size: 12, delay: '0s', duration: '4.4s' },
  { top: '32%', right: '22%', size: 8, delay: '1.4s', duration: '5.2s' },
  { top: '20%', right: '34%', size: 10, delay: '2.6s', duration: '4.8s' },
  { top: '46%', right: '14%', size: 9, delay: '0.7s', duration: '5.5s' },
];

const PEARL_POSITIONS = [
  { top: '16%', left: '6%', size: 10, delay: '0s' },
  { top: '62%', left: '42%', size: 7, delay: '1.8s' },
  { top: '28%', right: '8%', size: 12, delay: '0.9s' },
];

/**
 * Ambient GPU-composited hero atmosphere tailored uniquely to each of the 8 business niches.
 * Purely decorative (pointer-events-none, aria-hidden) and respects prefers-reduced-motion.
 */
export function NicheHeroAtmosphere({ niche }: { niche: BusinessNiche }) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* 1. BARBERIA: Brushed-brass warm spotlight & diagonal metallic razor sheen */}
      {niche === 'barberia' && (
        <>
          <div
            className={`absolute -top-16 -right-12 h-64 w-64 rounded-full bg-[var(--niche-accent)] opacity-[0.15] blur-3xl ${
              prefersReducedMotion ? '' : 'niche-aurora-drift'
            }`}
          />
          {!prefersReducedMotion && (
            <div className="niche-barber-sheen absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[var(--niche-accent)]/18 to-transparent" />
          )}
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--niche-accent)]/45 to-transparent" />
        </>
      )}

      {/* 2. SALON DE UNAS: Luminous lacquer gloss sweep & floating rose-pearl glints */}
      {niche === 'salon_unas' && (
        <>
          <div
            className={`absolute -top-20 right-[6%] h-72 w-72 rounded-full bg-[#F3A8C7] opacity-[0.28] blur-3xl ${
              prefersReducedMotion ? '' : 'niche-aurora-drift'
            }`}
          />
          {!prefersReducedMotion && (
            <>
              <div className="niche-gloss-sweep absolute inset-y-0 w-1/4 bg-gradient-to-r from-transparent via-white/55 to-transparent" />
              {PEARL_POSITIONS.map((p, idx) => (
                <span
                  key={idx}
                  style={{
                    top: p.top,
                    left: p.left,
                    right: p.right,
                    width: p.size,
                    height: p.size,
                    animationDelay: p.delay,
                  }}
                  className="niche-pearl-float absolute rounded-full bg-gradient-to-br from-white via-[#F9C6DC] to-[var(--niche-accent)]/40 shadow-sm"
                />
              ))}
            </>
          )}
        </>
      )}

      {/* 3. ESTETICA & PESTANAS: Warm champagne silk veil & fine editorial corner lines */}
      {niche === 'estetica_pestanas' && (
        <>
          <div
            className={`absolute -top-16 left-[12%] h-64 w-80 rounded-full bg-[#DEC09E] opacity-[0.30] blur-3xl ${
              prefersReducedMotion ? '' : 'niche-silk-veil'
            }`}
          />
          <span className="absolute top-3 left-3 h-5 w-5 border-t border-l border-[var(--niche-accent)]/40" />
          <span className="absolute top-3 right-3 h-5 w-5 border-t border-r border-[var(--niche-accent)]/40" />
          <span className="absolute bottom-3 left-3 h-5 w-5 border-b border-l border-[var(--niche-accent)]/40" />
          <span className="absolute bottom-3 right-3 h-5 w-5 border-b border-r border-[var(--niche-accent)]/40" />
        </>
      )}

      {/* 4. SALON DE BELLEZA: Editorial rose-plum silk aurora & delicate star glints */}
      {niche === 'salon_belleza' && (
        <>
          <div
            className={`absolute -top-20 right-[8%] h-72 w-80 rounded-full bg-[#E5B0C5] opacity-[0.26] blur-3xl ${
              prefersReducedMotion ? '' : 'niche-aurora-drift'
            }`}
          />
          {!prefersReducedMotion &&
            SPARKLE_POSITIONS.map((sp, i) => (
              <svg
                key={i}
                viewBox="0 0 24 24"
                fill="currentColor"
                style={{
                  top: sp.top,
                  right: sp.right,
                  width: sp.size,
                  height: sp.size,
                  animationDelay: sp.delay,
                  animationDuration: sp.duration,
                }}
                className="niche-sparkle-glint absolute text-[var(--niche-accent)]/75"
              >
                <path d="M12 1.5L14.3 9.7L22.5 12L14.3 14.3L12 22.5L9.7 14.3L1.5 12L9.7 9.7L12 1.5Z" />
              </svg>
            ))}
        </>
      )}

      {/* 5. SPA & BIENESTAR: Serene botanical breath & concentric water-ripple rings */}
      {niche === 'spa_estetica' && (
        <>
          <div
            className={`absolute -top-14 -right-10 h-72 w-72 rounded-full bg-[#9CD0B6] opacity-[0.28] blur-3xl ${
              prefersReducedMotion ? '' : 'niche-spa-breathe'
            }`}
          />
          {!prefersReducedMotion && (
            <div className="absolute top-10 right-10 sm:top-14 sm:right-16 h-28 w-28 flex items-center justify-center">
              <span className="niche-spa-ripple absolute inset-0 rounded-full border border-[var(--niche-accent)]/35" />
              <span
                className="niche-spa-ripple absolute inset-0 rounded-full border border-[var(--niche-accent)]/25"
                style={{ animationDelay: '2.4s' }}
              />
              <span
                className="niche-spa-ripple absolute inset-0 rounded-full border border-[var(--niche-accent)]/20"
                style={{ animationDelay: '4.8s' }}
              />
            </div>
          )}
        </>
      )}

      {/* 6. CLINICA & SALUD: Clean biometric micro-grid & precision optical scan sweep */}
      {niche === 'clinica_salud' && (
        <>
          <div
            className="absolute inset-0 opacity-[0.18]"
            style={{
              backgroundImage:
                'radial-gradient(circle, var(--niche-accent) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
              maskImage:
                'radial-gradient(ellipse 72% 82% at 88% 20%, black 0%, transparent 78%)',
              WebkitMaskImage:
                'radial-gradient(ellipse 72% 82% at 88% 20%, black 0%, transparent 78%)',
            }}
          />
          {!prefersReducedMotion && (
            <div className="niche-clinic-scan absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-[var(--niche-accent)]/12 to-transparent border-r border-[var(--niche-accent)]/25" />
          )}
        </>
      )}

      {/* 7. FITNESS & ENTRENAMIENTO: High-velocity kinetic volt streaks */}
      {niche === 'fitness_entrenamiento' && (
        <>
          <div
            className={`absolute -top-12 right-8 h-56 w-72 rounded-full bg-[var(--niche-accent)] opacity-[0.15] blur-3xl ${
              prefersReducedMotion ? '' : 'niche-aurora-drift'
            }`}
          />
          {!prefersReducedMotion && (
            <>
              <div className="niche-fitness-streak absolute inset-y-0 w-28 bg-gradient-to-r from-transparent via-[var(--niche-accent)]/22 to-transparent" />
              <div
                className="niche-fitness-streak absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-white/14 to-transparent"
                style={{ animationDelay: '1.1s' }}
              />
            </>
          )}
        </>
      )}

      {/* 8. TATUAJES & ARTE: Moody gallery spotlight drift & etched crosshatch */}
      {niche === 'tatuajes_arte' && (
        <>
          <div
            className={`absolute -top-24 left-[15%] h-72 w-96 rounded-full bg-[var(--niche-accent)] opacity-[0.18] blur-3xl ${
              prefersReducedMotion ? '' : 'niche-studio-spotlight'
            }`}
          />
          <div
            className="absolute inset-0 opacity-[0.16]"
            style={{
              backgroundImage:
                'repeating-linear-gradient(-45deg, transparent, transparent 14px, rgba(232,93,74,0.18) 14px, rgba(232,93,74,0.18) 15px)',
              maskImage:
                'radial-gradient(ellipse 65% 70% at 88% 18%, black 0%, transparent 75%)',
              WebkitMaskImage:
                'radial-gradient(ellipse 65% 70% at 88% 18%, black 0%, transparent 75%)',
            }}
          />
        </>
      )}

      {/* Bottom luminous niche horizon hairline */}
      <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[var(--niche-accent)]/30 to-transparent" />
      {!prefersReducedMotion && (
        <div className="niche-horizon-glint absolute bottom-0 left-0 h-[1.5px] w-36 bg-gradient-to-r from-transparent via-[var(--niche-accent)] to-transparent" />
      )}
    </div>
  );
}

/**
 * Signature tactile selection micro-animation tailored per niche when selecting a service card.
 */
export function NicheCardSheen({
  active,
  niche = 'barberia',
}: {
  active: boolean;
  niche?: BusinessNiche;
}) {
  const prefersReducedMotion = useReducedMotion();
  if (!active || prefersReducedMotion) return null;

  // Spa: soft expanding concentric water ripple
  if (niche === 'spa_estetica') {
    return (
      <motion.span
        aria-hidden="true"
        initial={{ scale: 0.25, opacity: 0.45 }}
        animate={{ scale: 2.2, opacity: 0 }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none absolute right-5 top-1/2 -mt-6 h-12 w-12 rounded-full border-2 border-[var(--niche-accent)]/50"
      />
    );
  }

  // Nail Studio: glossy pearl-lacquer sweep + delicate micro glint
  if (niche === 'salon_unas') {
    return (
      <>
        <motion.span
          aria-hidden="true"
          initial={{ x: '-130%', opacity: 0.8 }}
          animate={{ x: '250%', opacity: 0 }}
          transition={{ duration: 0.68, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-18 bg-gradient-to-r from-transparent via-[#F6A5C7]/30 to-transparent"
        />
        <motion.span
          aria-hidden="true"
          initial={{ scale: 0.4, opacity: 0.95, rotate: 0 }}
          animate={{ scale: 1.5, opacity: 0, rotate: 45 }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
          className="pointer-events-none absolute right-4 top-3 h-2.5 w-2.5 bg-[var(--niche-accent)]"
          style={{ clipPath: 'polygon(50% 0%, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0% 50%, 38% 38%)' }}
        />
      </>
    );
  }

  // Estetica & Pestanas: crisp editorial top gold hairline draw
  if (niche === 'estetica_pestanas') {
    return (
      <motion.span
        aria-hidden="true"
        initial={{ scaleX: 0, opacity: 0.9 }}
        animate={{ scaleX: 1, opacity: 0 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] origin-left bg-gradient-to-r from-transparent via-[var(--niche-accent)] to-transparent"
      />
    );
  }

  // Fitness: snappy high-velocity volt slash
  if (niche === 'fitness_entrenamiento') {
    return (
      <motion.span
        aria-hidden="true"
        initial={{ x: '-120%', opacity: 0.95 }}
        animate={{ x: '280%', opacity: 0 }}
        transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -skew-x-28 bg-gradient-to-r from-transparent via-[var(--niche-accent)]/35 to-transparent"
      />
    );
  }

  // Default / Barberia / Salon Belleza / Clinic / Tattoo: refined directional specular sweep
  return (
    <motion.span
      aria-hidden="true"
      initial={{ x: '-130%', opacity: 0.75 }}
      animate={{ x: '240%', opacity: 0 }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-[var(--niche-accent)]/20 to-transparent"
    />
  );
}

/**
 * Celebratory GPU burst around the confirmation check icon once a booking locks in.
 */
export function NicheConfirmationBurst({ niche }: { niche: BusinessNiche }) {
  const prefersReducedMotion = useReducedMotion();
  if (prefersReducedMotion) return null;

  const isSerene =
    niche === 'spa_estetica' ||
    niche === 'salon_unas' ||
    niche === 'estetica_pestanas' ||
    niche === 'salon_belleza';
  const isSharp =
    niche === 'barberia' || niche === 'fitness_entrenamiento' || niche === 'tatuajes_arte';
  const duration = isSerene ? 1.15 : 0.72;
  const rays = isSharp ? [0, 45, 90, 135, 180, 225, 270, 315] : [0, 60, 120, 180, 240, 300];
  const ringRadius = isSharp ? 'rounded-sm' : 'rounded-full';

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      <motion.span
        initial={{ scale: 0.85, opacity: 0.75 }}
        animate={{ scale: 1.9, opacity: 0 }}
        transition={{ duration, ease: [0.16, 1, 0.3, 1] }}
        className={`absolute inset-0 ${ringRadius} border border-[var(--niche-accent)]`}
      />
      <motion.span
        initial={{ scale: 0.9, opacity: 0.5 }}
        animate={{ scale: 2.35, opacity: 0 }}
        transition={{ duration: duration + 0.18, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
        className={`absolute inset-0 ${ringRadius} border border-[var(--niche-accent)]/60`}
      />
      {rays.map((deg) => (
        <motion.span
          key={deg}
          style={{ rotate: `${deg}deg` }}
          initial={{ scale: 0.4, opacity: 0.9 }}
          animate={{ scale: 1.55, opacity: 0 }}
          transition={{ duration: duration * 0.85, ease: [0.22, 1, 0.36, 1] }}
          className="absolute h-10 w-10 flex items-start justify-center"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--niche-accent)] -translate-y-3" />
        </motion.span>
      ))}
    </span>
  );
}
