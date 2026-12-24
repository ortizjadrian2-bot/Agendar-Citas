import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  CheckCircle2,
  FileDown,
  PieChart,
  RotateCcw,
  TrendingUp,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { EarningsPeriod, ProfessionalItem } from '../types';
import { downloadFinanceReportPdf } from '../utils/financePdfExport';
import {
  buildBusinessFinanceAnalytics,
  formatPeriodRangeLabel,
  formatPreciseCurrency,
  getLocalDateISO,
} from '../utils/scheduling';
import { AnimatedMoneyFigure } from './AnimatedEarningsCounter';
import { FinanceChartsPanel } from './FinanceChartsPanel';

interface AdminFinanceTabProps {
  onSaved: (message: string) => void;
}

const PERIOD_OPTIONS: EarningsPeriod[] = ['today', 'week', 'biweekly', 'month'];

const SERVICE_SLICE_COLORS = [
  'var(--niche-accent)',
  '#34D399',
  '#60A5FA',
  '#F472B6',
  '#FBBF24',
  '#A78BFA',
];

interface DonutSlice {
  id: string;
  label: string;
  value: number;
  sublabel: string;
  color: string;
}

export function AdminFinanceTab({ onSaved }: AdminFinanceTabProps) {
  const {
    language,
    t,
    business,
    appointments,
    payouts,
    recordProfessionalPayout,
    undoProfessionalPayouts,
  } = useApp();

  const prefersReducedMotion = useReducedMotion();

  const [period, setPeriod] = useState<EarningsPeriod>('week');
  const [trendMetric, setTrendMetric] = useState<'gross' | 'net'>('gross');
  const [distributionView, setDistributionView] = useState<'split' | 'services'>('split');
  const [selectedBarKey, setSelectedBarKey] = useState<string | null>(null);
  const [activeSliceId, setActiveSliceId] = useState<string | null>(null);

  const todayISO = getLocalDateISO(0, business.timezone);

  const analytics = useMemo(
    () => buildBusinessFinanceAnalytics(business, appointments, payouts, period, language, todayISO),
    [business, appointments, payouts, period, language, todayISO]
  );

  const { balance, averageTicket, profitMarginPercent, timeline, serviceBreakdown } = analytics;

  const periodRangeText = useMemo(
    () => formatPeriodRangeLabel(balance.startDateISO, balance.endDateISO, language),
    [balance.startDateISO, balance.endDateISO, language]
  );

  // Pick the highest-revenue bucket by default when period changes so the readout is immediately useful
  useEffect(() => {
    let bestKey: string | null = null;
    let bestVal = -1;
    for (const pt of timeline) {
      if (pt.gross > bestVal) {
        bestVal = pt.gross;
        bestKey = pt.key;
      }
    }
    setSelectedBarKey(bestVal > 0 ? bestKey : timeline[timeline.length - 1]?.key ?? null);
  }, [period, timeline]);

  // Reset active donut slice when switching view or period
  useEffect(() => {
    setActiveSliceId(null);
  }, [distributionView, period]);

  const maxTimelineValue = useMemo(() => {
    const peak = timeline.reduce(
      (max, pt) => Math.max(max, trendMetric === 'gross' ? pt.gross : pt.net),
      0
    );
    return peak > 0 ? peak : 1;
  }, [timeline, trendMetric]);

  const activeBar = useMemo(
    () => timeline.find((pt) => pt.key === selectedBarKey) ?? timeline[timeline.length - 1] ?? null,
    [timeline, selectedBarKey]
  );

  // Build interactive Donut slices
  const donutSlices = useMemo<DonutSlice[]>(() => {
    if (distributionView === 'split') {
      const items: DonutSlice[] = [];
      if (balance.ownerNetEarnings > 0) {
        items.push({
          id: 'owner-net',
          label: t.admin.finance.sliceOwnerNet,
          value: balance.ownerNetEarnings,
          sublabel: t.admin.finance.marginLabel(profitMarginPercent),
          color: 'var(--niche-accent)',
        });
      }
      if (business.hasProfessionals && balance.totalTeamPaid > 0) {
        items.push({
          id: 'team-paid',
          label: t.admin.finance.slicePaidTeam,
          value: balance.totalTeamPaid,
          sublabel: t.admin.proPanel.periodTabs[period],
          color: '#34D399',
        });
      }
      if (business.hasProfessionals && balance.totalTeamPendingToPay > 0) {
        items.push({
          id: 'team-pending',
          label: t.admin.finance.slicePendingTeam,
          value: balance.totalTeamPendingToPay,
          sublabel: t.admin.proPanel.pendingPayLabel,
          color: '#F59E0B',
        });
      }
      return items;
    }

    return serviceBreakdown.slice(0, 6).map((srv, idx) => ({
      id: srv.serviceId,
      label: srv.name,
      value: srv.revenue,
      sublabel: t.admin.finance.appointmentsCount(srv.count),
      color: SERVICE_SLICE_COLORS[idx % SERVICE_SLICE_COLORS.length],
    }));
  }, [
    distributionView,
    balance.ownerNetEarnings,
    balance.totalTeamPaid,
    balance.totalTeamPendingToPay,
    business.hasProfessionals,
    profitMarginPercent,
    period,
    serviceBreakdown,
    t,
  ]);

  const donutTotal = useMemo(
    () => donutSlices.reduce((sum, s) => sum + s.value, 0),
    [donutSlices]
  );

  const focusedSlice = useMemo(
    () => donutSlices.find((s) => s.id === activeSliceId) ?? null,
    [donutSlices, activeSliceId]
  );

  // Compute SVG donut arc offsets
  const donutRadius = 64;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutArcs = useMemo(() => {
    let runningFraction = 0;
    return donutSlices.map((slice) => {
      const fraction = donutTotal > 0 ? slice.value / donutTotal : 0;
      const dashLength = Math.max(0, fraction * donutCircumference - (donutSlices.length > 1 ? 3 : 0));
      const offset = -runningFraction * donutCircumference;
      runningFraction += fraction;
      return {
        ...slice,
        percent: donutTotal > 0 ? Math.round(fraction * 100) : 0,
        dashLength,
        offset,
      };
    });
  }, [donutSlices, donutTotal, donutCircumference]);

  // Max gross across professionals for horizontal performance bars
  const maxProGross = useMemo(() => {
    if (!business.hasProfessionals) return 1;
    let max = 0;
    for (const pro of business.professionals) {
      const summary = balance.perProfessional[pro.id];
      if (summary && summary.gross > max) max = summary.gross;
    }
    return max > 0 ? max : 1;
  }, [business.hasProfessionals, business.professionals, balance.perProfessional]);

  const handleMarkPaid = (pro: ProfessionalItem) => {
    const summary = balance.perProfessional[pro.id];
    if (!summary || summary.pendingToPay <= 0) return;

    recordProfessionalPayout({
      professionalId: pro.id,
      professionalName: pro.name,
      period,
      startDateISO: balance.startDateISO,
      endDateISO: balance.endDateISO,
      amountPaid: summary.pendingToPay,
      completedCount: summary.completedCount,
    });
    onSaved(
      t.admin.proPanel.payoutRecordedToast(
        pro.name,
        formatPreciseCurrency(summary.pendingToPay, language)
      )
    );
  };

  const handleUndoPaid = (payoutIds: string[]) => {
    if (payoutIds.length === 0) return;
    undoProfessionalPayouts(payoutIds);
    onSaved(t.admin.proPanel.payoutUndoneToast);
  };

  const [exportingPdf, setExportingPdf] = useState(false);

  const handleDownloadPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      await downloadFinanceReportPdf({
        businessName: business.name,
        periodLabel: periodRangeText,
        language,
        totalGross: balance.totalGross,
        totalTeamCommissions: balance.totalTeamCommission,
        ownerNetEarnings: balance.ownerNetEarnings,
        averageTicket,
        completedCount: balance.completedCount,
        profitMarginPercent,
        services: serviceBreakdown,
      });
      onSaved(language === 'pt-BR' ? 'Relatório PDF baixado.' : 'Reporte PDF descargado.');
    } catch {
      onSaved(language === 'pt-BR' ? 'Erro ao gerar PDF.' : 'Error al generar el PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <section className="space-y-4">
      {/* Executive Balance & Period Selector Card */}
      <div className="glass-surface relative overflow-hidden rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--niche-accent)]/45 to-transparent" />

        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
                <h2 className="niche-display text-base sm:text-lg font-semibold text-white">
                  {t.admin.finance.title}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-zinc-400">{t.admin.finance.subtitle}</p>
            </div>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={exportingPdf}
              aria-label={language === 'pt-BR' ? 'Baixar PDF' : 'Descargar PDF'}
              className="min-h-[38px] min-w-[38px] px-2.5 sm:px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-xs font-semibold text-zinc-100 inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">
                {exportingPdf
                  ? '...'
                  : language === 'pt-BR'
                    ? 'Baixar PDF'
                    : 'Descargar PDF'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1 rounded-xl bg-black/40 p-1 border border-white/[0.08]">
            {PERIOD_OPTIONS.map((opt) => {
              const active = period === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setPeriod(opt)}
                  className={`relative min-h-[38px] px-2.5 sm:px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    active ? 'text-[var(--niche-accent-fg)] font-semibold' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="finance-period-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-[var(--niche-accent)]"
                    />
                  )}
                  <span className="relative z-10">{t.admin.proPanel.periodTabs[opt]}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 font-mono tabular-nums">
          <span>
            {periodRangeText}
            {period !== 'today' && ` · ${t.admin.proPanel.workingDaysLabel(balance.workingDaysCount)}`}
          </span>
          <span className="text-zinc-300">
            {t.admin.proPanel.completedAppointmentsShort(balance.completedCount)}
          </span>
        </div>

        {/* Focal Net Profit + Key Financial KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-end pt-1">
          <div className="sm:col-span-5">
            <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
              <span>{t.admin.proPanel.ownerNetLabel}</span>
              {balance.totalGross > 0 && (
                <span className="font-mono text-[11px] text-emerald-300 tabular-nums">
                  · {t.admin.finance.marginLabel(profitMarginPercent)}
                </span>
              )}
            </div>
            <div className="mt-1 niche-display text-4xl sm:text-5xl font-bold tracking-tight text-white tabular-nums leading-none">
              <AnimatedMoneyFigure value={balance.ownerNetEarnings} language={language} />
            </div>
          </div>

          <div className="sm:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 sm:pt-0 border-t sm:border-t-0 border-white/[0.08]">
            <div>
              <div className="text-[11px] text-zinc-400">{t.admin.proPanel.businessGrossLabel}</div>
              <div className="mt-0.5 font-mono text-base sm:text-lg font-semibold text-zinc-100 tabular-nums">
                <AnimatedMoneyFigure value={balance.totalGross} language={language} />
              </div>
            </div>

            {business.hasProfessionals && (
              <div>
                <div className="text-[11px] text-zinc-400">
                  {balance.totalTeamPaid > 0
                    ? t.admin.proPanel.pendingPayLabel
                    : t.admin.proPanel.teamPayrollLabel}
                </div>
                <div className="mt-0.5 font-mono text-base sm:text-lg font-semibold text-[var(--niche-accent)] tabular-nums">
                  <AnimatedMoneyFigure
                    value={
                      balance.totalTeamPaid > 0
                        ? balance.totalTeamPendingToPay
                        : balance.totalTeamCommission
                    }
                    language={language}
                  />
                </div>
                {balance.totalTeamPaid > 0 && (
                  <div className="text-[10px] text-emerald-300/90 tabular-nums mt-0.5">
                    {t.admin.proPanel.alreadyPaidPrefix(
                      formatPreciseCurrency(balance.totalTeamPaid, language)
                    )}
                  </div>
                )}
              </div>
            )}

            <div>
              <div className="text-[11px] text-zinc-400">{t.admin.finance.avgTicketLabel}</div>
              <div className="mt-0.5 font-mono text-base sm:text-lg font-semibold text-zinc-200 tabular-nums">
                <AnimatedMoneyFigure value={averageTicket} language={language} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Recharts Revenue & Top Services Analytics */}
      <FinanceChartsPanel
        language={language}
        timeline={timeline}
        serviceBreakdown={serviceBreakdown}
      />

      {/* Interactive Animated Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* CHART 1: Interactive Animated Revenue Evolution Bar Chart */}
        <div className="lg:col-span-7 glass-surface rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[var(--niche-accent)]" aria-hidden="true" />
                <h3 className="niche-display text-sm sm:text-base font-semibold text-white">
                  {t.admin.finance.trendChartTitle}
                </h3>
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-400">{t.admin.finance.trendChartHint}</p>
            </div>

            <div className="inline-flex rounded-xl bg-black/40 p-1 border border-white/[0.08]">
              {(['gross', 'net'] as const).map((mode) => {
                const active = trendMetric === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setTrendMetric(mode)}
                    className={`min-h-[32px] px-3 rounded-lg text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {mode === 'gross' ? t.admin.finance.metricGross : t.admin.finance.metricNet}
                  </button>
                );
              })}
            </div>
          </div>

          {balance.completedCount === 0 ? (
            <div className="flex-1 min-h-[210px] rounded-2xl border border-dashed border-white/10 bg-black/20 p-6 flex flex-col items-center justify-center text-center">
              <BarChart3 className="h-7 w-7 text-zinc-600 mb-2" aria-hidden="true" />
              <div className="text-sm font-medium text-zinc-200">
                {t.admin.finance.emptyChartTitle}
              </div>
              <p className="mt-1 max-w-xs text-xs text-zinc-400 leading-relaxed">
                {t.admin.finance.emptyChartDesc}
              </p>
            </div>
          ) : (
            <>
              {/* Interactive Inspection Readout for Selected / Hovered Bar */}
              <AnimatePresence mode="wait">
                {activeBar && (
                  <motion.div
                    key={`${activeBar.key}-${trendMetric}`}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                    className="rounded-2xl bg-black/35 border border-white/[0.08] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white capitalize truncate">
                        {activeBar.fullLabel}
                      </div>
                      <div className="text-[11px] text-zinc-400 tabular-nums">
                        {t.admin.finance.appointmentsCount(activeBar.count)}
                      </div>
                    </div>
                    <div className="flex items-center gap-4 text-right font-mono tabular-nums">
                      <div>
                        <div className="text-[10px] text-zinc-400">{t.admin.finance.metricGross}</div>
                        <div className="text-xs sm:text-sm font-semibold text-white">
                          {formatPreciseCurrency(activeBar.gross, language)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-zinc-400">{t.admin.finance.metricNet}</div>
                        <div className="text-xs sm:text-sm font-semibold text-[var(--niche-accent)]">
                          {formatPreciseCurrency(activeBar.net, language)}
                        </div>
                      </div>
                      {business.hasProfessionals && activeBar.commission > 0 && (
                        <div>
                          <div className="text-[10px] text-zinc-400">
                            {t.admin.finance.metricCommission}
                          </div>
                          <div className="text-xs sm:text-sm font-medium text-emerald-300">
                            {formatPreciseCurrency(activeBar.commission, language)}
                          </div>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Interactive Animated Bar Plot */}
              <div className="relative pt-3">
                {/* Subtle horizontal guide lines */}
                <div className="pointer-events-none absolute inset-x-0 top-3 bottom-7 flex flex-col justify-between">
                  <div className="border-t border-white/[0.06]" />
                  <div className="border-t border-dashed border-white/[0.05]" />
                  <div className="border-t border-white/[0.08]" />
                </div>

                <div
                  className="relative z-10 flex items-end gap-1 sm:gap-1.5 h-44 overflow-x-auto no-scrollbar pb-1"
                  role="listbox"
                  aria-label={t.admin.finance.trendChartTitle}
                >
                  {timeline.map((pt, idx) => {
                    const val = trendMetric === 'gross' ? pt.gross : pt.net;
                    const heightPct = val > 0 ? Math.max(8, Math.round((val / maxTimelineValue) * 100)) : 3;
                    const isActive = activeBar?.key === pt.key;
                    const showEveryLabel = timeline.length <= 10 || idx % 3 === 0 || idx === timeline.length - 1 || isActive;

                    return (
                      <button
                        key={pt.key}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onClick={() => setSelectedBarKey(pt.key)}
                        onMouseEnter={() => setSelectedBarKey(pt.key)}
                        className="group flex-1 min-w-[24px] h-full flex flex-col items-center justify-end gap-1.5 focus-visible:outline-none"
                      >
                        <div className="relative w-full max-w-[34px] flex-1 flex items-end justify-center">
                          <motion.div
                            key={`${period}-${trendMetric}-${pt.key}`}
                            initial={prefersReducedMotion ? false : { scaleY: 0 }}
                            animate={{ scaleY: 1 }}
                            transition={{
                              type: 'spring',
                              stiffness: 360,
                              damping: 30,
                              delay: prefersReducedMotion ? 0 : Math.min(idx * 0.018, 0.2),
                            }}
                            style={{
                              height: `${heightPct}%`,
                              transformOrigin: 'bottom',
                            }}
                            className={`w-full rounded-t-lg transition-colors duration-150 ${
                              val === 0
                                ? isActive
                                  ? 'bg-white/20'
                                  : 'bg-white/[0.07]'
                                : isActive
                                  ? 'bg-[var(--niche-accent)] shadow-[0_0_22px_var(--niche-accent-shadow)]'
                                  : 'bg-[var(--niche-accent)]/45 group-hover:bg-[var(--niche-accent)]/75'
                            }`}
                          />
                        </div>
                        <span
                          className={`text-[10px] font-mono tabular-nums leading-none whitespace-nowrap transition-colors ${
                            isActive
                              ? 'text-[var(--niche-accent)] font-semibold'
                              : showEveryLabel
                                ? 'text-zinc-400'
                                : 'text-transparent sm:text-zinc-500'
                          }`}
                        >
                          {pt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* CHART 2: Interactive Animated Donut Breakdown */}
        <div className="lg:col-span-5 glass-surface rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PieChart className="h-4 w-4 text-[var(--niche-accent)]" aria-hidden="true" />
              <h3 className="niche-display text-sm sm:text-base font-semibold text-white">
                {t.admin.finance.distributionTitle}
              </h3>
            </div>

            <div className="inline-flex rounded-xl bg-black/40 p-1 border border-white/[0.08]">
              {(['split', 'services'] as const).map((view) => {
                const active = distributionView === view;
                return (
                  <button
                    key={view}
                    type="button"
                    onClick={() => setDistributionView(view)}
                    className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {view === 'split' ? t.admin.finance.viewSplit : t.admin.finance.viewServices}
                  </button>
                );
              })}
            </div>
          </div>

          {donutTotal <= 0 ? (
            <div className="flex-1 min-h-[210px] rounded-2xl border border-dashed border-white/10 bg-black/20 p-5 flex flex-col items-center justify-center text-center">
              <PieChart className="h-7 w-7 text-zinc-600 mb-2" aria-hidden="true" />
              <p className="text-xs text-zinc-400 max-w-[220px] leading-relaxed">
                {t.admin.finance.noServicesYet}
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4">
              {/* Interactive Animated SVG Donut Ring */}
              <div className="relative h-44 w-44 flex items-center justify-center">
                <svg
                  viewBox="0 0 168 168"
                  className="h-full w-full -rotate-90 overflow-visible"
                  role="img"
                  aria-label={t.admin.finance.distributionTitle}
                >
                  <circle
                    cx="84"
                    cy="84"
                    r={donutRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.07)"
                    strokeWidth="16"
                  />
                  {donutArcs.map((arc, idx) => {
                    const isFocused = activeSliceId === arc.id;
                    const dimmed = activeSliceId !== null && !isFocused;
                    return (
                      <motion.circle
                        key={`${distributionView}-${period}-${arc.id}`}
                        cx="84"
                        cy="84"
                        r={donutRadius}
                        fill="none"
                        stroke={arc.color}
                        strokeLinecap="butt"
                        strokeDasharray={`${arc.dashLength} ${donutCircumference}`}
                        initial={
                          prefersReducedMotion
                            ? { strokeDashoffset: arc.offset, strokeWidth: 16, opacity: 1 }
                            : {
                                strokeDashoffset: arc.offset + arc.dashLength,
                                strokeWidth: 16,
                                opacity: 0.4,
                              }
                        }
                        animate={{
                          strokeDashoffset: arc.offset,
                          strokeWidth: isFocused ? 21 : 16,
                          opacity: dimmed ? 0.35 : 1,
                        }}
                        transition={{
                          duration: prefersReducedMotion ? 0.01 : 0.65,
                          delay: prefersReducedMotion ? 0 : idx * 0.06,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="cursor-pointer"
                        onMouseEnter={() => setActiveSliceId(arc.id)}
                        onMouseLeave={() => setActiveSliceId(null)}
                        onClick={() =>
                          setActiveSliceId((prev) => (prev === arc.id ? null : arc.id))
                        }
                      />
                    );
                  })}
                </svg>

                {/* Center Dynamic Focal Label */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
                  <span className="text-[10px] font-medium text-zinc-400 truncate max-w-[112px]">
                    {focusedSlice ? focusedSlice.label : t.admin.proPanel.businessGrossLabel}
                  </span>
                  <span className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
                    {formatPreciseCurrency(focusedSlice ? focusedSlice.value : donutTotal, language)}
                  </span>
                  <span className="text-[10px] font-mono text-[var(--niche-accent)] tabular-nums">
                    {focusedSlice
                      ? t.admin.finance.shareOfTotal(
                          donutTotal > 0 ? Math.round((focusedSlice.value / donutTotal) * 100) : 0
                        )
                      : t.admin.finance.appointmentsCount(balance.completedCount)}
                  </span>
                </div>
              </div>

              {/* Interactive Legend Rows */}
              <div className="w-full space-y-1.5">
                {donutArcs.map((arc) => {
                  const isFocused = activeSliceId === arc.id;
                  return (
                    <button
                      key={arc.id}
                      type="button"
                      onMouseEnter={() => setActiveSliceId(arc.id)}
                      onMouseLeave={() => setActiveSliceId(null)}
                      onClick={() => setActiveSliceId((prev) => (prev === arc.id ? null : arc.id))}
                      className={`w-full rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
                        isFocused ? 'bg-white/[0.09]' : 'hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: arc.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-white truncate">{arc.label}</div>
                          <div className="text-[10px] text-zinc-400 truncate">{arc.sublabel}</div>
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="text-xs font-semibold text-white">
                          {formatPreciseCurrency(arc.value, language)}
                        </div>
                        <div className="text-[10px] text-zinc-400">{arc.percent}%</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Synced Team Payroll & Animated Horizontal Performance Comparison */}
      {business.hasProfessionals && business.professionals.length > 0 && (
        <div className="glass-surface rounded-3xl overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Users className="h-4 w-4 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
              <div>
                <h3 className="niche-display text-sm sm:text-base font-semibold text-white">
                  {t.admin.finance.teamPerformanceTitle}
                </h3>
                <p className="text-[11px] text-zinc-400">{t.admin.finance.teamPerformanceHint}</p>
              </div>
            </div>
            <span className="font-mono text-xs text-[var(--niche-accent)] tabular-nums font-medium">
              {t.admin.proPanel.teamPayrollLabel}:{' '}
              {formatPreciseCurrency(balance.totalTeamCommission, language)}
            </span>
          </div>

          <div className="divide-y divide-white/[0.07]">
            {business.professionals.map((pro, idx) => {
              const summary = balance.perProfessional[pro.id];
              if (!summary) return null;

              const isFullyPaid = summary.commission > 0 && summary.pendingToPay === 0;
              const isPartiallyPaid = summary.alreadyPaid > 0 && summary.pendingToPay > 0;
              const grossBarPct =
                summary.gross > 0 ? Math.max(6, Math.round((summary.gross / maxProGross) * 100)) : 0;
              const commWithinBarPct =
                summary.gross > 0
                  ? Math.min(100, Math.round((summary.commission / summary.gross) * 100))
                  : 0;

              return (
                <div key={pro.id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-semibold text-white truncate">
                        {pro.name}
                      </div>
                      <div className="mt-0.5 text-xs text-zinc-400 tabular-nums">
                        {t.admin.proPanel.breakdownLine(
                          summary.commissionPercent,
                          formatPreciseCurrency(summary.gross, language),
                          summary.completedCount
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-zinc-400">
                        {t.admin.proPanel.periodEarnedShort} · {t.admin.proPanel.periodTabs[period]}
                      </div>
                      <div className="niche-display text-xl sm:text-2xl font-bold text-[var(--niche-accent)] tabular-nums leading-tight">
                        <AnimatedMoneyFigure value={summary.commission} language={language} />
                      </div>
                    </div>
                  </div>

                  {/* Animated Horizontal Comparison Bar (Gross generated vs Commission slice) */}
                  <div className="h-2.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                    <motion.div
                      key={`${period}-${pro.id}-${summary.gross}`}
                      initial={prefersReducedMotion ? false : { width: 0 }}
                      animate={{ width: `${grossBarPct}%` }}
                      transition={{
                        duration: prefersReducedMotion ? 0.01 : 0.6,
                        delay: prefersReducedMotion ? 0 : idx * 0.05,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="h-full rounded-full bg-white/20 overflow-hidden"
                    >
                      <div
                        style={{ width: `${commWithinBarPct}%` }}
                        className="h-full rounded-full bg-[var(--niche-accent)]"
                      />
                    </motion.div>
                  </div>

                  {/* Payroll Settlement Action Bar */}
                  {summary.commission > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {isFullyPaid ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 tabular-nums">
                            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>
                              {t.admin.proPanel.paidStatusLabel(
                                formatPreciseCurrency(summary.alreadyPaid, language)
                              )}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUndoPaid(summary.matchingPayoutIds)}
                            className="min-h-[36px] px-2.5 rounded-lg text-xs text-zinc-400 hover:text-white hover:bg-white/[0.06] inline-flex items-center gap-1 transition-colors"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t.admin.proPanel.undoPayBtn}</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="text-xs text-zinc-400 tabular-nums">
                            {isPartiallyPaid
                              ? t.admin.proPanel.alreadyPaidPrefix(
                                  formatPreciseCurrency(summary.alreadyPaid, language)
                                )
                              : periodRangeText}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleMarkPaid(pro)}
                            className="min-h-[40px] px-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors active:scale-[0.98]"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {isPartiallyPaid
                                ? t.admin.proPanel.payRemainingBtn(
                                    formatPreciseCurrency(summary.pendingToPay, language)
                                  )
                                : t.admin.proPanel.markPaidBtn(
                                    formatPreciseCurrency(summary.pendingToPay, language)
                                  )}
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
