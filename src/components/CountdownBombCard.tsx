import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { getNicheConfig } from '../config/niches';
import { AppointmentStatus, BusinessNiche } from '../types';
import { useApp } from '../context/AppContext';

interface CountdownBombCardProps {
  dateISO: string;
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
}

interface TimeRemaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
  phase: 'upcoming' | 'live' | 'ended';
}

type CountdownVisualTheme = 'bomb' | 'hourglass' | 'lotus' | 'chrono';

function getCountdownVisualTheme(niche: BusinessNiche): CountdownVisualTheme {
  if (niche === 'barberia' || niche === 'tatuajes_arte') return 'bomb';
  if (niche === 'spa_estetica') return 'lotus';
  if (niche === 'clinica_salud' || niche === 'fitness_entrenamiento') return 'chrono';
  // salon_belleza, salon_unas, estetica_pestanas
  return 'hourglass';
}

function parseLocalDateTime(dateISO: string, timeHHMM: string): number {
  const [y, m, d] = dateISO.split('-').map(Number);
  const [hh, mm] = timeHHMM.split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0).getTime();
}

function computeRemaining(startMs: number, endMs: number, nowMs: number): TimeRemaining {
  if (nowMs >= endMs) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0, phase: 'ended' };
  }
  if (nowMs >= startMs) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0, phase: 'live' };
  }
  const diff = Math.max(0, startMs - nowMs);
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds, totalMs: diff, phase: 'upcoming' };
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

interface TimepieceSvgProps {
  isDefused: boolean;
  isCompleted: boolean;
  isLiveNow: boolean;
  isActiveTicking: boolean;
  isUrgent: boolean;
  fuseProgress: number;
  prefersReducedMotion: boolean;
  niche: BusinessNiche;
}

/** Luxury Rose-Gold Crystal Hourglass for Beauty, Nails & Lashes niches */
function CrystalHourglassSvg({
  isDefused,
  isCompleted,
  isLiveNow,
  isActiveTicking,
  isUrgent,
  fuseProgress,
  prefersReducedMotion,
  niche,
}: TimepieceSvgProps) {
  const isNails = niche === 'salon_unas';
  const primaryMetal = isDefused
    ? '#A1A1AA'
    : isCompleted
      ? '#10B981'
      : isNails
        ? '#D9468F'
        : '#D4849A';
  const secondaryMetal = isDefused ? '#71717A' : isCompleted ? '#6EE7B7' : '#F3C68F';
  const sandColorTop = isDefused
    ? '#CBD5E1'
    : isCompleted
      ? '#34D399'
      : isUrgent || isLiveNow
        ? '#FB7185'
        : '#F4A2B8';
  const sandColorBottom = isDefused
    ? '#94A3B8'
    : isCompleted
      ? '#059669'
      : isUrgent || isLiveNow
        ? '#E11D48'
        : '#D9779B';

  // Visual sand fill ratio (top empties, bottom fills as appointment approaches)
  const fillFraction = Math.min(0.92, Math.max(0.14, fuseProgress / 100));
  const topSandY = 27 + fillFraction * 22; // 27 (full) -> 49 (nearly empty)
  const bottomSandHeight = 6 + fillFraction * 22; // 6 -> 28
  const bottomSandTopY = 93 - bottomSandHeight;

  return (
    <svg
      viewBox="0 0 120 120"
      className="h-full w-full overflow-visible drop-shadow-[0_10px_20px_rgba(194,53,110,0.22)]"
      role="img"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="hgMetalGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={primaryMetal} />
          <stop offset="48%" stopColor={secondaryMetal} />
          <stop offset="100%" stopColor={primaryMetal} />
        </linearGradient>
        <linearGradient id="hgGlassGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.72)" />
          <stop offset="45%" stopColor="rgba(255,240,246,0.28)" />
          <stop offset="100%" stopColor="rgba(244,114,182,0.18)" />
        </linearGradient>
        <linearGradient id="hgSandGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={sandColorTop} />
          <stop offset="100%" stopColor={sandColorBottom} />
        </linearGradient>
        <clipPath id="hgTopBulbClip">
          <path d="M 38 25 C 38 43, 53 51, 60 58 C 67 51, 82 43, 82 25 Z" />
        </clipPath>
        <clipPath id="hgBottomBulbClip">
          <path d="M 60 62 C 53 69, 38 77, 38 95 L 82 95 C 82 77, 67 69, 60 62 Z" />
        </clipPath>
      </defs>

      {/* Soft blush shadow below */}
      <ellipse cx="60" cy="109" rx="28" ry="5" fill="rgba(194,53,110,0.18)" />

      {/* Delicate floating shimmer aura ring behind glass */}
      <motion.circle
        cx="60"
        cy="60"
        r="40"
        fill="none"
        stroke={primaryMetal}
        strokeWidth="1"
        strokeDasharray="3 6"
        opacity={isDefused ? 0.15 : 0.35}
        animate={prefersReducedMotion || isDefused ? undefined : { rotate: [0, 360] }}
        transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
        style={{ transformOrigin: '60px 60px' }}
      />

      {/* Side slender rose-gold pillars */}
      <line x1="33" y1="22" x2="33" y2="98" stroke="url(#hgMetalGrad)" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="87" y1="22" x2="87" y2="98" stroke="url(#hgMetalGrad)" strokeWidth="2.4" strokeLinecap="round" />

      {/* Glass hourglass body */}
      <path
        d="M 37 24 C 37 44, 54 52, 58.2 60 C 54 68, 37 76, 37 96 L 83 96 C 83 76, 66 68, 61.8 60 C 66 52, 83 44, 83 24 Z"
        fill="url(#hgGlassGrad)"
        stroke="url(#hgMetalGrad)"
        strokeWidth="1.6"
      />

      {/* Top chamber stardust sand */}
      {!isCompleted && !isLiveNow && (
        <g clipPath="url(#hgTopBulbClip)">
          <rect
            x="34"
            y={topSandY}
            width="52"
            height="36"
            fill="url(#hgSandGrad)"
            opacity={isDefused ? 0.45 : 0.92}
          />
          <ellipse cx="60" cy={topSandY} rx="22" ry="3" fill="#FFF1F5" opacity="0.55" />
        </g>
      )}

      {/* Bottom chamber stardust mound */}
      <g clipPath="url(#hgBottomBulbClip)">
        <path
          d={`M 34 97 L 34 ${bottomSandTopY + 6} Q 60 ${bottomSandTopY - 4}, 86 ${bottomSandTopY + 6} L 86 97 Z`}
          fill="url(#hgSandGrad)"
          opacity={isDefused ? 0.45 : 0.95}
        />
        <ellipse cx="60" cy={bottomSandTopY + 3} rx="14" ry="2.2" fill="#FFF7ED" opacity="0.45" />
      </g>

      {/* Continuous falling stardust sand stream */}
      {(isActiveTicking || isLiveNow) && (
        <g>
          <line
            x1="60"
            y1="58"
            x2="60"
            y2={Math.max(66, bottomSandTopY + 2)}
            stroke={secondaryMetal}
            strokeWidth="1.4"
            strokeLinecap="round"
            opacity="0.7"
          />
          {!prefersReducedMotion && (
            <>
              <motion.circle
                cx="60"
                cy="60"
                r="1.7"
                fill="#FFFBEB"
                animate={{ cy: [59, Math.max(68, bottomSandTopY + 1)], opacity: [0, 1, 0.2] }}
                transition={{ duration: isUrgent ? 0.65 : 1.05, repeat: Infinity, ease: 'easeIn' }}
              />
              <motion.circle
                cx="60"
                cy="60"
                r="1.4"
                fill={sandColorTop}
                animate={{ cy: [59, Math.max(68, bottomSandTopY + 1)], opacity: [0, 0.95, 0] }}
                transition={{
                  duration: isUrgent ? 0.65 : 1.05,
                  delay: 0.35,
                  repeat: Infinity,
                  ease: 'easeIn',
                }}
              />
              <motion.circle
                cx="60"
                cy="60"
                r="1.2"
                fill={secondaryMetal}
                animate={{ cy: [59, Math.max(68, bottomSandTopY + 1)], opacity: [0, 0.9, 0] }}
                transition={{
                  duration: isUrgent ? 0.65 : 1.05,
                  delay: 0.7,
                  repeat: Infinity,
                  ease: 'easeIn',
                }}
              />
            </>
          )}
        </g>
      )}

      {/* Glossy crystal glass reflections */}
      <path
        d="M 43 30 C 43 40, 49 46, 54 51"
        fill="none"
        stroke="rgba(255,255,255,0.7)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M 43 90 C 43 81, 48 75, 53 70"
        fill="none"
        stroke="rgba(255,255,255,0.5)"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Ornate Rose-Gold Top & Bottom Caps */}
      <rect x="27" y="16" width="66" height="7" rx="3.5" fill="url(#hgMetalGrad)" />
      <rect x="31" y="23" width="58" height="2.6" rx="1.3" fill={secondaryMetal} opacity="0.85" />
      <circle cx="60" cy="13.5" r="3" fill="url(#hgMetalGrad)" />

      <rect x="27" y="97" width="66" height="7" rx="3.5" fill="url(#hgMetalGrad)" />
      <rect x="31" y="94.5" width="58" height="2.6" rx="1.3" fill={secondaryMetal} opacity="0.85" />

      {/* Twinkling 4-point diamond stars around the hourglass */}
      {!isDefused && (
        <>
          <motion.path
            d="M 98 28 L 100 33 L 105 35 L 100 37 L 98 42 L 96 37 L 91 35 L 96 33 Z"
            fill={secondaryMetal}
            animate={
              prefersReducedMotion
                ? { opacity: 0.75 }
                : { scale: [0.65, 1.2, 0.65], opacity: [0.4, 1, 0.4] }
            }
            transition={{ duration: isUrgent ? 1.1 : 2.1, repeat: Infinity, ease: 'easeInOut' }}
            style={{ transformOrigin: '98px 35px' }}
          />
          <motion.path
            d="M 20 56 L 21.5 60 L 25.5 61.5 L 21.5 63 L 20 67 L 18.5 63 L 14.5 61.5 L 18.5 60 Z"
            fill={primaryMetal}
            animate={
              prefersReducedMotion
                ? { opacity: 0.65 }
                : { scale: [0.7, 1.15, 0.7], opacity: [0.3, 0.95, 0.3] }
            }
            transition={{
              duration: isUrgent ? 1.3 : 2.5,
              delay: 0.6,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            style={{ transformOrigin: '20px 61.5px' }}
          />
          <motion.circle
            cx="96"
            cy="80"
            r="2.2"
            fill={primaryMetal}
            animate={
              prefersReducedMotion
                ? { opacity: 0.6 }
                : { y: [0, -5, 0], opacity: [0.35, 0.95, 0.35] }
            }
            transition={{ duration: 2.3, delay: 0.3, repeat: Infinity, ease: 'easeInOut' }}
          />
        </>
      )}
    </svg>
  );
}

/** Blooming Zen Lotus & Water-Ripple Timepiece for Spa & Estética */
function ZenLotusTimepieceSvg({
  isDefused,
  isCompleted,
  isLiveNow,
  isActiveTicking,
  isUrgent,
  fuseProgress,
  prefersReducedMotion,
}: TimepieceSvgProps) {
  const accent = isDefused
    ? '#A1A1AA'
    : isCompleted
      ? '#10B981'
      : isUrgent || isLiveNow
        ? '#FB7185'
        : '#3E8E7E';
  const gold = isDefused ? '#D4D4D8' : '#E2B979';
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - fuseProgress / 100);

  return (
    <svg
      viewBox="0 0 120 120"
      className="h-full w-full overflow-visible drop-shadow-[0_10px_18px_rgba(62,142,126,0.22)]"
      role="img"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="lotusPetalGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FDF6EC" />
          <stop offset="55%" stopColor={accent} stopOpacity="0.4" />
          <stop offset="100%" stopColor={accent} stopOpacity="0.88" />
        </linearGradient>
      </defs>

      {/* Subtle circular time track */}
      <circle cx="60" cy="60" r={radius} fill="none" stroke={accent} strokeWidth="2.5" opacity="0.16" />
      <circle
        cx="60"
        cy="60"
        r={radius}
        fill="none"
        stroke={gold}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        transform="rotate(-90 60 60)"
      />

      {/* Expanding zen water ripples */}
      {(isActiveTicking || isLiveNow) && !prefersReducedMotion && (
        <>
          <motion.circle
            cx="60"
            cy="64"
            r="14"
            fill="none"
            stroke={gold}
            strokeWidth="1.2"
            animate={{ r: [12, 36], opacity: [0.65, 0] }}
            transition={{ duration: isUrgent ? 1.5 : 2.6, repeat: Infinity, ease: 'easeOut' }}
          />
          <motion.circle
            cx="60"
            cy="64"
            r="14"
            fill="none"
            stroke={accent}
            strokeWidth="1"
            animate={{ r: [10, 34], opacity: [0.55, 0] }}
            transition={{
              duration: isUrgent ? 1.5 : 2.6,
              delay: 1.1,
              repeat: Infinity,
              ease: 'easeOut',
            }}
          />
        </>
      )}

      {/* Breathing lotus petals */}
      <motion.g
        animate={
          prefersReducedMotion || isDefused
            ? undefined
            : { scale: [0.97, 1.04, 0.97] }
        }
        transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
        style={{ transformOrigin: '60px 66px' }}
      >
        <path d="M 60 76 C 46 66, 32 54, 34 40 C 46 44, 54 55, 60 76 Z" fill="url(#lotusPetalGrad)" />
        <path d="M 60 76 C 74 66, 88 54, 86 40 C 74 44, 66 55, 60 76 Z" fill="url(#lotusPetalGrad)" />
        <path d="M 60 78 C 44 74, 27 66, 24 54 C 38 54, 50 62, 60 78 Z" fill={accent} opacity="0.35" />
        <path d="M 60 78 C 76 74, 93 66, 96 54 C 82 54, 70 62, 60 78 Z" fill={accent} opacity="0.35" />
        <path
          d="M 60 78 C 50 62, 48 42, 60 28 C 72 42, 70 62, 60 78 Z"
          fill="url(#lotusPetalGrad)"
          stroke={gold}
          strokeWidth="1.2"
        />
      </motion.g>

      {/* Luminous falling dewdrop / aromatic pearl */}
      {(isActiveTicking || isLiveNow) && !prefersReducedMotion && (
        <motion.path
          d="M 60 16 C 62.5 20, 63 22.5, 60 24.5 C 57 22.5, 57.5 20, 60 16 Z"
          fill={gold}
          animate={{ y: [0, 34], opacity: [0, 1, 0] }}
          transition={{ duration: isUrgent ? 1.5 : 2.6, repeat: Infinity, ease: 'easeIn' }}
        />
      )}

      {/* Calm golden center pearl */}
      <circle cx="60" cy="65" r="4.2" fill={gold} />
    </svg>
  );
}

/** Luminous Precision Chrono-Halo for Clinic & Fitness niches */
function LuminousChronoSvg({
  isDefused,
  isCompleted,
  isLiveNow,
  isActiveTicking,
  isUrgent,
  fuseProgress,
  prefersReducedMotion,
}: TimepieceSvgProps) {
  const accent = isDefused
    ? '#A1A1AA'
    : isCompleted
      ? '#10B981'
      : isUrgent || isLiveNow
        ? '#FB7185'
        : 'var(--niche-accent)';
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - fuseProgress / 100);

  return (
    <svg
      viewBox="0 0 120 120"
      className="h-full w-full overflow-visible drop-shadow-[0_10px_20px_rgba(0,0,0,0.16)]"
      role="img"
      aria-hidden="true"
    >
      {/* Outer pearl dial */}
      <circle
        cx="60"
        cy="60"
        r="46"
        fill="var(--niche-surface)"
        stroke="var(--niche-border-strong)"
        strokeWidth="1.5"
      />
      {/* Track */}
      <circle cx="60" cy="60" r={radius} fill="none" stroke="var(--niche-border)" strokeWidth="4" />
      {/* Active progress sweep */}
      <circle
        cx="60"
        cy="60"
        r={radius}
        fill="none"
        stroke={accent}
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        transform="rotate(-90 60 60)"
      />
      {/* 12 subtle clock ticks */}
      {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
        <line
          key={deg}
          x1="60"
          y1="26"
          x2="60"
          y2={deg % 90 === 0 ? '32' : '29'}
          stroke="var(--niche-text-muted)"
          strokeWidth={deg % 90 === 0 ? '1.8' : '1'}
          strokeLinecap="round"
          opacity={deg % 90 === 0 ? 0.65 : 0.35}
          transform={`rotate(${deg} 60 60)`}
        />
      ))}
      {/* Orbiting luminous second hand */}
      <motion.g
        animate={prefersReducedMotion || isDefused || isCompleted ? undefined : { rotate: [0, 360] }}
        transition={{ duration: isUrgent ? 6 : 12, repeat: Infinity, ease: 'linear' }}
        style={{ transformOrigin: '60px 60px' }}
      >
        <line x1="60" y1="60" x2="60" y2="27" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="60" cy="20" r="3.6" fill={accent} />
      </motion.g>
      {/* Center glowing jewel */}
      <motion.circle
        cx="60"
        cy="60"
        r="6"
        fill={accent}
        animate={
          prefersReducedMotion || isDefused || isCompleted
            ? { opacity: 0.7 }
            : { scale: [0.9, 1.18, 0.9], opacity: [0.65, 1, 0.65] }
        }
        transition={{ duration: isUrgent ? 0.7 : 1.6, repeat: Infinity, ease: 'easeInOut' }}
      />
    </svg>
  );
}

export function CountdownBombCard({
  dateISO,
  startTime,
  endTime,
  status,
}: CountdownBombCardProps) {
  const { t, business } = useApp();
  const isLight = getNicheConfig(business.niche).themeMode === 'light';
  const visualTheme = getCountdownVisualTheme(business.niche);
  const isFeminine = visualTheme === 'hourglass' || visualTheme === 'lotus';
  const prefersReducedMotion = Boolean(useReducedMotion());

  const startMs = useMemo(() => parseLocalDateTime(dateISO, startTime), [dateISO, startTime]);
  const endMs = useMemo(() => parseLocalDateTime(dateISO, endTime), [dateISO, endTime]);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setNowMs(Date.now());
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [startMs, endMs]);

  const remaining = computeRemaining(startMs, endMs, nowMs);

  const isDefused = status === 'cancelada' || status === 'no_show';
  const isCompleted = status === 'completada' || (!isDefused && remaining.phase === 'ended');
  const isLiveNow = !isDefused && !isCompleted && remaining.phase === 'live';
  const isActiveTicking = !isDefused && !isCompleted && remaining.phase === 'upcoming';
  const isUrgent = isActiveTicking && remaining.totalMs <= 2 * 60 * 60 * 1000;
  const isFinalCountdown = isActiveTicking && remaining.totalMs <= 15 * 60 * 1000;

  // Progress bar across a 48h window leading up to the appointment
  const windowMs = 48 * 60 * 60 * 1000;
  const fuseProgress = isDefused
    ? 0
    : isCompleted || isLiveNow
      ? 100
      : Math.min(100, Math.max(8, Math.round((1 - Math.min(remaining.totalMs, windowMs) / windowMs) * 100)));

  const sparkColor = isUrgent || isLiveNow ? '#FB7185' : '#FBBF24';
  const coreGlowColor = isDefused
    ? 'rgba(244, 63, 94, 0.14)'
    : isCompleted
      ? 'rgba(16, 185, 129, 0.16)'
      : isUrgent || isLiveNow
        ? 'rgba(251, 113, 133, 0.24)'
        : isFeminine
          ? 'rgba(244, 114, 182, 0.22)'
          : 'var(--niche-glow)';

  const headingLabel = isDefused
    ? t.magic.countdown.defusedTitle
    : isCompleted
      ? t.magic.countdown.completedTitle
      : isLiveNow
        ? t.magic.countdown.liveNowTitle
        : isUrgent
          ? t.magic.countdown.urgentTitle
          : t.magic.countdown.activeTitle;

  const subtitleLabel = isDefused
    ? t.magic.countdown.defusedDesc
    : isCompleted
      ? t.magic.countdown.completedDesc
      : isLiveNow
        ? t.magic.countdown.liveNowDesc
        : isUrgent
          ? t.magic.countdown.urgentDesc
          : t.magic.countdown.activeDesc;

  const units = [
    { value: pad2(remaining.days), label: t.magic.countdown.days },
    { value: pad2(remaining.hours), label: t.magic.countdown.hours },
    { value: pad2(remaining.minutes), label: t.magic.countdown.minutes },
    { value: pad2(remaining.seconds), label: t.magic.countdown.seconds },
  ];

  const progressBarBackground = isDefused
    ? 'rgba(244, 63, 94, 0.35)'
    : isCompleted
      ? '#10B981'
      : isUrgent || isLiveNow
        ? 'linear-gradient(90deg, #F59E0B, #FB7185)'
        : visualTheme === 'hourglass'
          ? 'linear-gradient(90deg, var(--niche-accent), #F472B6, #F3C68F)'
          : visualTheme === 'lotus'
            ? 'linear-gradient(90deg, #3E8E7E, #E2B979)'
            : 'linear-gradient(90deg, var(--niche-accent), #FBBF24)';

  return (
    <motion.section
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      aria-label={t.magic.countdown.ariaLabel}
      className={`niche-surface niche-card-radius p-5 sm:p-6 relative overflow-hidden transition-colors duration-300 ${
        isDefused
          ? isLight
            ? 'border-rose-200 bg-rose-50/70'
            : 'border-rose-400/25 bg-rose-950/[0.12]'
          : isUrgent || isLiveNow
            ? isLight
              ? 'border-rose-300'
              : 'border-rose-400/35'
            : 'border-[var(--niche-accent-border-subtle)]'
      }`}
    >
      {/* Delicate top silk shimmer hairline on feminine / boutique niches */}
      {isFeminine && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
          style={{ background: progressBarBackground }}
        />
      )}

      {/* Ambient radial light behind timepiece */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-8 -top-8 h-48 w-48 rounded-full blur-3xl opacity-75"
        style={{ background: coreGlowColor }}
      />
      {isFeminine && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -bottom-10 h-44 w-44 rounded-full blur-3xl opacity-45"
          style={{
            background:
              visualTheme === 'lotus'
                ? 'rgba(226, 185, 121, 0.25)'
                : 'rgba(243, 198, 143, 0.32)',
          }}
        />
      )}

      <div className="relative flex flex-col sm:flex-row items-center gap-5">
        {/* Animated Niche-Specific Timepiece */}
        <div className="relative shrink-0 flex items-center justify-center">
          <motion.div
            animate={
              prefersReducedMotion
                ? undefined
                : visualTheme === 'bomb' && (isFinalCountdown || isLiveNow)
                  ? {
                      x: [0, -1.5, 1.5, -1, 1, 0],
                      rotate: [0, -2, 2, -1, 1, 0],
                    }
                  : isActiveTicking || isLiveNow
                    ? isFeminine
                      ? {
                          y: [0, -4, 0],
                          rotate: [0, 1.2, 0, -1.2, 0],
                        }
                      : {
                          y: [0, -2.5, 0],
                          scale: [1, 1.018, 1],
                        }
                    : undefined
            }
            transition={
              visualTheme === 'bomb' && (isFinalCountdown || isLiveNow)
                ? { duration: 0.45, repeat: Infinity, repeatDelay: 0.55 }
                : isFeminine
                  ? { duration: 4.2, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: 2, repeat: Infinity, ease: 'easeInOut' }
            }
            className="relative h-24 w-24 sm:h-28 sm:w-28 flex items-center justify-center"
          >
            {visualTheme === 'hourglass' && (
              <CrystalHourglassSvg
                isDefused={isDefused}
                isCompleted={isCompleted}
                isLiveNow={isLiveNow}
                isActiveTicking={isActiveTicking}
                isUrgent={isUrgent}
                fuseProgress={fuseProgress}
                prefersReducedMotion={prefersReducedMotion}
                niche={business.niche}
              />
            )}

            {visualTheme === 'lotus' && (
              <ZenLotusTimepieceSvg
                isDefused={isDefused}
                isCompleted={isCompleted}
                isLiveNow={isLiveNow}
                isActiveTicking={isActiveTicking}
                isUrgent={isUrgent}
                fuseProgress={fuseProgress}
                prefersReducedMotion={prefersReducedMotion}
                niche={business.niche}
              />
            )}

            {visualTheme === 'chrono' && (
              <LuminousChronoSvg
                isDefused={isDefused}
                isCompleted={isCompleted}
                isLiveNow={isLiveNow}
                isActiveTicking={isActiveTicking}
                isUrgent={isUrgent}
                fuseProgress={fuseProgress}
                prefersReducedMotion={prefersReducedMotion}
                niche={business.niche}
              />
            )}

            {visualTheme === 'bomb' && (
              <svg
                viewBox="0 0 120 120"
                className="h-full w-full overflow-visible drop-shadow-[0_12px_22px_rgba(0,0,0,0.55)]"
                role="img"
                aria-hidden="true"
              >
                <defs>
                  <radialGradient id="bombSphereGrad" cx="35%" cy="30%" r="70%">
                    <stop offset="0%" stopColor="#3B4254" />
                    <stop offset="42%" stopColor="#1B1F2B" />
                    <stop offset="100%" stopColor="#0A0C12" />
                  </radialGradient>
                  <linearGradient id="bombCapGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#4B5563" />
                    <stop offset="50%" stopColor="#9CA3AF" />
                    <stop offset="100%" stopColor="#374151" />
                  </linearGradient>
                  <linearGradient id="fuseCordGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#A16207" />
                    <stop offset="65%" stopColor="#D97706" />
                    <stop offset="100%" stopColor="#FDE68A" />
                  </linearGradient>
                </defs>

                {/* Soft shadow below sphere */}
                <ellipse cx="52" cy="108" rx="30" ry="6" fill="rgba(0,0,0,0.45)" />

                {/* Curved fuse cord */}
                <path
                  d="M 67 34 C 75 18, 86 14, 98 20"
                  fill="none"
                  stroke={isDefused || isCompleted ? '#52525B' : 'url(#fuseCordGrad)'}
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeDasharray={isDefused ? '4 4' : undefined}
                />

                {/* Smoke wisps when defused or completed */}
                {(isDefused || isCompleted) && (
                  <motion.g
                    animate={
                      prefersReducedMotion
                        ? undefined
                        : { y: [0, -6, -10], opacity: [0.55, 0.3, 0] }
                    }
                    transition={{ duration: 2.6, repeat: Infinity, ease: 'easeOut' }}
                  >
                    <circle cx="99" cy="16" r="3" fill="rgba(161,161,170,0.45)" />
                    <circle cx="104" cy="10" r="4.2" fill="rgba(161,161,170,0.28)" />
                  </motion.g>
                )}

                {/* Live sparking fuse tip when active or live */}
                {(isActiveTicking || isLiveNow) && (
                  <g transform="translate(99, 20)">
                    {/* Outer pulsing aura */}
                    <motion.circle
                      cx="0"
                      cy="0"
                      r="13"
                      fill={sparkColor}
                      animate={
                        prefersReducedMotion
                          ? { opacity: 0.35 }
                          : { scale: [0.75, 1.3, 0.85], opacity: [0.22, 0.55, 0.25] }
                      }
                      transition={{ duration: isUrgent ? 0.45 : 0.8, repeat: Infinity }}
                    />
                    {/* Rotating 8-point starburst */}
                    <motion.g
                      animate={
                        prefersReducedMotion
                          ? undefined
                          : { rotate: [0, 45, 90], scale: [0.85, 1.18, 0.9] }
                      }
                      transition={{ duration: isUrgent ? 0.4 : 0.75, repeat: Infinity }}
                    >
                      <path
                        d="M 0 -10 L 2.2 -2.6 L 9.5 -4 L 3.4 0.8 L 8.5 7.5 L 1.4 3.4 L 0 10 L -1.8 3.2 L -8.8 6.5 L -3.3 0.6 L -9.2 -4.5 L -2.2 -2.6 Z"
                        fill={sparkColor}
                      />
                    </motion.g>
                    {/* White-hot core */}
                    <circle cx="0" cy="0" r="3.4" fill="#FFFBEB" />

                    {/* Flying ember sparks */}
                    {!prefersReducedMotion && (
                      <>
                        <motion.circle
                          cx="0"
                          cy="0"
                          r="1.8"
                          fill="#FDE68A"
                          animate={{ x: [0, 9, 14], y: [0, -8, -4], opacity: [1, 0.8, 0] }}
                          transition={{ duration: 0.75, repeat: Infinity, ease: 'easeOut' }}
                        />
                        <motion.circle
                          cx="0"
                          cy="0"
                          r="1.5"
                          fill="#FB7185"
                          animate={{ x: [0, -7, -12], y: [0, -10, -14], opacity: [1, 0.7, 0] }}
                          transition={{
                            duration: 0.9,
                            delay: 0.25,
                            repeat: Infinity,
                            ease: 'easeOut',
                          }}
                        />
                        <motion.circle
                          cx="0"
                          cy="0"
                          r="1.4"
                          fill="#FBBF24"
                          animate={{ x: [0, 6, 11], y: [0, 7, 12], opacity: [1, 0.6, 0] }}
                          transition={{
                            duration: 0.85,
                            delay: 0.45,
                            repeat: Infinity,
                            ease: 'easeOut',
                          }}
                        />
                      </>
                    )}
                  </g>
                )}

                {/* Metallic collar / fuse cap */}
                <g transform="rotate(22 62 39)">
                  <rect
                    x="53"
                    y="28"
                    width="18"
                    height="11"
                    rx="3.5"
                    fill="url(#bombCapGrad)"
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="1"
                  />
                  <line x1="57" y1="30" x2="57" y2="37" stroke="rgba(0,0,0,0.4)" strokeWidth="1.2" />
                  <line x1="67" y1="30" x2="67" y2="37" stroke="rgba(0,0,0,0.4)" strokeWidth="1.2" />
                </g>

                {/* Main Matte Sphere Body */}
                <circle
                  cx="52"
                  cy="69"
                  r="36"
                  fill="url(#bombSphereGrad)"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="1.4"
                />

                {/* Specular reflection highlight */}
                <path
                  d="M 29 53 A 28 28 0 0 1 48 40"
                  fill="none"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <circle cx="25" cy="61" r="2.2" fill="rgba(255,255,255,0.18)" />

                {/* Built-in glowing timer core ring on the bomb */}
                <circle
                  cx="52"
                  cy="71"
                  r="16.5"
                  fill="rgba(9,10,15,0.82)"
                  stroke={
                    isDefused
                      ? 'rgba(244,63,94,0.45)'
                      : isCompleted
                        ? 'rgba(52,211,153,0.5)'
                        : isUrgent || isLiveNow
                          ? 'rgba(251,113,133,0.75)'
                          : 'var(--niche-accent)'
                  }
                  strokeWidth="1.8"
                />

                {/* Pulsing heartbeat dot inside the bomb's dial */}
                <motion.circle
                  cx="52"
                  cy="71"
                  r="6.2"
                  fill={
                    isDefused
                      ? '#F43F5E'
                      : isCompleted
                        ? '#34D399'
                        : isUrgent || isLiveNow
                          ? '#FB7185'
                          : 'var(--niche-accent)'
                  }
                  animate={
                    prefersReducedMotion || isDefused || isCompleted
                      ? { opacity: isDefused ? 0.35 : 0.85 }
                      : { scale: [0.85, 1.22, 0.85], opacity: [0.55, 1, 0.55] }
                  }
                  transition={{
                    duration: isUrgent || isLiveNow ? 0.5 : 1,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                />
                {/* Tiny cross/tick marks on dial */}
                <line x1="52" y1="57.5" x2="52" y2="60.5" stroke="rgba(255,255,255,0.4)" strokeWidth="1.2" />
                <line x1="52" y1="81.5" x2="52" y2="84.5" stroke="rgba(255,255,255,0.4)" strokeWidth="1.2" />
                <line x1="38.5" y1="71" x2="41.5" y2="71" stroke="rgba(255,255,255,0.4)" strokeWidth="1.2" />
                <line x1="62.5" y1="71" x2="65.5" y2="71" stroke="rgba(255,255,255,0.4)" strokeWidth="1.2" />
              </svg>
            )}
          </motion.div>
        </div>

        {/* Countdown Readout */}
        <div className="flex-1 min-w-0 w-full text-center sm:text-left">
          <div className="flex items-center justify-center sm:justify-between gap-2">
            <span
              className={`text-xs font-semibold uppercase tracking-wider ${
                isDefused
                  ? isLight
                    ? 'text-rose-700'
                    : 'text-rose-300'
                  : isCompleted
                    ? isLight
                      ? 'text-emerald-700'
                      : 'text-emerald-300'
                    : isUrgent || isLiveNow
                      ? isLight
                        ? 'text-rose-700'
                        : 'text-rose-300'
                      : 'text-[var(--niche-accent)]'
              }`}
            >
              {headingLabel}
            </span>
          </div>

          <p className="mt-1 text-xs text-[var(--niche-text-muted)] leading-relaxed">
            {subtitleLabel}
          </p>

          {/* 4-Tile Digital Timer */}
          <div className="mt-3.5 grid grid-cols-4 gap-2">
            {units.map((unit, idx) => {
              const isSeconds = idx === 3;
              return (
                <div
                  key={unit.label}
                  className={`${isFeminine ? 'rounded-2xl' : 'niche-inner-radius'} px-2 py-2.5 text-center border transition-colors ${
                    isDefused
                      ? isLight
                        ? 'bg-rose-50/70 border-rose-200'
                        : 'bg-black/30 border-rose-400/15'
                      : isUrgent || isLiveNow
                        ? isLight
                          ? 'bg-rose-50 border-rose-200'
                          : 'bg-rose-950/35 border-rose-400/25'
                        : 'niche-subcard'
                  }`}
                >
                  <div
                    className={`${isFeminine ? 'niche-display' : 'font-mono'} text-xl sm:text-2xl font-bold tabular-nums leading-none ${
                      isDefused
                        ? 'text-[var(--niche-text-muted)]'
                        : isCompleted
                          ? isLight
                            ? 'text-emerald-700'
                            : 'text-emerald-300'
                          : isSeconds && isActiveTicking
                            ? isUrgent
                              ? isLight
                                ? 'text-rose-700'
                                : 'text-rose-300'
                              : 'text-[var(--niche-accent)]'
                            : 'text-[var(--niche-text)]'
                    }`}
                  >
                    {isDefused ? '--' : unit.value}
                  </div>
                  <div className="mt-1 text-[10px] font-medium uppercase tracking-wider text-[var(--niche-text-muted)]">
                    {unit.label}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Progress Bar */}
          <div className="mt-3 h-1.5 w-full rounded-full bg-[var(--niche-surface-subtle)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${fuseProgress}%`,
                background: progressBarBackground,
              }}
            />
          </div>
        </div>
      </div>
    </motion.section>
  );
}
