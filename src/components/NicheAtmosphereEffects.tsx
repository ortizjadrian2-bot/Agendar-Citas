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
    spring: { type: 'spring', stiffness: 460, damping: 32, mass: 0.85 },
    ease: [0.22, 1, 0.36, 1],
    cardHoverY: -2,
    tapScale: 0.985,
    slotStagger: 0.016,
    heroRevealDuration: 0.34,
  },
  salon_belleza: {
    spring: { type: 'spring', stiffness: 320, damping: 28, mass: 0.98 },
    ease: [0.16, 1, 0.3, 1],
    cardHoverY: -2.5,
    tapScale: 0.985,
    slotStagger: 0.02,
    heroRevealDuration: 0.38,
  },
  spa_estetica: {
    spring: { type: 'spring', stiffness: 250, damping: 28, mass: 1.05 },
    ease: [0.25, 0.9, 0.35, 1],
    cardHoverY: -1.5,
    tapScale: 0.988,
    slotStagger: 0.022,
    heroRevealDuration: 0.42,
  },
  clinica_salud: {
    spring: { type: 'spring', stiffness: 520, damping: 42, mass: 0.8 },
    ease: [0.2, 0.8, 0.2, 1],
    cardHoverY: -1.5,
    tapScale: 0.99,
    slotStagger: 0.012,
    heroRevealDuration: 0.3,
  },
  fitness_entrenamiento: {
    spring: { type: 'spring', stiffness: 580, damping: 28, mass: 0.72 },
    ease: [0.18, 0.95, 0.25, 1],
    cardHoverY: -3,
    tapScale: 0.975,
    slotStagger: 0.012,
    heroRevealDuration: 0.28,
  },
  tatuajes_arte: {
    spring: { type: 'spring', stiffness: 420, damping: 30, mass: 0.9 },
    ease: [0.19, 1, 0.22, 1],
    cardHoverY: -2.5,
    tapScale: 0.98,
    slotStagger: 0.018,
    heroRevealDuration: 0.36,
  },
};

const SPARKLE_POSITIONS = [
  { top: '16%', right: '14%', size: 12, delay: '0s', duration: '4.6s' },
  { top: '34%', right: '26%', size: 8, delay: '1.5s', duration: '5.4s' },
  { top: '22%', right: '38%', size: 10, delay: '2.8s', duration: '4.9s' },
  { top: '44%', right: '11%', size: 9, delay: '0.8s', duration: '5.8s' },
];

/**
 * Ambient GPU-composited hero atmosphere tailored uniquely to each business niche.
 * Purely decorative (pointer-events-none, aria-hidden) and respects prefers-reduced-motion.
 */
export function NicheHeroAtmosphere({ niche }: { niche: BusinessNiche }) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* BARBERIA: Brushed-brass warm spotlight & diagonal metallic razor sheen */}
      {niche === 'barberia' && (
        <>
          <div
            className={`absolute -top-16 -right-12 h-64 w-64 rounded-full bg-[var(--niche-accent)] opacity-[0.14] blur-3xl ${
              prefersReducedMotion ? '' : 'niche-aurora-drift'
            }`}
          />
          {!prefersReducedMotion && (
            <div className="niche-barber-sheen absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[var(--niche-accent)]/18 to-transparent" />
          )}
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--niche-accent)]/35 to-transparent" />
        </>
      )}

      {/* SALON DE BELLEZA: Rose-pearl silk aurora & delicate editorial star glints */}
      {niche === 'salon_belleza' && (
        <>
          <div
            className={`absolute -top-20 right-[8%] h-72 w-80 rounded-full bg-[var(--niche-accent)] opacity-[0.18] blur-3xl ${
              prefersReducedMotion ? '' : 'niche-aurora-drift'
            }`}
          />
          <div
            className={`absolute -bottom-16 left-[12%] h-52 w-64 rounded-full bg-rose-200/10 blur-3xl ${
              prefersReducedMotion ? '' : 'niche-aurora-drift-reverse'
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
                className="niche-sparkle-glint absolute text-[var(--niche-accent)]"
              >
                <path d="M12 1.5L14.3 9.7L22.5 12L14.3 14.3L12 22.5L9.7 14.3L1.5 12L9.7 9.7L12 1.5Z" />
              </svg>
            ))}
        </>
      )}

      {/* SPA & ESTETICA: Serene botanical breath & concentric water-ripple rings */}
      {niche === 'spa_estetica' && (
        <>
          <div
            className={`absolute -top-14 -right-10 h-72 w-72 rounded-full bg-[var(--niche-accent)] opacity-[0.15] blur-3xl ${
              prefersReducedMotion ? '' : 'niche-spa-breathe'
            }`}
          />
          {!prefersReducedMotion && (
            <div className="absolute top-12 right-12 sm:top-16 sm:right-20 h-28 w-28 flex items-center justify-center">
              <span className="niche-spa-ripple absolute inset-0 rounded-full border border-[var(--niche-accent)]/30" />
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

      {/* CLINICA & SALUD: Clean biometric micro-grid & precision optical scan sweep */}
      {niche === 'clinica_salud' && (
        <>
          <div
            className="absolute inset-0 opacity-[0.16]"
            style={{
              backgroundImage:
                'radial-gradient(circle, var(--niche-accent) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
              maskImage:
                'radial-gradient(ellipse 68% 78% at 86% 20%, black 0%, transparent 78%)',
              WebkitMaskImage:
                'radial-gradient(ellipse 68% 78% at 86% 20%, black 0%, transparent 78%)',
            }}
          />
          {!prefersReducedMotion && (
            <div className="niche-clinic-scan absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-[var(--niche-accent)]/16 to-transparent border-r border-[var(--niche-accent)]/30" />
          )}
        </>
      )}

      {/* FITNESS & ENTRENAMIENTO: High-velocity kinetic volt streaks */}
      {niche === 'fitness_entrenamiento' && (
        <>
          <div
            className={`absolute -top-12 right-8 h-56 w-72 rounded-full bg-[var(--niche-accent)] opacity-[0.14] blur-3xl ${
              prefersReducedMotion ? '' : 'niche-aurora-drift'
            }`}
          />
          {!prefersReducedMotion && (
            <>
              <div className="niche-fitness-streak absolute inset-y-0 w-28 bg-gradient-to-r from-transparent via-[var(--niche-accent)]/20 to-transparent" />
              <div
                className="niche-fitness-streak absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-white/12 to-transparent"
                style={{ animationDelay: '1.1s' }}
              />
            </>
          )}
        </>
      )}

      {/* TATUAJES & ARTE: Moody gallery spotlight drift & subtle ember wash */}
      {niche === 'tatuajes_arte' && (
        <>
          <div
            className={`absolute -top-24 left-[15%] h-72 w-96 rounded-full bg-[var(--niche-accent)] opacity-[0.17] blur-3xl ${
              prefersReducedMotion ? '' : 'niche-studio-spotlight'
            }`}
          />
          <div
            className="absolute inset-0 opacity-[0.14]"
            style={{
              backgroundImage:
                'repeating-linear-gradient(-45deg, transparent, transparent 14px, rgba(232,122,93,0.16) 14px, rgba(232,122,93,0.16) 15px)',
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
 * Single crisp specular sheen flash across a selected service card.
 */
export function NicheCardSheen({ active }: { active: boolean }) {
  const prefersReducedMotion = useReducedMotion();
  if (!active || prefersReducedMotion) return null;

  return (
    <motion.span
      aria-hidden="true"
      initial={{ x: '-130%', opacity: 0.75 }}
      animate={{ x: '240%', opacity: 0 }}
      transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/[0.14] to-transparent"
    />
  );
}

/**
 * Celebratory GPU burst around the confirmation check icon once a booking locks in.
 */
export function NicheConfirmationBurst({ niche }: { niche: BusinessNiche }) {
  const prefersReducedMotion = useReducedMotion();
  if (prefersReducedMotion) return null;

  const isSerene = niche === 'spa_estetica' || niche === 'salon_belleza';
  const duration = isSerene ? 1.15 : 0.78;
  const rays = [0, 60, 120, 180, 240, 300];

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      <motion.span
        initial={{ scale: 0.85, opacity: 0.75 }}
        animate={{ scale: 1.9, opacity: 0 }}
        transition={{ duration, ease: [0.16, 1, 0.3, 1] }}
        className="absolute inset-0 rounded-2xl border border-[var(--niche-accent)]"
      />
      <motion.span
        initial={{ scale: 0.9, opacity: 0.5 }}
        animate={{ scale: 2.3, opacity: 0 }}
        transition={{ duration: duration + 0.18, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
        className="absolute inset-0 rounded-2xl border border-[var(--niche-accent)]/60"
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
