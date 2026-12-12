import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { getNicheConfig } from '../config/niches';
import { AppointmentStatus } from '../types';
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

export function CountdownBombCard({
  dateISO,
  startTime,
  endTime,
  status,
}: CountdownBombCardProps) {
  const { t, business } = useApp();
  const isLight = getNicheConfig(business.niche).themeMode === 'light';
  const prefersReducedMotion = useReducedMotion();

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

  return (
    <section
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
      {/* Ambient radial light behind bomb */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-8 -top-8 h-48 w-48 rounded-full blur-3xl opacity-75"
        style={{ background: coreGlowColor }}
      />

      <div className="relative flex flex-col sm:flex-row items-center gap-5">
        {/* Animated Time-Bomb SVG */}
        <div className="relative shrink-0 flex items-center justify-center">
          <motion.div
            animate={
              prefersReducedMotion
                ? undefined
                : isFinalCountdown || isLiveNow
                  ? {
                      x: [0, -1.5, 1.5, -1, 1, 0],
                      rotate: [0, -2, 2, -1, 1, 0],
                    }
                  : isActiveTicking
                    ? {
                        y: [0, -2.5, 0],
                        scale: [1, 1.018, 1],
                      }
                    : undefined
            }
            transition={
              isFinalCountdown || isLiveNow
                ? { duration: 0.45, repeat: Infinity, repeatDelay: 0.55 }
                : { duration: 2, repeat: Infinity, ease: 'easeInOut' }
            }
            className="relative h-24 w-24 sm:h-28 sm:w-28 flex items-center justify-center"
          >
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
                  className={`niche-inner-radius px-2 py-2.5 text-center border transition-colors ${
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
                    className={`font-mono text-xl sm:text-2xl font-bold tabular-nums leading-none ${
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

          {/* Sleek Fuse Burn Progress Bar */}
          <div className="mt-3 h-1.5 w-full rounded-full bg-[var(--niche-surface-subtle)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${fuseProgress}%`,
                background: isDefused
                  ? 'rgba(244, 63, 94, 0.35)'
                  : isCompleted
                    ? '#10B981'
                    : isUrgent || isLiveNow
                      ? 'linear-gradient(90deg, #F59E0B, #FB7185)'
                      : 'linear-gradient(90deg, var(--niche-accent), #FBBF24)',
              }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
