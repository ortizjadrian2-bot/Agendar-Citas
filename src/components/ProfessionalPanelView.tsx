import { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  List,
  Lock,
  LogOut,
  MessageCircle,
  Plus,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PAYMENT_METHOD_LABELS } from '../i18n/translations';
import { Appointment, BlockedSlot, EarningsPeriod, PaymentHold, ProfessionalItem } from '../types';
import {
  buildPublicUrl,
  calculateProfessionalPeriodEarnings,
  calculateTenureDays,
  copyToClipboard,
  formatCompact12h,
  formatCurrency,
  formatHoldCountdown,
  formatHumanDate,
  formatJoinDate,
  formatPeriodRangeLabel,
  formatPreciseCurrency,
  formatShortDate,
  formatTimeRange,
  getClientNoShowCount,
  getLocalDateISO,
  isHoldActive,
} from '../utils/scheduling';
import { AdminCalendarView } from './AdminCalendarView';
import { AdminQuickActionSheet, QuickActionMode } from './AdminQuickActionSheet';
import { AnimatedEarningsCounter } from './AnimatedEarningsCounter';
import { LanguageSwitcher } from './LanguageSwitcher';
import { PosCheckoutSheet } from './PosCheckoutSheet';
import { StatusLabel } from './StatusLabel';

type DateScope = 'today' | 'tomorrow' | 'all';

type ProTimelineEntry =
  | { kind: 'appointment'; sortTime: string; dateISO: string; item: Appointment }
  | { kind: 'hold'; sortTime: string; dateISO: string; item: PaymentHold }
  | { kind: 'block'; sortTime: string; dateISO: string; item: BlockedSlot };

interface ProfessionalPanelViewProps {
  professional: ProfessionalItem;
}

export function ProfessionalPanelView({ professional }: ProfessionalPanelViewProps) {
  const {
    language,
    t,
    business,
    appointments,
    paymentHolds,
    payouts,
    setPanelSession,
    updateAppointmentStatus,
    markAppointmentNoShow,
    removeBlockedSlot,
    navigate,
  } = useApp();

  const [dateScope, setDateScope] = useState<DateScope>('today');
  const [agendaView, setAgendaView] = useState<'list' | 'calendar'>('list');
  const [earningsPeriod, setEarningsPeriod] = useState<EarningsPeriod>('today');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [whatsappOpenId, setWhatsappOpenId] = useState<string | null>(null);
  const [copiedWaId, setCopiedWaId] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);
  const [quickSheetMode, setQuickSheetMode] = useState<QuickActionMode>('manual');
  const [posOpen, setPosOpen] = useState(false);
  const [posTargetApt, setPosTargetApt] = useState<Appointment | null>(null);
  const [holdClockMs, setHoldClockMs] = useState<number>(() => Date.now());

  const openQuickSheet = (mode: QuickActionMode) => {
    setQuickSheetMode(mode);
    setQuickSheetOpen(true);
  };

  const todayISO = getLocalDateISO(0, business.timezone);
  const tomorrowISO = getLocalDateISO(1, business.timezone);

  useEffect(() => {
    if (paymentHolds.length === 0) return;
    setHoldClockMs(Date.now());
    const id = window.setInterval(() => setHoldClockMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [paymentHolds.length]);

  const showToast = (msg: string) => {
    setSavedBanner(msg);
    window.setTimeout(() => setSavedBanner(null), 2600);
  };

  // Single source of truth synced with Boss Panel (Hoy · Semana · 15 días · Mes)
  const periodEarnings = useMemo(
    () =>
      calculateProfessionalPeriodEarnings(
        professional,
        appointments,
        payouts,
        business.slug,
        earningsPeriod,
        todayISO,
        business.hours
      ),
    [professional, appointments, payouts, business.slug, earningsPeriod, todayISO, business.hours]
  );

  const periodRangeLabel = useMemo(() => {
    const baseRange = formatPeriodRangeLabel(
      periodEarnings.startDateISO,
      periodEarnings.endDateISO,
      language
    );
    if (earningsPeriod === 'week') {
      return `${baseRange} · ${t.admin.proPanel.workingDaysLabel(periodEarnings.workingDaysCount)}`;
    }
    return baseRange;
  }, [
    periodEarnings.startDateISO,
    periodEarnings.endDateISO,
    periodEarnings.workingDaysCount,
    earningsPeriod,
    language,
    t.admin.proPanel,
  ]);

  const tenureDays = useMemo(
    () => calculateTenureDays(professional.addedAt, todayISO),
    [professional.addedAt, todayISO]
  );
  const joinedDateText = useMemo(
    () => formatJoinDate(professional.addedAt || todayISO, language),
    [professional.addedAt, todayISO, language]
  );

  // Strictly scoped to ONLY this professional's appointments
  const myAppointments = useMemo(() => {
    return appointments
      .filter(
        (a) => a.businessSlug === business.slug && a.professionalName === professional.name
      )
      .sort((a, b) => {
        if (a.dateISO !== b.dateISO) return a.dateISO.localeCompare(b.dateISO);
        return a.time.localeCompare(b.time);
      });
  }, [appointments, business.slug, professional.name]);

  const scopeCounts = useMemo(() => {
    const active = myAppointments.filter((a) => a.status !== 'cancelada');
    return {
      today: active.filter((a) => a.dateISO === todayISO).length,
      tomorrow: active.filter((a) => a.dateISO === tomorrowISO).length,
      all: myAppointments.length,
    };
  }, [myAppointments, todayISO, tomorrowISO]);

  const groupedTimeline = useMemo(() => {
    const matchesDateScope = (iso: string) => {
      if (dateScope === 'today') return iso === todayISO;
      if (dateScope === 'tomorrow') return iso === tomorrowISO;
      return true;
    };

    const entries: ProTimelineEntry[] = [];

    for (const apt of myAppointments) {
      if (!matchesDateScope(apt.dateISO)) continue;
      entries.push({ kind: 'appointment', sortTime: apt.time, dateISO: apt.dateISO, item: apt });
    }

    for (const hold of paymentHolds) {
      if (hold.businessSlug !== business.slug) continue;
      if (hold.professionalName !== professional.name) continue;
      if (!isHoldActive(hold, holdClockMs)) continue;
      if (!matchesDateScope(hold.dateISO)) continue;
      entries.push({ kind: 'hold', sortTime: hold.time, dateISO: hold.dateISO, item: hold });
    }

    for (const blk of business.blockedSlots ?? []) {
      if (blk.professionalName !== professional.name) continue;
      if (!matchesDateScope(blk.dateISO)) continue;
      entries.push({ kind: 'block', sortTime: blk.start, dateISO: blk.dateISO, item: blk });
    }

    entries.sort((a, b) => {
      if (a.dateISO !== b.dateISO) return a.dateISO.localeCompare(b.dateISO);
      return a.sortTime.localeCompare(b.sortTime);
    });

    const groups: { dateISO: string; entries: ProTimelineEntry[] }[] = [];
    for (const entry of entries) {
      const last = groups[groups.length - 1];
      if (last && last.dateISO === entry.dateISO) {
        last.entries.push(entry);
      } else {
        groups.push({ dateISO: entry.dateISO, entries: [entry] });
      }
    }
    return groups;
  }, [
    myAppointments,
    paymentHolds,
    business.blockedSlots,
    business.slug,
    professional.name,
    holdClockMs,
    dateScope,
    todayISO,
    tomorrowISO,
  ]);

  const handleMarkAttended = (apt: Appointment) => {
    updateAppointmentStatus(apt.token, 'completada');
    showToast(t.admin.toasts.attendedMarked);
  };

  const handleMarkNoShow = (apt: Appointment) => {
    markAppointmentNoShow(apt.token);
    showToast(t.admin.toasts.noShowMarked);
  };

  const handleReleaseOwnBlock = (id: string) => {
    removeBlockedSlot(id);
    showToast(t.admin.toasts.slotReleased);
  };

  const buildWhatsappReminder = (apt: Appointment) => {
    const magicUrl = buildPublicUrl(`/cita/${apt.token}`);
    const message = t.admin.whatsappReminderText(
      apt.clientName.split(' ')[0],
      business.name,
      formatShortDate(apt.dateISO, language),
      formatTimeRange(apt.time, apt.endTime),
      apt.serviceName,
      magicUrl
    );
    const digits = apt.clientWhatsapp.replace(/\D/g, '');
    const waUrl = digits
      ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    return { message, waUrl };
  };

  const handleCopyWhatsappMsg = async (aptId: string, msg: string) => {
    await copyToClipboard(msg);
    setCopiedWaId(aptId);
    window.setTimeout(() => setCopiedWaId(null), 2000);
  };

  const pctRatio = Math.min(100, Math.max(0, professional.commissionPercent)) / 100;

  return (
    <main
      data-niche={business.niche}
      className="niche-canvas niche-admin-dark min-h-dvh px-4 pt-5 pb-28 sm:px-6 lg:py-9"
    >
      <div className="mx-auto max-w-4xl space-y-5">
        {/* Top Layout: Identity card first, earnings counter below (never squeezes the name) */}
        <header className="space-y-3">
          <div className="flex items-center justify-end gap-1.5">
            <LanguageSwitcher variant="compact" />
            <button
              type="button"
              onClick={() => setPanelSession(null)}
              aria-label={t.admin.proPanel.switchOutBtn}
              title={t.admin.proPanel.switchOutBtn}
              className="min-h-[34px] px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-xs font-medium text-zinc-300 hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t.admin.proPanel.switchOutBtn}</span>
            </button>
          </div>

          <div className="glass-surface rounded-3xl p-4 sm:p-5">
            <div className="flex items-start gap-3.5 min-w-0">
              {professional.avatar ? (
                <img
                  src={professional.avatar}
                  alt={professional.name}
                  className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl object-cover shrink-0 border border-[var(--niche-accent-border-subtle)] bg-black/40"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl shrink-0 border border-[var(--niche-accent-border-subtle)] bg-[var(--niche-accent-soft)] text-[var(--niche-accent)] flex items-center justify-center niche-display text-lg sm:text-xl font-bold"
                >
                  {professional.name
                    .split(' ')
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w[0])
                    .join('')
                    .toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--niche-accent)]">
                  {t.admin.proPanel.roleLabel}
                </div>
                <h1 className="mt-0.5 niche-display text-2xl sm:text-3xl font-bold tracking-tight text-white truncate">
                  {professional.name}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-200 tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-medium text-white whitespace-nowrap">
                    <CalendarDays
                      className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0"
                      aria-hidden="true"
                    />
                    <span>{t.admin.proPanel.tenureWorkedLabel(tenureDays)}</span>
                  </span>
                  <span className="text-zinc-400 whitespace-nowrap">
                    · {t.admin.proPanel.sinceDateShort(joinedDateText)}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400 min-w-0">
                  <span className="truncate">{business.name}</span>
                  <span className="font-mono text-zinc-300 tabular-nums whitespace-nowrap shrink-0">
                    · {t.admin.proPanel.commissionTag(periodEarnings.commissionPercent)}
                  </span>
                </div>
              </div>
            </div>

          </div>

          {/* Commission Earnings Counter, full width for a calm focal anchor */}
          <div>
            <AnimatedEarningsCounter
              period={earningsPeriod}
              onPeriodChange={setEarningsPeriod}
              periodEarnings={periodEarnings}
              periodRangeLabel={periodRangeLabel}
              language={language}
              labels={{
                periodTitle: t.admin.proPanel.earningsPeriodLabels[earningsPeriod],
                periodTabsShort: t.admin.proPanel.periodTabsShort,
                breakdownLine: t.admin.proPanel.breakdownLine,
                pendingTodayLine: t.admin.proPanel.pendingTodayLine,
                paidByBossLine: t.admin.proPanel.proPaidByBossLine,
              }}
            />
          </div>
        </header>

        {/* Inline feedback toast */}
        {savedBanner && (
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/25 px-4 py-2.5 text-xs sm:text-sm text-emerald-200 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>{savedBanner}</span>
          </div>
        )}

        {/* Day Filter Bar + Actions: two calm rows, no ragged wrapping */}
        <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'today', label: t.admin.dateScopes.today, count: scopeCounts.today },
                { id: 'tomorrow', label: t.admin.dateScopes.tomorrow, count: scopeCounts.tomorrow },
                { id: 'all', label: t.admin.dateScopes.all, count: scopeCounts.all },
              ] as const
            ).map((item) => {
              const active = dateScope === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setDateScope(item.id)}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-white text-[#090A0F] font-semibold'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  {item.label}
                  {item.count > 0 && (
                    <span
                      className={`ml-1 font-mono text-[11px] ${
                        active ? 'text-[#090A0F]/65' : 'text-zinc-500'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex rounded-xl bg-black/35 border border-white/[0.08] p-0.5">
              <button
                type="button"
                onClick={() => setAgendaView('list')}
                aria-label="Lista"
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  agendaView === 'list'
                    ? 'bg-white text-[#090A0F] font-semibold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Lista</span>
              </button>
              <button
                type="button"
                onClick={() => setAgendaView('calendar')}
                aria-label={language === 'pt-BR' ? 'Calendário' : 'Calendario'}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  agendaView === 'calendar'
                    ? 'bg-white text-[#090A0F] font-semibold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {language === 'pt-BR' ? 'Calendário' : 'Calendario'}
                </span>
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <button
            type="button"
            onClick={() => {
              setPosTargetApt(null);
              setPosOpen(true);
            }}
            className="min-h-[42px] px-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-xs font-semibold text-emerald-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors active:scale-[0.98] cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
            <span className="truncate">{language === 'pt-BR' ? 'Cobrar' : 'Cobrar'}</span>
          </button>
          <button
            type="button"
            onClick={() => openQuickSheet('manual')}
            className="min-h-[42px] px-4 rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.admin.proPanel.newBookingBtn}</span>
          </button>
        </div>
        </div>

        {/* Professional's Own Timeline or FullCalendar Grid */}
        {agendaView === 'calendar' ? (
          <AdminCalendarView
            appointments={myAppointments}
            language={language}
            onSelectAppointment={(apt) => {
              setAgendaView('list');
              setDateScope('all');
              setExpandedId(apt.id);
            }}
          />
        ) : groupedTimeline.length === 0 ? (
          <div className="glass-surface rounded-3xl p-8 text-center">
            <p className="text-sm text-zinc-300">{t.admin.proPanel.noAppointments}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {groupedTimeline.map((group) => (
              <div key={group.dateISO} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-xs font-semibold text-zinc-400">
                    {formatHumanDate(group.dateISO, language)}
                  </h2>
                  <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                    {group.entries.length}
                  </span>
                </div>

                <div className="glass-surface rounded-3xl divide-y divide-white/[0.07] overflow-hidden">
                  {group.entries.map((entry) => {
                    if (entry.kind === 'block') {
                      const blk = entry.item;
                      return (
                        <div
                          key={blk.id}
                          className="p-4 flex items-center justify-between gap-3 bg-white/[0.015]"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="font-mono text-xs font-semibold text-zinc-400 tabular-nums whitespace-nowrap shrink-0">
                              {formatTimeRange(blk.start, blk.end)}
                            </div>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Lock
                                className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0"
                                aria-hidden="true"
                              />
                              <span className="text-sm font-medium text-zinc-200 truncate">
                                {blk.reason}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleReleaseOwnBlock(blk.id)}
                            className="min-h-[38px] px-3 rounded-xl bg-white/[0.05] hover:bg-rose-500/15 hover:text-rose-200 border border-white/10 text-xs font-medium text-zinc-300 transition-colors whitespace-nowrap shrink-0"
                          >
                            {t.admin.releaseBlockBtn}
                          </button>
                        </div>
                      );
                    }

                    if (entry.kind === 'hold') {
                      const hold = entry.item;
                      const cd = formatHoldCountdown(hold.expiresAt, holdClockMs);
                      return (
                        <div
                          key={hold.id}
                          className="px-4 py-3.5 flex items-center justify-between gap-3 bg-amber-500/[0.06]"
                        >
                          <div className="flex items-center gap-3.5 min-w-0 flex-1">
                            <div className="w-[58px] shrink-0 font-mono text-xs font-semibold text-amber-300 tabular-nums">
                              {formatCompact12h(hold.time)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-white truncate">
                                  {hold.clientName}
                                </span>
                                <span className="text-[11px] font-medium text-amber-300 shrink-0">
                                  {t.admin.shield.holdBadge}
                                </span>
                              </div>
                              <div className="text-xs text-zinc-400 truncate mt-0.5">
                                {hold.serviceName} ·{' '}
                                <span className="font-mono text-amber-200/90 tabular-nums">
                                  {t.admin.shield.holdExpiresIn(cd.label)}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    const apt = entry.item;
                    const isExpanded = expandedId === apt.id;
                    const isWaOpen = whatsappOpenId === apt.id;
                    const isClosedState = apt.status === 'cancelada' || apt.status === 'no_show';
                    const reminder = isWaOpen ? buildWhatsappReminder(apt) : null;
                    const aptCommission = Math.round(apt.price * pctRatio * 100) / 100;
                    const priorNoShows = getClientNoShowCount(
                      appointments,
                      apt.clientWhatsapp,
                      apt.id
                    );

                    return (
                      <div key={apt.id} className="transition-colors hover:bg-white/[0.02]">
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedId(isExpanded ? null : apt.id);
                            if (isExpanded) setWhatsappOpenId(null);
                          }}
                          className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3.5 min-w-0 flex-1">
                            <div
                              className={`w-[58px] shrink-0 font-mono text-xs font-semibold tabular-nums ${
                                isClosedState ? 'text-zinc-500 line-through' : 'text-zinc-200'
                              }`}
                            >
                              {formatCompact12h(apt.time)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-sm font-medium text-white truncate">
                                  {apt.clientName}
                                </span>
                                {priorNoShows > 0 && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 shrink-0">
                                    <AlertOctagon className="h-3 w-3" aria-hidden="true" />
                                    <span>{t.admin.shield.noShowHistoryBadge(priorNoShows)}</span>
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-zinc-400 truncate mt-0.5 tabular-nums">
                                {apt.serviceName}
                                {apt.status !== 'no_show' && apt.status !== 'cancelada' && (
                                  <>
                                    {' · '}
                                    <span
                                      className={
                                        apt.status === 'completada'
                                          ? 'text-emerald-300 font-medium'
                                          : 'text-[var(--niche-accent)] font-medium'
                                      }
                                    >
                                      +{formatPreciseCurrency(aptCommission, language)}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <StatusLabel status={apt.status} />
                            <span className="text-zinc-600">
                              {isExpanded ? (
                                <ChevronUp className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-4 w-4" />
                              )}
                            </span>
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="px-4 pb-4 pt-3 space-y-3 border-t border-white/[0.06] bg-black/25">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400 tabular-nums">
                              <span className="font-mono text-zinc-200">
                                {formatTimeRange(apt.time, apt.endTime)}
                              </span>
                              <span>·</span>
                              <span className="text-white font-medium">
                                {formatCurrency(apt.price, language)}
                              </span>
                              <span>·</span>
                              <span className="text-[var(--niche-accent)] font-semibold">
                                {periodEarnings.commissionPercent}% ={' '}
                                {formatPreciseCurrency(aptCommission, language)}
                              </span>
                              <span>·</span>
                              <span className="font-mono text-zinc-300">{apt.clientWhatsapp}</span>
                              {apt.paymentStatus === 'paid_in_full' && (
                                <span className="text-emerald-300 font-semibold">
                                  · {language === 'pt-BR' ? 'Pago' : 'Pagado'}
                                  {apt.settlementMethod
                                    ? ` (${PAYMENT_METHOD_LABELS[language][apt.settlementMethod]})`
                                    : ''}
                                </span>
                              )}
                            </div>

                            {/* Primary Actions: Collect Payment (POS QR/Cash/Card) + Mark Completed + WhatsApp */}
                            <div className="flex flex-wrap items-center gap-2">
                              {apt.status !== 'cancelada' &&
                                apt.status !== 'no_show' &&
                                apt.paymentStatus !== 'paid_in_full' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPosTargetApt(apt);
                                      setPosOpen(true);
                                    }}
                                    className="flex-1 min-h-[42px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
                                  >
                                    <QrCode className="h-4 w-4" />
                                    <span>{language === 'pt-BR' ? 'Receber' : 'Cobrar'}</span>
                                  </button>
                                )}
                              {apt.status !== 'completada' &&
                                apt.status !== 'cancelada' &&
                                apt.status !== 'no_show' && (
                                <button
                                  type="button"
                                  onClick={() => handleMarkAttended(apt)}
                                  className="min-h-[42px] px-3 rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
                                >
                                  <CheckCheck className="h-4 w-4" />
                                  <span>{t.admin.attendedAction}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => setWhatsappOpenId(isWaOpen ? null : apt.id)}
                                className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                                  isWaOpen
                                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-100'
                                    : 'bg-white/[0.05] hover:bg-white/[0.09] border-white/10 text-zinc-200'
                                }`}
                              >
                                <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                                <span>{t.admin.whatsappBtn}</span>
                              </button>
                            </div>

                            {/* Secondary Own-Appointment Controls */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
                              <div className="flex items-center gap-3">
                                {apt.status !== 'no_show' &&
                                  apt.status !== 'completada' &&
                                  apt.status !== 'cancelada' && (
                                    <button
                                      type="button"
                                      onClick={() => handleMarkNoShow(apt)}
                                      className="text-zinc-400 hover:text-orange-300 transition-colors"
                                    >
                                      {t.admin.noShowAction}
                                    </button>
                                  )}
                                {apt.status !== 'cancelada' && (
                                  <button
                                    type="button"
                                    onClick={() => updateAppointmentStatus(apt.token, 'cancelada')}
                                    className="text-zinc-400 hover:text-rose-300 transition-colors"
                                  >
                                    {t.admin.cancelAction}
                                  </button>
                                )}
                              </div>

                              {apt.status !== 'completada' && apt.status !== 'cancelada' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigate({
                                      screen: 'booking',
                                      slug: business.slug,
                                      rescheduleToken: apt.token,
                                    })
                                  }
                                  className="text-zinc-400 hover:text-white inline-flex items-center gap-1 transition-colors"
                                >
                                  <CalendarClock className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                                  <span>{t.admin.proPanel.rescheduleOwnBtn}</span>
                                </button>
                              )}
                            </div>

                            {/* Inline WhatsApp Message Drawer */}
                            {isWaOpen && reminder && (
                              <div className="rounded-2xl bg-black/40 border border-emerald-400/20 p-3.5 space-y-2.5">
                                <p className="text-xs text-zinc-200 leading-relaxed">
                                  {reminder.message}
                                </p>
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleCopyWhatsappMsg(apt.id, reminder.message)}
                                    className="min-h-[38px] px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 text-xs font-medium inline-flex items-center gap-1.5"
                                  >
                                    {copiedWaId === apt.id ? (
                                      <>
                                        <Check className="h-3.5 w-3.5" />
                                        <span>{t.admin.whatsappCopiedMsg}</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="h-3.5 w-3.5" />
                                        <span>{t.admin.whatsappCopyMsg}</span>
                                      </>
                                    )}
                                  </button>
                                  <a
                                    href={reminder.waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="min-h-[38px] px-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] text-zinc-100 text-xs font-medium inline-flex items-center gap-1.5"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" />
                                    <span>{t.admin.whatsappOpenApp}</span>
                                  </a>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mobile POS Checkout Sheet (In-chair collection + Walk-in sale scoped to this professional) */}
      <PosCheckoutSheet
        open={posOpen}
        appointment={posTargetApt}
        actorRole="professional"
        actorName={professional.name}
        lockedProfessionalName={professional.name}
        onClose={() => {
          setPosOpen(false);
          setPosTargetApt(null);
        }}
        onSettled={(_, msg) => showToast(msg)}
      />

      {/* Self-Scoped Manual Booking & Time Blocker Sheet */}
      <AdminQuickActionSheet
        open={quickSheetOpen}
        initialMode={quickSheetMode}
        lockedProfessionalName={professional.name}
        onClose={() => setQuickSheetOpen(false)}
        onSuccess={showToast}
      />
    </main>
  );
}
