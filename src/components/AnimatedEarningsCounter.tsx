import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AppLanguage } from '../types';
import { formatPreciseCurrency, ProfessionalEarningsSummary } from '../utils/scheduling';

interface AnimatedMoneyFigureProps {
  value: number;
  language: AppLanguage;
  className?: string;
}

/**
 * Smoothly interpolates numeric money changes using requestAnimationFrame
 * with cubic-out easing and prefers-reduced-motion compliance.
 */
export function AnimatedMoneyFigure({ value, language, className }: AnimatedMoneyFigureProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    const startVal = currentRef.current;
    const targetVal = value;
    if (Math.abs(targetVal - startVal) < 0.005) {
      currentRef.current = targetVal;
      setDisplayValue(targetVal);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      currentRef.current = targetVal;
      setDisplayValue(targetVal);
      return;
    }

    const durationMs = 520;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Cubic ease-out for crisp settling
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = startVal + (targetVal - startVal) * eased;
      currentRef.current = next;
      setDisplayValue(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentRef.current = targetVal;
        setDisplayValue(targetVal);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return (
    <span className={`tabular-nums ${className ?? ''}`}>
      {formatPreciseCurrency(displayValue, language)}
    </span>
  );
}

interface AnimatedEarningsCounterProps {
  earnings: ProfessionalEarningsSummary;
  language: AppLanguage;
  labels: {
    earningsTodayLabel: string;
    earningsAllLabel: string;
    scopeToday: string;
    scopeAll: string;
    breakdownLine: (pct: number, gross: string, count: number) => string;
    pendingTodayLine: (amount: string, count: number) => string;
  };
}

export function AnimatedEarningsCounter({
  earnings,
  language,
  labels,
}: AnimatedEarningsCounterProps) {
  const [scope, setScope] = useState<'today' | 'all'>('today');
  const activeAmount = scope === 'today' ? earnings.todayCommission : earnings.allCommission;
  const activeGross = scope === 'today' ? earnings.todayGross : earnings.allGross;
  const activeCount =
    scope === 'today' ? earnings.todayCompletedCount : earnings.allCompletedCount;

  const prevAmountRef = useRef(activeAmount);
  const prevScopeRef = useRef(scope);
  const [pulseKey, setPulseKey] = useState(0);
  const [deltaPop, setDeltaPop] = useState<{ id: number; amount: number } | null>(null);

  useEffect(() => {
    const scopeChanged = prevScopeRef.current !== scope;
    const prev = prevAmountRef.current;
    prevScopeRef.current = scope;
    prevAmountRef.current = activeAmount;

    if (scopeChanged) return;

    const diff = Math.round((activeAmount - prev) * 100) / 100;
    if (diff > 0) {
      const nextId = Date.now();
      setPulseKey((k) => k + 1);
      setDeltaPop({ id: nextId, amount: diff });
      const timer = window.setTimeout(() => {
        setDeltaPop((curr) => (curr?.id === nextId ? null : curr));
      }, 1700);
      return () => window.clearTimeout(timer);
    }
  }, [activeAmount, scope]);

  return (
    <div className="relative overflow-hidden glass-surface rounded-3xl p-4 sm:p-5 border border-[var(--niche-accent-border-subtle)] bg-[var(--niche-accent-soft)]">
      {/* Subtle compositor-only kinetic light sheen when earnings increase */}
      <AnimatePresence>
        {pulseKey > 0 && (
          <motion.div
            key={`sheen-${pulseKey}`}
            initial={{ x: '-120%', opacity: 0 }}
            animate={{ x: '130%', opacity: [0, 0.55, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-[var(--niche-accent)]/25 to-transparent"
          />
        )}
      </AnimatePresence>

      {/* Top row: Label + Scope Toggle */}
      <div className="relative flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-zinc-300">
          {scope === 'today' ? labels.earningsTodayLabel : labels.earningsAllLabel}
        </span>

        <div className="flex items-center gap-0.5 rounded-lg bg-black/35 p-0.5 border border-white/[0.08]">
          <button
            type="button"
            onClick={() => setScope('today')}
            className={`min-h-[28px] px-2.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
              scope === 'today'
                ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {labels.scopeToday}
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`min-h-[28px] px-2.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
              scope === 'all'
                ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {labels.scopeAll}
          </button>
        </div>
      </div>

      {/* Big Hero Currency Display with Spring Impulse & Floating +Delta */}
      <div className="relative mt-2.5 flex items-baseline justify-end sm:justify-between gap-3">
        <motion.div
          key={`amt-${pulseKey}`}
          initial={pulseKey > 0 ? { scale: 1.09, y: -2 } : false}
          animate={{ scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 24 }}
          className="niche-display text-4xl sm:text-5xl font-bold tracking-tight text-white tabular-nums leading-none"
        >
          <AnimatedMoneyFigure value={activeAmount} language={language} />
        </motion.div>

        <AnimatePresence>
          {deltaPop && (
            <motion.span
              key={deltaPop.id}
              initial={{ opacity: 0, y: 8, scale: 0.9 }}
              animate={{ opacity: 1, y: -4, scale: 1 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="font-mono text-sm sm:text-base font-semibold text-emerald-300 tabular-nums whitespace-nowrap"
            >
              +{formatPreciseCurrency(deltaPop.amount, language)}
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {/* Quiet Unboxed Commission Breakdown Metadata */}
      <div className="relative mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-zinc-400 tabular-nums">
        <span>
          {labels.breakdownLine(
            earnings.commissionPercent,
            formatPreciseCurrency(activeGross, language),
            activeCount
          )}
        </span>
        {scope === 'today' && earnings.todayPendingCount > 0 && (
          <span className="text-[var(--niche-accent)] font-medium">
            {labels.pendingTodayLine(
              formatPreciseCurrency(earnings.todayPendingCommission, language),
              earnings.todayPendingCount
            )}
          </span>
        )}
      </div>
    </div>
  );
}
