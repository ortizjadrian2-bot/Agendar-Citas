import { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Check, ChevronLeft, ChevronRight, Lock, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AppLanguage, BusinessConfig } from '../types';
import {
  formatCompact12h,
  formatCurrency,
  formatDuration,
  formatShortDate,
  getLocalDateISO,
  getTimeSlotsForDay,
  timeToMinutes,
} from '../utils/scheduling';

export type QuickActionMode = 'manual' | 'block';

interface AdminQuickActionSheetProps {
  open: boolean;
  initialMode: QuickActionMode;
  lockedProfessionalName?: string;
  onClose: () => void;
  onSuccess: (toastMessage: string) => void;
}

const TIME_OPTIONS = Array.from({ length: 33 }, (_, i) => {
  const totalMin = 7 * 60 + i * 30;
  const h = String(Math.floor(totalMin / 60)).padStart(2, '0');
  const m = String(totalMin % 60).padStart(2, '0');
  return `${h}:${m}`;
});

const WEEKDAY_HEADERS: Record<AppLanguage, string[]> = {
  es: ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'],
  'pt-BR': ['Se', 'Te', 'Qu', 'Qu', 'Se', 'Sá', 'Do'],
};

function toISODate(year: number, monthIndex: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface MiniCalendarProps {
  selectedISO: string;
  onSelect: (iso: string) => void;
  language: AppLanguage;
  business: BusinessConfig;
  allowClosedDays?: boolean;
}

function MiniCalendar({
  selectedISO,
  onSelect,
  language,
  business,
  allowClosedDays = false,
}: MiniCalendarProps) {
  const todayISO = getLocalDateISO(0);
  const [todayYear, todayMonth] = todayISO.split('-').map(Number);

  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => {
    const [y, m] = selectedISO.split('-').map(Number);
    return { year: y || todayYear, month: (m || todayMonth) - 1 };
  });

  useEffect(() => {
    const [y, m] = selectedISO.split('-').map(Number);
    if (y && m) {
      setViewMonth({ year: y, month: m - 1 });
    }
  }, [selectedISO]);

  const monthTitle = useMemo(() => {
    const locale = language === 'pt-BR' ? 'pt-BR' : 'es-MX';
    const d = new Date(viewMonth.year, viewMonth.month, 1);
    const formatted = new Intl.DateTimeFormat(locale, {
      month: 'long',
      year: 'numeric',
    }).format(d);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }, [viewMonth, language]);

  const canGoPrev =
    viewMonth.year > todayYear ||
    (viewMonth.year === todayYear && viewMonth.month > todayMonth - 1);

  const handlePrevMonth = () => {
    if (!canGoPrev) return;
    setViewMonth((prev) =>
      prev.month === 0
        ? { year: prev.year - 1, month: 11 }
        : { year: prev.year, month: prev.month - 1 }
    );
  };

  const handleNextMonth = () => {
    setViewMonth((prev) =>
      prev.month === 11
        ? { year: prev.year + 1, month: 0 }
        : { year: prev.year, month: prev.month + 1 }
    );
  };

  const cells = useMemo(() => {
    const firstDay = new Date(viewMonth.year, viewMonth.month, 1);
    const daysInMonth = new Date(viewMonth.year, viewMonth.month + 1, 0).getDate();
    // Monday-first offset: Sun (0) -> 6, Mon (1) -> 0, ...
    const startOffset = (firstDay.getDay() + 6) % 7;

    const grid: Array<{ day: number; iso: string; isPast: boolean; isClosed: boolean } | null> = [];
    for (let i = 0; i < startOffset; i++) {
      grid.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = toISODate(viewMonth.year, viewMonth.month, day);
      const jsDay = new Date(viewMonth.year, viewMonth.month, day).getDay();
      const schedule = business.hours.find((h) => h.jsDay === jsDay);
      const isClosed = !schedule?.enabled;
      const isPast = iso < todayISO;
      grid.push({ day, iso, isPast, isClosed });
    }
    return grid;
  }, [viewMonth, business.hours, todayISO]);

  return (
    <div className="rounded-2xl bg-black/35 border border-white/[0.08] p-3">
      {/* Month Header */}
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <button
          type="button"
          onClick={handlePrevMonth}
          disabled={!canGoPrev}
          aria-label={language === 'pt-BR' ? 'Mês anterior' : 'Mes anterior'}
          className="h-8 w-8 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center text-zinc-200 transition-colors"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <span className="text-xs sm:text-sm font-semibold text-white">{monthTitle}</span>

        <button
          type="button"
          onClick={handleNextMonth}
          aria-label={language === 'pt-BR' ? 'Próximo mês' : 'Mes siguiente'}
          className="h-8 w-8 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] flex items-center justify-center text-zinc-200 transition-colors"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Weekday Labels */}
      <div className="grid grid-cols-7 gap-1 mb-1">
        {WEEKDAY_HEADERS[language].map((wd, idx) => (
          <div
            key={`${wd}-${idx}`}
            className="text-center text-[10px] font-semibold uppercase tracking-wider text-zinc-500 py-1"
          >
            {wd}
          </div>
        ))}
      </div>

      {/* Days Grid */}
      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell, idx) => {
          if (!cell) {
            return <div key={`empty-${idx}`} className="h-8" />;
          }
          const isSelected = cell.iso === selectedISO;
          const isToday = cell.iso === todayISO;
          const disabled = cell.isPast || (!allowClosedDays && cell.isClosed);

          return (
            <button
              key={cell.iso}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(cell.iso)}
              className={`h-8 rounded-xl font-mono text-xs tabular-nums flex items-center justify-center transition-all ${
                isSelected
                  ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-bold shadow-[0_4px_12px_var(--niche-accent-shadow)]'
                  : disabled
                    ? 'text-zinc-600/70 cursor-not-allowed'
                    : isToday
                      ? 'bg-white/[0.09] text-white ring-1 ring-[var(--niche-accent-border)] font-semibold hover:bg-white/[0.15]'
                      : 'text-zinc-200 hover:bg-white/[0.09]'
              }`}
            >
              {cell.day}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function AdminQuickActionSheet({
  open,
  initialMode,
  lockedProfessionalName,
  onClose,
  onSuccess,
}: AdminQuickActionSheetProps) {
  const {
    language,
    t,
    business,
    appointments,
    paymentHolds,
    validateSlotAvailability,
    createAppointment,
    addBlockedSlot,
  } = useApp();

  const [mode, setMode] = useState<QuickActionMode>(initialMode);
  const [dateISO, setDateISO] = useState<string>(() => getLocalDateISO(0));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Manual booking state (supports multi-service!)
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(() =>
    business.services[0]?.id ? [business.services[0].id] : []
  );
  const [professionalName, setProfessionalName] = useState<string>(
    business.hasProfessionals ? business.professionals[0]?.name ?? '' : ''
  );
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [clientName, setClientName] = useState('');
  const [clientWhatsapp, setClientWhatsapp] = useState('');

  // Block slot state
  const [blockStart, setBlockStart] = useState('16:00');
  const [blockEnd, setBlockEnd] = useState('17:00');
  const [blockReason, setBlockReason] = useState('');
  const [blockPro, setBlockPro] = useState<string>(''); // '' means whole business

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      // Default to today if open, otherwise next open day within 7 days
      let defaultDate = getLocalDateISO(0);
      for (let i = 0; i < 7; i++) {
        const candidate = getLocalDateISO(i);
        const [y, m, d] = candidate.split('-').map(Number);
        const jsDay = new Date(y, m - 1, d).getDay();
        if (business.hours.find((h) => h.jsDay === jsDay)?.enabled) {
          defaultDate = candidate;
          break;
        }
      }
      setDateISO(defaultDate);
      setSelectedServiceIds(business.services[0]?.id ? [business.services[0].id] : []);
      setProfessionalName(
        lockedProfessionalName ||
          (business.hasProfessionals ? business.professionals[0]?.name ?? '' : '')
      );
      setClientName('');
      setClientWhatsapp('');
      setBlockStart('16:00');
      setBlockEnd('17:00');
      setBlockReason('');
      setBlockPro(lockedProfessionalName ?? '');
      setErrorMsg(null);
    }
  }, [
    open,
    initialMode,
    lockedProfessionalName,
    business.services,
    business.hours,
    business.hasProfessionals,
    business.professionals,
  ]);

  const selectedServices = useMemo(() => {
    const matched = business.services.filter((s) => selectedServiceIds.includes(s.id));
    return matched.length > 0 ? matched : business.services.slice(0, 1);
  }, [business.services, selectedServiceIds]);

  const totalDurationMin = useMemo(
    () => selectedServices.reduce((sum, s) => sum + s.durationMin, 0),
    [selectedServices]
  );

  const totalPrice = useMemo(
    () => selectedServices.reduce((sum, s) => sum + s.price, 0),
    [selectedServices]
  );

  const availableSlots = useMemo(() => {
    if (totalDurationMin <= 0) return [];
    return getTimeSlotsForDay(
      business,
      dateISO,
      totalDurationMin,
      appointments,
      undefined,
      professionalName || undefined,
      paymentHolds
    ).filter((s) => s.available);
  }, [business, dateISO, totalDurationMin, appointments, professionalName, paymentHolds]);

  useEffect(() => {
    if (availableSlots.length > 0) {
      if (!availableSlots.some((s) => s.time === selectedTime)) {
        setSelectedTime(availableSlots[0].time);
      }
    } else {
      setSelectedTime('');
    }
  }, [availableSlots, selectedTime]);

  if (!open) return null;

  const toggleService = (id: string) => {
    setErrorMsg(null);
    setSelectedServiceIds((prev) => {
      if (prev.includes(id)) {
        // Keep at least 1 service selected
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  };

  const handleSaveManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedServices.length === 0) return;
    if (availableSlots.length === 0 || !selectedTime) {
      setErrorMsg(t.admin.manualNoSlots);
      return;
    }
    if (clientName.trim().length < 2) {
      setErrorMsg(t.booking.errors.nameRequired);
      return;
    }

    const fullPhone = clientWhatsapp.trim()
      ? clientWhatsapp.trim().startsWith('+')
        ? clientWhatsapp.trim()
        : `${business.whatsappCountryCode} ${clientWhatsapp.trim()}`
      : `${business.whatsappCountryCode} —`;

    const resolvedPro =
      lockedProfessionalName ||
      (business.hasProfessionals ? professionalName || business.professionals[0]?.name : undefined);

    const slotCheck = validateSlotAvailability({
      dateISO,
      time: selectedTime,
      durationMin: totalDurationMin,
      professionalName: resolvedPro,
      isManual: true,
    });
    if (!slotCheck.ok) {
      setErrorMsg(t.booking.errors[slotCheck.reason]);
      return;
    }

    createAppointment({
      services: selectedServices,
      dateISO,
      time: selectedTime,
      clientName: clientName.trim(),
      clientWhatsapp: fullPhone,
      professionalName: resolvedPro,
      paymentStatus: 'none',
      isManual: true,
      bookedBy: lockedProfessionalName
        ? { role: 'professional', actorName: lockedProfessionalName }
        : { role: 'owner' },
    });

    onSuccess(t.admin.toasts.manualCreated);
    onClose();
  };

  const handleSaveBlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (timeToMinutes(blockEnd) <= timeToMinutes(blockStart)) {
      setErrorMsg(t.admin.blockInvalidTime);
      return;
    }

    addBlockedSlot({
      dateISO,
      start: blockStart,
      end: blockEnd,
      reason: blockReason.trim() || t.admin.blockReasonPresets[0],
      professionalName: lockedProfessionalName || blockPro || undefined,
    });

    onSuccess(t.admin.toasts.slotBlocked);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-quick-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg glass-surface-strong rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-white/15 max-h-[90dvh] flex flex-col overflow-hidden">
        {/* Sticky Top Header */}
        <div className="shrink-0 px-5 pt-4 pb-3 sm:px-6 sm:pt-5 border-b border-white/[0.08]">
          <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mb-3 sm:hidden" />

          <div className="flex items-start justify-between gap-3">
            <h2
              id="admin-quick-sheet-title"
              className="niche-display text-lg sm:text-xl font-semibold text-white"
            >
              {mode === 'manual' ? t.admin.sheetTitleManual : t.admin.sheetTitleBlock}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.common.cancel}
              className="min-h-[40px] min-w-[40px] -mr-1.5 -mt-1.5 flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.08]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Mode Switcher */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-black/35 p-1 border border-white/[0.08]">
            <button
              type="button"
              onClick={() => {
                setMode('manual');
                setErrorMsg(null);
              }}
              className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                mode === 'manual'
                  ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <CalendarPlus className="h-4 w-4 shrink-0" />
              <span>{t.admin.sheetTabManual}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('block');
                setErrorMsg(null);
              }}
              className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                mode === 'block'
                  ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <Lock className="h-4 w-4 shrink-0" />
              <span>{t.admin.sheetTabBlock}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/12 border border-rose-400/25 px-3.5 py-2.5 text-xs text-rose-200"
            >
              {errorMsg}
            </div>
          )}

          {/* MODE A: MANUAL BOOKING */}
          {mode === 'manual' && (
            <form id="admin-manual-form" onSubmit={handleSaveManual} className="space-y-4">
              {/* Multi-Service Selector */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="text-xs font-medium text-zinc-300">
                    {t.admin.manualServiceLabel}{' '}
                    <span className="text-zinc-500 font-normal">
                      ({t.booking.multiServiceHint})
                    </span>
                  </label>
                  <span className="font-mono text-[11px] font-semibold text-[var(--niche-accent)] tabular-nums">
                    {formatDuration(totalDurationMin, language)} ·{' '}
                    {formatCurrency(totalPrice, language)}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {business.services.map((srv) => {
                    const checked = selectedServices.some((s) => s.id === srv.id);
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => toggleService(srv.id)}
                        aria-pressed={checked}
                        className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-all ${
                          checked
                            ? 'bg-[var(--niche-accent-soft)] border-[var(--niche-accent-border)] text-white'
                            : 'bg-black/30 border-white/[0.08] text-zinc-300 hover:bg-white/[0.05]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              checked
                                ? 'bg-[var(--niche-accent)] border-[var(--niche-accent)] text-[var(--niche-accent-fg)]'
                                : 'border-white/25 bg-black/40'
                            }`}
                          >
                            {checked && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                          </span>
                          <span className="text-sm font-medium truncate">{srv.name}</span>
                        </div>
                        <span className="font-mono text-xs text-zinc-400 tabular-nums whitespace-nowrap shrink-0">
                          {formatDuration(srv.durationMin, language)} ·{' '}
                          <span className="text-zinc-200 font-medium">
                            {formatCurrency(srv.price, language)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {!lockedProfessionalName &&
                business.hasProfessionals &&
                business.professionals.length > 0 && (
                  <div>
                    <label
                      htmlFor="manual-pro"
                      className="block text-xs font-medium text-zinc-300 mb-1.5"
                    >
                      {t.common.professional}
                    </label>
                    <select
                      id="manual-pro"
                      value={professionalName}
                      onChange={(e) => setProfessionalName(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-black/45 border border-white/12 px-3 text-sm text-white focus:outline-none focus:border-[var(--niche-accent)]"
                    >
                      {business.professionals.map((pro) => (
                        <option key={pro.id} value={pro.name} className="bg-[#11131B]">
                          {pro.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

              {/* Compact Mini Calendar */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="text-xs font-medium text-zinc-300">
                    {t.admin.manualDateLabel}
                  </label>
                  <span className="text-xs font-medium text-[var(--niche-accent)] capitalize">
                    {formatShortDate(dateISO, language)}
                  </span>
                </div>
                <MiniCalendar
                  selectedISO={dateISO}
                  onSelect={(iso) => {
                    setDateISO(iso);
                    setErrorMsg(null);
                  }}
                  language={language}
                  business={business}
                />
              </div>

              {/* Available Time Slots for Combined Duration */}
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-2">
                  {t.admin.manualTimeLabel}
                </label>
                {availableSlots.length === 0 ? (
                  <p className="rounded-xl bg-black/30 border border-dashed border-white/12 px-3.5 py-3 text-xs text-zinc-400">
                    {t.admin.manualNoSlots}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {availableSlots.map((slot) => {
                      const active = selectedTime === slot.time;
                      return (
                        <button
                          key={slot.time}
                          type="button"
                          onClick={() => setSelectedTime(slot.time)}
                          className={`min-h-[40px] px-2 rounded-xl font-mono text-xs tabular-nums whitespace-nowrap border transition-colors ${
                            active
                              ? 'bg-[var(--niche-accent)] border-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold'
                              : 'bg-white/[0.04] border-white/10 text-zinc-200 hover:bg-white/[0.08]'
                          }`}
                        >
                          {slot.rangeLabel}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Client Name & Optional WhatsApp */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-1">
                <div>
                  <label
                    htmlFor="manual-client"
                    className="block text-xs font-medium text-zinc-300 mb-1.5"
                  >
                    {t.admin.manualClientName}
                  </label>
                  <input
                    id="manual-client"
                    type="text"
                    value={clientName}
                    onChange={(e) => {
                      setClientName(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder={t.admin.manualClientNamePlaceholder}
                    className="w-full min-h-[46px] rounded-xl bg-black/45 border border-white/12 px-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manual-phone"
                    className="block text-xs font-medium text-zinc-300 mb-1.5"
                  >
                    {t.admin.manualClientPhone}
                  </label>
                  <input
                    id="manual-phone"
                    type="tel"
                    inputMode="tel"
                    value={clientWhatsapp}
                    onChange={(e) => setClientWhatsapp(e.target.value)}
                    placeholder={t.admin.manualClientPhonePlaceholder}
                    className="w-full min-h-[46px] rounded-xl bg-black/45 border border-white/12 px-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent)]"
                  />
                </div>
              </div>
            </form>
          )}

          {/* MODE B: BLOCK TIME SLOT */}
          {mode === 'block' && (
            <form id="admin-block-form" onSubmit={handleSaveBlock} className="space-y-4">
              {/* Compact Mini Calendar */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="text-xs font-medium text-zinc-300">
                    {t.admin.manualDateLabel}
                  </label>
                  <span className="text-xs font-medium text-[var(--niche-accent)] capitalize">
                    {formatShortDate(dateISO, language)}
                  </span>
                </div>
                <MiniCalendar
                  selectedISO={dateISO}
                  onSelect={(iso) => {
                    setDateISO(iso);
                    setErrorMsg(null);
                  }}
                  language={language}
                  business={business}
                  allowClosedDays
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="block-start"
                    className="block text-xs font-medium text-zinc-300 mb-1.5"
                  >
                    {t.admin.blockStartLabel}
                  </label>
                  <select
                    id="block-start"
                    value={blockStart}
                    onChange={(e) => setBlockStart(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl bg-black/45 border border-white/12 px-3 font-mono text-sm text-white focus:outline-none focus:border-[var(--niche-accent)]"
                  >
                    {TIME_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} className="bg-[#11131B]">
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="block-end"
                    className="block text-xs font-medium text-zinc-300 mb-1.5"
                  >
                    {t.admin.blockEndLabel}
                  </label>
                  <select
                    id="block-end"
                    value={blockEnd}
                    onChange={(e) => setBlockEnd(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl bg-black/45 border border-white/12 px-3 font-mono text-sm text-white focus:outline-none focus:border-[var(--niche-accent)]"
                  >
                    {TIME_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} className="bg-[#11131B]">
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!lockedProfessionalName &&
                business.hasProfessionals &&
                business.professionals.length > 0 && (
                  <div>
                    <label
                      htmlFor="block-pro"
                      className="block text-xs font-medium text-zinc-300 mb-1.5"
                    >
                      {t.admin.blockProScopeLabel}
                    </label>
                    <select
                      id="block-pro"
                      value={blockPro}
                      onChange={(e) => setBlockPro(e.target.value)}
                      className="w-full min-h-[46px] rounded-xl bg-black/45 border border-white/12 px-3 text-sm text-white focus:outline-none focus:border-[var(--niche-accent)]"
                    >
                      <option value="" className="bg-[#11131B]">
                        {t.admin.blockAllTeam}
                      </option>
                      {business.professionals.map((pro) => (
                        <option key={pro.id} value={pro.name} className="bg-[#11131B]">
                          {pro.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

              <div className="space-y-2 pb-1">
                <label
                  htmlFor="block-reason"
                  className="block text-xs font-medium text-zinc-300"
                >
                  {t.admin.blockReasonLabel}
                </label>
                <input
                  id="block-reason"
                  type="text"
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder={t.admin.blockReasonPlaceholder}
                  className="w-full min-h-[46px] rounded-xl bg-black/45 border border-white/12 px-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent)]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {t.admin.blockReasonPresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBlockReason(preset)}
                      className={`min-h-[32px] px-2.5 rounded-lg text-xs border transition-colors ${
                        blockReason === preset
                          ? 'bg-[var(--niche-accent-soft-strong)] border-[var(--niche-accent-border)] text-[var(--niche-accent)] font-medium'
                          : 'bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Sticky Always-Visible Submit Footer (sits above floating nav bar via z-[70]) */}
        <div className="shrink-0 px-5 py-4 sm:px-6 border-t border-white/[0.09] bg-[#10121A]/95">
          {mode === 'manual' ? (
            <button
              type="submit"
              form="admin-manual-form"
              disabled={availableSlots.length === 0}
              className="w-full min-h-[52px] rounded-2xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Check className="h-4 w-4" />
              <span>{t.admin.manualSubmitBtn}</span>
            </button>
          ) : (
            <button
              type="submit"
              form="admin-block-form"
              className="w-full min-h-[52px] rounded-2xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
            >
              <Lock className="h-4 w-4" />
              <span>{t.admin.blockSubmitBtn}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
