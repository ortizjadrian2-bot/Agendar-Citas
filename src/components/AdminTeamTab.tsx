import { useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Percent,
  RotateCcw,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { getNicheConfig } from '../config/niches';
import { useApp } from '../context/AppContext';
import { EarningsPeriod, ProfessionalItem } from '../types';
import {
  calculateBusinessPeriodBalance,
  calculateTenureDays,
  formatJoinDate,
  formatPeriodRangeLabel,
  formatPreciseCurrency,
  generateUniqueProfessionalPin,
  getLocalDateISO,
} from '../utils/scheduling';
import { AnimatedMoneyFigure } from './AnimatedEarningsCounter';

interface AdminTeamTabProps {
  onSaved: (message: string) => void;
}

const PERIOD_OPTIONS: EarningsPeriod[] = ['today', 'week', 'biweekly', 'month'];

export function AdminTeamTab({ onSaved }: AdminTeamTabProps) {
  const {
    language,
    t,
    business,
    appointments,
    payouts,
    updateTeam,
    recordProfessionalPayout,
    undoProfessionalPayouts,
    setPanelSession,
  } = useApp();

  const [period, setPeriod] = useState<EarningsPeriod>('week');
  const [newProName, setNewProName] = useState('');
  const [newProCommission, setNewProCommission] = useState('40');
  const [pinErrorMap, setPinErrorMap] = useState<Record<string, string>>({});
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const todayISO = getLocalDateISO(0, business.timezone);

  const balance = useMemo(
    () => calculateBusinessPeriodBalance(business, appointments, payouts, period, todayISO),
    [business, appointments, payouts, period, todayISO]
  );

  const periodRangeText = useMemo(
    () => formatPeriodRangeLabel(balance.startDateISO, balance.endDateISO, language),
    [balance.startDateISO, balance.endDateISO, language]
  );

  const handleToggleProfessionals = () => {
    if (business.hasProfessionals) {
      updateTeam(false, business.professionals);
      onSaved(t.admin.toasts.teamUpdated);
      return;
    }
    if (business.professionals.length > 0) {
      updateTeam(true, business.professionals);
      onSaved(t.admin.toasts.teamUpdated);
    } else {
      const sample = getNicheConfig(business.niche).sampleProfessionals[language][0];
      updateTeam(true, [
        {
          id: `pro-${Date.now()}`,
          name: sample,
          pin: generateUniqueProfessionalPin(business.pin, []),
          commissionPercent: 40,
          addedAt: todayISO,
        },
      ]);
      onSaved(t.admin.toasts.teamUpdated);
    }
  };

  const handleAddPro = () => {
    const clean = newProName.trim();
    if (!clean) return;
    const pctNum = Math.min(100, Math.max(0, Math.round(Number(newProCommission) || 40)));
    const next = [
      ...business.professionals,
      {
        id: `pro-${Date.now()}`,
        name: clean,
        pin: generateUniqueProfessionalPin(business.pin, business.professionals),
        commissionPercent: pctNum,
        addedAt: todayISO,
      },
    ];
    updateTeam(true, next);
    setNewProName('');
    setNewProCommission('40');
    onSaved(t.admin.toasts.teamUpdated);
  };

  const handleRemovePro = (pro: ProfessionalItem) => {
    const next = business.professionals.filter((p) => p.id !== pro.id);
    updateTeam(next.length > 0, next);
    setConfirmRemoveId(null);
    onSaved(t.admin.proPanel.proRemovedToast(pro.name));
  };

  const handleCommissionChange = (id: string, raw: string) => {
    const cleaned = raw.replace(/\D/g, '').slice(0, 3);
    const pct = Math.min(100, Math.max(0, cleaned === '' ? 0 : Number(cleaned)));
    const next = business.professionals.map((p) =>
      p.id === id ? { ...p, commissionPercent: pct } : p
    );
    updateTeam(business.hasProfessionals, next);
  };

  const handlePinChange = (id: string, raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    const collidesWithOwner = digits.length === 4 && digits === business.pin;
    const collidesWithOther =
      digits.length === 4 &&
      business.professionals.some((p) => p.id !== id && p.pin === digits);

    if (collidesWithOwner || collidesWithOther) {
      setPinErrorMap((prev) => ({ ...prev, [id]: t.admin.proPanel.pinCollisionError }));
      return;
    }

    if (digits.length > 0 && digits.length < 4) {
      setPinErrorMap((prev) => ({ ...prev, [id]: t.admin.proPanel.pinFormatError }));
    } else {
      setPinErrorMap((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
    }

    const next = business.professionals.map((p) => (p.id === id ? { ...p, pin: digits } : p));
    updateTeam(business.hasProfessionals, next);
  };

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

  return (
    <section className="space-y-4">
      {/* Executive Period Balance Card: Hoy · Semana · 15 días · Mes */}
      <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-black/35 p-1 border border-white/[0.08]">
            {PERIOD_OPTIONS.map((opt) => {
              const active = period === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setPeriod(opt)}
                  className={`min-h-[38px] px-2.5 sm:px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {t.admin.proPanel.periodTabs[opt]}
                </button>
              );
            })}
          </div>

          <span className="font-mono text-xs text-zinc-400 tabular-nums sm:text-right">
            {periodRangeText}
            {period !== 'today' && ` · ${t.admin.proPanel.workingDaysLabel(balance.workingDaysCount)}`}
            {' · '}
            {t.admin.proPanel.completedAppointmentsShort(balance.completedCount)}
          </span>
        </div>

        {/* Net Profit Focal Anchor (What stays with the Boss) */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
          <div>
            <div className="text-xs font-medium text-zinc-400">{t.admin.proPanel.ownerNetLabel}</div>
            <div className="mt-1 niche-display text-4xl sm:text-5xl font-bold tracking-tight text-white tabular-nums leading-none">
              <AnimatedMoneyFigure value={balance.ownerNetEarnings} language={language} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:gap-6 pt-3 sm:pt-0 border-t sm:border-t-0 border-white/[0.08]">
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
                  <div className="text-[11px] text-emerald-300/90 tabular-nums mt-0.5">
                    {t.admin.proPanel.alreadyPaidPrefix(
                      formatPreciseCurrency(balance.totalTeamPaid, language)
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Team Toggle & Add Professional */}
      <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-4">
        <button
          type="button"
          role="switch"
          aria-checked={business.hasProfessionals}
          onClick={handleToggleProfessionals}
          className="w-full flex items-start justify-between gap-3 text-left"
        >
          <div className="flex items-start gap-3 min-w-0">
            <Users
              className="h-5 w-5 text-[var(--niche-accent)] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h2 className="niche-display text-base sm:text-lg font-semibold text-white">
                {t.admin.settingsTeamTitle}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400 leading-relaxed">
                {t.admin.proPanel.syncedBanner}
              </p>
            </div>
          </div>
          <span
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors mt-0.5 ${
              business.hasProfessionals ? 'bg-[var(--niche-accent)]' : 'bg-white/15'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                business.hasProfessionals
                  ? 'translate-x-6 bg-[var(--niche-accent-fg)]'
                  : 'translate-x-1 bg-zinc-300'
              }`}
            />
          </span>
        </button>

        {business.hasProfessionals && (
          <div className="flex flex-col sm:flex-row items-stretch gap-2 pt-3 border-t border-white/[0.08]">
            <input
              type="text"
              value={newProName}
              onChange={(e) => setNewProName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddPro();
                }
              }}
              placeholder={t.create.professionalNamePlaceholder}
              className="flex-1 min-w-0 min-h-[46px] rounded-xl bg-black/40 border border-white/12 px-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent)]"
            />
            <div className="flex items-stretch gap-2">
              <div className="relative w-24 shrink-0">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  aria-label={t.admin.proPanel.commissionLabel}
                  value={newProCommission}
                  onChange={(e) => setNewProCommission(e.target.value.slice(0, 3))}
                  className="w-full min-h-[46px] rounded-xl bg-black/40 border border-white/12 pl-3 pr-7 font-mono text-sm text-white tabular-nums focus:outline-none focus:border-[var(--niche-accent)]"
                />
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                  %
                </span>
              </div>
              <button
                type="button"
                onClick={handleAddPro}
                className="flex-1 sm:flex-initial min-h-[46px] px-4 rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.98]"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>{t.create.addProfessionalBtn}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Synced Per-Professional Payroll Ledger */}
      {business.hasProfessionals && business.professionals.length > 0 && (
        <div className="glass-surface rounded-3xl divide-y divide-white/[0.08] overflow-hidden">
          {business.professionals.map((pro) => {
            const summary = balance.perProfessional[pro.id];
            const pinErr = pinErrorMap[pro.id];
            if (!summary) return null;

            const isFullyPaid = summary.commission > 0 && summary.pendingToPay === 0;
            const isPartiallyPaid = summary.alreadyPaid > 0 && summary.pendingToPay > 0;
            const tenureDays = calculateTenureDays(pro.addedAt, todayISO);
            const joinedDateText = formatJoinDate(pro.addedAt || todayISO, language);
            const isConfirmingRemove = confirmRemoveId === pro.id;

            return (
              <div key={pro.id} className="p-4 sm:p-5 space-y-3.5">
                {/* Top Row: Name + Automatic Join Date + Period Commission */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-base font-semibold text-white truncate">{pro.name}</div>
                    <div className="mt-0.5 text-xs text-zinc-400 tabular-nums">
                      {t.admin.proPanel.breakdownLine(
                        summary.commissionPercent,
                        formatPreciseCurrency(summary.gross, language),
                        summary.completedCount
                      )}
                    </div>
                    <div className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-zinc-400 tabular-nums">
                      <CalendarDays
                        className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0"
                        aria-hidden="true"
                      />
                      <span>{t.admin.proPanel.joinedDateMeta(joinedDateText, tenureDays)}</span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[11px] text-zinc-400">
                      {t.admin.proPanel.periodEarnedShort} · {t.admin.proPanel.periodTabs[period]}
                    </div>
                    <div className="niche-display text-2xl font-bold text-[var(--niche-accent)] tabular-nums leading-tight">
                      <AnimatedMoneyFigure value={summary.commission} language={language} />
                    </div>
                  </div>
                </div>

                {/* Settlement / Payout Action Bar */}
                {summary.commission > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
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

                {/* Controls Row: Commission % + Personal PIN + Open Their Panel + Remove */}
                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end pt-1">
                  <div className="sm:col-span-3">
                    <label
                      htmlFor={`pro-pct-${pro.id}`}
                      className="flex items-center gap-1 text-[11px] font-medium text-zinc-400 mb-1"
                    >
                      <Percent className="h-3 w-3 text-[var(--niche-accent)]" aria-hidden="true" />
                      <span>{t.admin.proPanel.commissionLabel}</span>
                    </label>
                    <div className="relative">
                      <input
                        id={`pro-pct-${pro.id}`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100}
                        value={pro.commissionPercent}
                        onChange={(e) => handleCommissionChange(pro.id, e.target.value)}
                        className="w-full min-h-[42px] rounded-xl bg-black/40 border border-white/12 pl-3 pr-7 font-mono text-sm text-white tabular-nums focus:outline-none focus:border-[var(--niche-accent)]"
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                        %
                      </span>
                    </div>
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor={`pro-pin-${pro.id}`}
                      className="flex items-center gap-1 text-[11px] font-medium text-zinc-400 mb-1"
                    >
                      <KeyRound className="h-3 w-3 text-[var(--niche-accent)]" aria-hidden="true" />
                      <span>{t.admin.proPanel.pinLabel}</span>
                    </label>
                    <input
                      id={`pro-pin-${pro.id}`}
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={pro.pin}
                      onChange={(e) => handlePinChange(pro.id, e.target.value)}
                      className={`w-full min-h-[42px] rounded-xl bg-black/40 border px-3 font-mono text-sm tracking-[0.25em] text-white tabular-nums focus:outline-none ${
                        pinErr
                          ? 'border-rose-400/60 focus:border-rose-400'
                          : 'border-white/12 focus:border-[var(--niche-accent)]'
                      }`}
                    />
                  </div>

                  <div className="col-span-2 sm:col-span-6 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPanelSession({ role: 'professional', professionalId: pro.id })
                      }
                      className="flex-1 min-h-[42px] px-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/10 text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0" />
                      <span>{t.admin.proPanel.openProPanelBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmRemoveId(isConfirmingRemove ? null : pro.id)
                      }
                      className={`min-h-[42px] px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                        isConfirmingRemove
                          ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                          : 'bg-white/[0.03] hover:bg-rose-500/15 border-white/[0.08] text-zinc-300 hover:text-rose-200'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{t.admin.proPanel.removeProBtn}</span>
                    </button>
                  </div>
                </div>

                {/* Inline 2-step Safe Confirmation to Remove Professional */}
                {isConfirmingRemove && (
                  <div className="rounded-2xl bg-rose-500/10 border border-rose-400/25 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                    <span className="text-xs font-medium text-rose-100">
                      {t.admin.proPanel.removeProConfirmPrompt(pro.name)}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(null)}
                        className="min-h-[36px] px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-zinc-200 transition-colors"
                      >
                        {t.common.cancel}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemovePro(pro)}
                        className="min-h-[36px] px-3 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold transition-colors active:scale-[0.98]"
                      >
                        {t.admin.proPanel.removeProConfirmYes}
                      </button>
                    </div>
                  </div>
                )}

                {pinErr && (
                  <p role="alert" className="text-xs text-rose-300">
                    {pinErr}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
