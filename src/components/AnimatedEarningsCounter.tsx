import { useEffect, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AppLanguage, EarningsPeriod } from '../types';
import { formatPreciseCurrency, ProfessionalPeriodEarnings } from '../utils/scheduling';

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

const PERIODS: EarningsPeriod[] = ['today', 'week', 'biweekly', 'month'];

interface AnimatedEarningsCounterProps {
  period: EarningsPeriod;
  onPeriodChange: (period: EarningsPeriod) => void;
  periodEarnings: ProfessionalPeriodEarnings;
  periodRangeLabel: string;
  language: AppLanguage;
  labels: {
    periodTitle: string;
    periodTabsShort: Record<EarningsPeriod, string>;
    breakdownLine: (pct: number, gross: string, count: number) => string;
    pendingTodayLine: (amount: string, count: number) => string;
    paidByBossLine: (amount: string) => string;
  };
}

export function AnimatedEarningsCounter({
  period,
  onPeriodChange,
  periodEarnings,
  periodRangeLabel,
  language,
  labels,
}: AnimatedEarningsCounterProps) {
  const activeAmount = periodEarnings.commission;

  const prevAmountRef = useRef(activeAmount);
  const prevPeriodRef = useRef(period);
  const [pulseKey, setPulseKey] = useState(0);
  const [deltaPop, setDeltaPop] = useState<{ id: number; amount: number } | null>(null);

  useEffect(() => {
    const periodChanged = prevPeriodRef.current !== period;
    const prev = prevAmountRef.current;
    prevPeriodRef.current = period;
    prevAmountRef.current = activeAmount;

    if (periodChanged) return;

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
  }, [activeAmount, period]);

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

      {/* Top row: Period Title + Compact 4-Period Toggle (Hoy · Sem · 15d · Mes) */}
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="text-xs font-medium text-zinc-200">{labels.periodTitle}</span>
          <span className="ml-1.5 font-mono text-[11px] text-zinc-400 tabular-nums">
            · {periodRangeLabel}
          </span>
        </div>

        <div className="flex items-center gap-0.5 rounded-lg bg-black/35 p-0.5 border border-white/[0.08]">
          {PERIODS.map((opt) => {
            const active = period === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => onPeriodChange(opt)}
                className={`min-h-[28px] px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {labels.periodTabsShort[opt]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Big Hero Currency Display with Spring Impulse & Floating +Delta */}
      <div className="relative mt-2.5 flex items-baseline justify-start sm:justify-between gap-3">
        <motion.div
          key={`amt-${pulseKey}`}
          initial={pulseKey > 0 ? { scale: 1.09, y: -2 } : false}
          animate={{ scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 24 }}
          className="niche-display text-4xl sm:text-5xl font-bold tracking-tight text-white tabular-nums leading-none [font-feature-settings:'zero'_0]"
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
            periodEarnings.commissionPercent,
            formatPreciseCurrency(periodEarnings.gross, language),
            periodEarnings.completedCount
          )}
        </span>
        {periodEarnings.alreadyPaid > 0 ? (
          <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {labels.paidByBossLine(formatPreciseCurrency(periodEarnings.alreadyPaid, language))}
            </span>
          </span>
        ) : (
          periodEarnings.upcomingCount > 0 && (
            <span className="text-[var(--niche-accent)] font-medium">
              {labels.pendingTodayLine(
                formatPreciseCurrency(periodEarnings.upcomingCommission, language),
                periodEarnings.upcomingCount
              )}
            </span>
          )
        )}
      </div>
    </div>
  );
}
