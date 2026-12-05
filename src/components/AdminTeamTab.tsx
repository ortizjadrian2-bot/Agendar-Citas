import { useMemo, useState } from 'react';
import { ExternalLink, KeyRound, Percent, Trash2, UserPlus, Users } from 'lucide-react';
import { getNicheConfig } from '../config/niches';
import { useApp } from '../context/AppContext';
import {
  calculateProfessionalEarnings,
  formatPreciseCurrency,
  generateUniqueProfessionalPin,
  getLocalDateISO,
} from '../utils/scheduling';
import { AnimatedMoneyFigure } from './AnimatedEarningsCounter';

interface AdminTeamTabProps {
  onSaved: (message: string) => void;
}

export function AdminTeamTab({ onSaved }: AdminTeamTabProps) {
  const { language, t, business, appointments, updateTeam, setPanelSession } = useApp();

  const [newProName, setNewProName] = useState('');
  const [newProCommission, setNewProCommission] = useState('40');
  const [pinErrorMap, setPinErrorMap] = useState<Record<string, string>>({});

  const todayISO = getLocalDateISO(0);

  const earningsByProId = useMemo(() => {
    const map: Record<string, ReturnType<typeof calculateProfessionalEarnings>> = {};
    for (const pro of business.professionals) {
      map[pro.id] = calculateProfessionalEarnings(pro, appointments, business.slug, todayISO);
    }
    return map;
  }, [business.professionals, appointments, business.slug, todayISO]);

  const teamTotalOwedToday = useMemo(
    () =>
      business.professionals.reduce(
        (sum, pro) => sum + (earningsByProId[pro.id]?.todayCommission ?? 0),
        0
      ),
    [business.professionals, earningsByProId]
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
      },
    ];
    updateTeam(true, next);
    setNewProName('');
    setNewProCommission('40');
    onSaved(t.admin.toasts.teamUpdated);
  };

  const handleRemovePro = (id: string) => {
    const next = business.professionals.filter((p) => p.id !== id);
    updateTeam(next.length > 0, next);
    onSaved(t.admin.toasts.teamUpdated);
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

  return (
    <section className="space-y-4">
      {/* Header Toggle & Synced Team Total */}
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
          <>
            {/* Live Synced Team Owed Summary */}
            <div className="pt-3 border-t border-white/[0.08] flex items-baseline justify-between gap-3 flex-wrap">
              <span className="text-xs text-zinc-400">{t.admin.proPanel.teamTotalOwedToday}</span>
              <span className="niche-display text-2xl sm:text-3xl font-bold text-white tabular-nums">
                <AnimatedMoneyFigure value={teamTotalOwedToday} language={language} />
              </span>
            </div>

            {/* Add Professional Form */}
            <div className="flex flex-col sm:flex-row items-stretch gap-2 pt-1">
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
          </>
        )}
      </div>

      {/* Synced Per-Professional Ledger Cards */}
      {business.hasProfessionals && business.professionals.length > 0 && (
        <div className="glass-surface rounded-3xl divide-y divide-white/[0.08] overflow-hidden">
          {business.professionals.map((pro) => {
            const summary = earningsByProId[pro.id];
            const pinErr = pinErrorMap[pro.id];
            return (
              <div key={pro.id} className="p-4 sm:p-5 space-y-3.5">
                {/* Top Row: Name + Synced Big Today Commission */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-base font-semibold text-white truncate">{pro.name}</div>
                    <div className="mt-0.5 text-xs text-zinc-400 tabular-nums">
                      {t.admin.proPanel.breakdownLine(
                        summary.commissionPercent,
                        formatPreciseCurrency(summary.todayGross, language),
                        summary.todayCompletedCount
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[11px] text-zinc-400">
                      {t.admin.proPanel.todayEarnedShort}
                    </div>
                    <div className="niche-display text-2xl font-bold text-[var(--niche-accent)] tabular-nums leading-tight">
                      <AnimatedMoneyFigure value={summary.todayCommission} language={language} />
                    </div>
                    {summary.allCommission > summary.todayCommission && (
                      <div className="text-[11px] text-zinc-500 tabular-nums mt-0.5">
                        {t.admin.proPanel.totalEarnedShort}:{' '}
                        {formatPreciseCurrency(summary.allCommission, language)}
                      </div>
                    )}
                  </div>
                </div>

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
                      onClick={() => handleRemovePro(pro.id)}
                      aria-label={`Eliminar ${pro.name}`}
                      className="min-h-[42px] min-w-[42px] rounded-xl bg-white/[0.03] hover:bg-rose-500/15 border border-white/[0.08] flex items-center justify-center text-zinc-400 hover:text-rose-300 transition-colors shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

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
