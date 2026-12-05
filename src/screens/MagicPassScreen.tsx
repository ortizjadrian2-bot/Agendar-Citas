import { useEffect, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  RotateCcw,
  Scissors,
  ShieldCheck,
  User,
  XCircle,
} from 'lucide-react';
import { CountdownBombCard } from '../components/CountdownBombCard';
import { StatusLabel } from '../components/StatusLabel';
import { useApp } from '../context/AppContext';
import { PAYMENT_METHOD_LABELS } from '../i18n/translations';
import {
  calendarSignOut,
  createGoogleCalendarEvent,
  getCalendarAccessToken,
  googleCalendarSignIn,
  initCalendarAuth,
  type CreatedCalendarEvent,
} from '../services/googleCalendar';
import {
  buildPublicUrl,
  copyToClipboard,
  formatCurrency,
  formatDuration,
  formatHumanDate,
  formatShortDate,
  formatTimeRange,
} from '../utils/scheduling';

interface MagicPassScreenProps {
  token: string;
}

function GoogleLogoSvg({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.8.14-1.57.38-2.29V6.61H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.29 6.61l4 3.1c.94-2.84 3.59-4.95 6.71-4.95z"
      />
    </svg>
  );
}

export function MagicPassScreen({ token }: MagicPassScreenProps) {
  const { language, t, business, getAppointmentByToken, updateAppointmentStatus, navigate } =
    useApp();

  const appointment = getAppointmentByToken(token);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);

  // Google Calendar auth & event creation state
  const [googleUser, setGoogleUser] = useState<FirebaseUser | null>(null);
  const [hasCalendarToken, setHasCalendarToken] = useState<boolean>(() => Boolean(getCalendarAccessToken()));
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [confirmCalendarOpen, setConfirmCalendarOpen] = useState(false);
  const [isSavingCalendar, setIsSavingCalendar] = useState(false);
  const [savedCalendarEvent, setSavedCalendarEvent] = useState<CreatedCalendarEvent | null>(null);
  const [calendarError, setCalendarError] = useState<string | null>(null);

  useEffect(() => {
    setThumbFailed(false);
  }, [business.detailImage]);

  useEffect(() => {
    const unsubscribe = initCalendarAuth((user) => {
      setGoogleUser(user);
      setHasCalendarToken(Boolean(user && getCalendarAccessToken()));
    });
    return () => unsubscribe();
  }, []);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Reset saved state if appointment schedule changes (e.g. after reschedule)
  useEffect(() => {
    setSavedCalendarEvent(null);
    setCalendarError(null);
  }, [appointment?.token, appointment?.dateISO, appointment?.time, appointment?.endTime]);

  if (!appointment) {
    return (
      <main
        data-niche={business.niche}
        className="niche-canvas min-h-dvh px-4 pt-10 pb-28 flex items-center justify-center"
      >
        <div className="glass-surface rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          <h1 className="niche-display text-2xl font-semibold text-white">
            {t.magic.notFoundTitle}
          </h1>
          <p className="text-sm text-zinc-400">{t.magic.notFoundDesc}</p>
          <button
            type="button"
            onClick={() => navigate({ screen: 'booking', slug: business.slug })}
            className="w-full min-h-[52px] rounded-2xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-sm"
          >
            {t.magic.bookNewBtn}
          </button>
        </div>
      </main>
    );
  }

  const isCancelled = appointment.status === 'cancelada';
  const isFinished = appointment.status === 'completada' || appointment.status === 'no_show';
  const [apptYear, apptMonth, apptDay] = appointment.dateISO.split('-').map(Number);
  const [apptHour, apptMin] = appointment.time.split(':').map(Number);
  const appointmentStartMs = new Date(
    apptYear,
    (apptMonth || 1) - 1,
    apptDay || 1,
    apptHour || 0,
    apptMin || 0,
    0,
    0
  ).getTime();
  const msUntilStart = appointmentStartMs - nowMs;
  const lockWindowMs = Math.max(0, business.cancelLimitHours) * 60 * 60 * 1000;
  const isWithinLockWindow = !isCancelled && !isFinished && msUntilStart < lockWindowMs;

  const ownerWhatsappDigits = business.whatsapp.replace(/\D/g, '');
  const whatsappMessage = t.magic.contactWhatsappText(
    appointment.clientName,
    appointment.serviceName,
    formatShortDate(appointment.dateISO, language),
    appointment.time
  );
  const ownerWhatsappUrl = ownerWhatsappDigits
    ? `https://wa.me/${ownerWhatsappDigits}?text=${encodeURIComponent(whatsappMessage)}`
    : null;

  const calendarEventSummary = `${appointment.serviceName} · ${business.name}`;
  const magicPassPublicUrl = buildPublicUrl(`/cita/${appointment.token}`);

  const handleConfirmCancel = () => {
    if (isWithinLockWindow) {
      setConfirmCancelOpen(false);
      return;
    }
    updateAppointmentStatus(appointment.token, 'cancelada');
    setConfirmCancelOpen(false);
  };

  const handleCopyPassLink = async () => {
    await copyToClipboard(magicPassPublicUrl);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleGoogleConnectAndReview = async () => {
    setCalendarError(null);

    if (googleUser && getCalendarAccessToken()) {
      setConfirmCalendarOpen(true);
      return;
    }

    setIsConnectingGoogle(true);
    try {
      const { user } = await googleCalendarSignIn();
      setGoogleUser(user);
      setHasCalendarToken(true);
      // Open explicit confirmation dialog before writing to Google Calendar
      setConfirmCalendarOpen(true);
    } catch (err: unknown) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: string }).code) : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setCalendarError(t.magic.googleCalendar.errorPopupClosed);
      } else {
        setCalendarError(t.magic.googleCalendar.errorGeneric);
      }
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const handleConfirmSaveToGoogleCalendar = async () => {
    const accessToken = getCalendarAccessToken();
    if (!accessToken) {
      setConfirmCalendarOpen(false);
      setHasCalendarToken(false);
      setCalendarError(t.magic.googleCalendar.errorAuthExpired);
      return;
    }

    setIsSavingCalendar(true);
    setCalendarError(null);
    try {
      const created = await createGoogleCalendarEvent(accessToken, {
        summary: calendarEventSummary,
        location: business.address || business.name,
        description: t.magic.googleCalendar.eventDescription(
          business.name,
          appointment.serviceName,
          appointment.professionalName ?? null,
          business.whatsapp,
          magicPassPublicUrl
        ),
        dateISO: appointment.dateISO,
        startTime: appointment.time,
        endTime: appointment.endTime,
        timeZone: business.timezone,
      });
      setSavedCalendarEvent(created);
      setConfirmCalendarOpen(false);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : '';
      if (message === 'AUTH_EXPIRED') {
        setHasCalendarToken(false);
        setConfirmCalendarOpen(false);
        setCalendarError(t.magic.googleCalendar.errorAuthExpired);
      } else {
        setCalendarError(t.magic.googleCalendar.errorGeneric);
      }
    } finally {
      setIsSavingCalendar(false);
    }
  };

  const handleCalendarSignOut = async () => {
    await calendarSignOut();
    setGoogleUser(null);
    setHasCalendarToken(false);
    setCalendarError(null);
  };

  return (
    <main
      data-niche={business.niche}
      className="niche-canvas min-h-dvh px-4 pt-6 pb-28 sm:px-6 lg:py-12 flex flex-col justify-center"
    >
      <div className="mx-auto w-full max-w-4xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Primary Column: Always-visible Time-Bomb Countdown + Magic Pass Card */}
          <div className="lg:col-span-7 space-y-5">
            <CountdownBombCard
              dateISO={appointment.dateISO}
              startTime={appointment.time}
              endTime={appointment.endTime}
              status={appointment.status}
            />

            <section
              className={`glass-surface rounded-3xl overflow-hidden transition-colors duration-200 ${
                isCancelled ? 'border-rose-400/30 bg-rose-950/[0.14]' : ''
              }`}
            >
              {/* Header */}
              <div className="p-5 sm:p-7 space-y-4 border-b border-white/[0.08]">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-12 w-12 rounded-2xl overflow-hidden shrink-0 border border-white/12 bg-black/40">
                      {!thumbFailed ? (
                        <img
                          src={business.detailImage}
                          alt={business.name}
                          referrerPolicy="no-referrer"
                          onError={() => setThumbFailed(true)}
                          className={`h-full w-full object-cover ${isCancelled ? 'grayscale opacity-50' : ''}`}
                        />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center niche-display text-lg font-bold text-[var(--niche-accent)]">
                          {business.name.slice(0, 1)}
                        </div>
                      )}
                    </div>
                    <h1 className="niche-display text-xl sm:text-2xl font-semibold text-white truncate">
                      {business.name}
                    </h1>
                  </div>

                  <StatusLabel status={appointment.status} size="md" />
                </div>

                {/* Prominent Client Name */}
                <div className="pt-3 border-t border-white/[0.06]">
                  <div className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                    <User className="h-3.5 w-3.5 text-[var(--niche-accent)]" aria-hidden="true" />
                    <span>{t.magic.clientLabel}</span>
                  </div>
                  <div
                    className={`mt-0.5 niche-display text-2xl sm:text-3xl font-bold tracking-tight truncate ${
                      isCancelled ? 'text-zinc-400 line-through' : 'text-white'
                    }`}
                  >
                    {appointment.clientName}
                  </div>
                </div>
              </div>

              {/* Cancelled Alert Banner */}
              {isCancelled && (
                <div className="mx-5 sm:mx-7 mt-5 rounded-2xl bg-rose-500/12 border border-rose-400/25 p-4 flex items-start gap-3">
                  <XCircle className="h-5 w-5 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-rose-100">{t.magic.cancelledTitle}</p>
                    <p className="mt-0.5 text-xs text-rose-200/80 leading-relaxed">
                      {t.magic.cancelledDesc(business.name)}
                    </p>
                  </div>
                </div>
              )}

              {/* Main Schedule & Service Summary */}
              <div className="p-5 sm:p-7 space-y-6">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-zinc-400">{t.magic.reservedService}</div>
                      <h2
                        className={`mt-1 niche-display text-2xl font-semibold ${
                          isCancelled ? 'text-zinc-400 line-through' : 'text-white'
                        }`}
                      >
                        {appointment.serviceName}
                      </h2>
                    </div>
                    <div
                      className={`font-mono text-xl font-semibold tabular-nums ${
                        isCancelled ? 'text-zinc-500 line-through' : 'text-[var(--niche-accent)]'
                      }`}
                    >
                      {formatCurrency(appointment.price, language)}
                    </div>
                  </div>

                  {/* Highlighted Date & Time Row */}
                  <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-black/30 border border-white/[0.07] p-4">
                      <div className="flex items-center gap-2 text-xs text-zinc-400">
                        <Calendar
                          className="h-3.5 w-3.5 text-[var(--niche-accent)]"
                          aria-hidden="true"
                        />
                        <span>{t.magic.dateLabel}</span>
                      </div>
                      <div
                        className={`mt-1.5 text-base font-semibold capitalize ${
                          isCancelled ? 'text-zinc-500 line-through' : 'text-white'
                        }`}
                      >
                        {formatHumanDate(appointment.dateISO, language)}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-black/30 border border-white/[0.07] p-4">
                      <div className="flex items-center gap-2 text-xs text-zinc-400">
                        <Clock
                          className="h-3.5 w-3.5 text-[var(--niche-accent)]"
                          aria-hidden="true"
                        />
                        <span>{t.magic.timeLabel}</span>
                      </div>
                      <div
                        className={`mt-1.5 font-mono text-sm sm:text-base font-semibold tabular-nums ${
                          isCancelled ? 'text-zinc-500 line-through' : 'text-white'
                        }`}
                      >
                        {formatTimeRange(appointment.time, appointment.endTime)}{' '}
                        <span className="font-sans text-xs font-normal text-zinc-400">
                          · {formatDuration(appointment.durationMin, language)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {appointment.status === 'reagendada' && appointment.previousTime && (
                    <p className="mt-3 text-xs text-amber-200/90">
                      {t.magic.rescheduledFrom(
                        formatShortDate(appointment.previousDateISO || appointment.dateISO, language),
                        appointment.previousTime
                      )}
                    </p>
                  )}
                </div>

                {/* Payment & Location Details */}
                <div className="pt-5 border-t border-white/[0.08] space-y-2.5 text-sm">

                  {appointment.professionalName && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 text-zinc-400">
                        <Scissors className="h-4 w-4" aria-hidden="true" />
                        <span>{t.common.professional}</span>
                      </span>
                      <span className="font-medium text-zinc-200">
                        {appointment.professionalName}
                      </span>
                    </div>
                  )}

                  {appointment.paymentStatus !== 'none' &&
                    appointment.paidAmount &&
                    appointment.paymentMethod && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-2 text-zinc-400">
                          <ShieldCheck className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                          <span>{t.magic.paymentLabel}</span>
                        </span>
                        <span className="text-emerald-300 font-medium text-xs sm:text-sm text-right">
                          {appointment.paymentStatus === 'no_show_authorized'
                            ? t.admin.noShowAuthTag(
                                formatCurrency(appointment.paidAmount, language)
                              )
                            : t.admin.paidDepositTag(
                                formatCurrency(appointment.paidAmount, language)
                              )}{' '}
                          · {PAYMENT_METHOD_LABELS[language][appointment.paymentMethod]}
                        </span>
                      </div>
                    )}

                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-zinc-400">
                      <Phone className="h-4 w-4" aria-hidden="true" />
                      <span>{t.magic.whatsappLabel}</span>
                    </span>
                    <span className="font-mono text-zinc-200 tabular-nums">
                      {appointment.clientWhatsapp}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-zinc-400">
                      <MapPin className="h-4 w-4" aria-hidden="true" />
                      <span>{t.magic.locationLabel}</span>
                    </span>
                    <span className="text-zinc-200 text-right truncate max-w-[230px]">
                      {business.address}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Actions Column */}
          <aside className="lg:col-span-5 space-y-4">
            {/* Save to Google Calendar Card */}
            {!isCancelled && (
              <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-4 border-white/12">
                <div className="flex items-start gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-white/[0.07] border border-white/12 flex items-center justify-center shrink-0">
                    <CalendarPlus
                      className="h-5 w-5 text-[var(--niche-accent)]"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-white">
                      {t.magic.googleCalendar.cardTitle}
                    </h2>
                    <p className="mt-0.5 text-xs text-zinc-400 leading-relaxed">
                      {t.magic.googleCalendar.cardDesc}
                    </p>
                  </div>
                </div>

                {savedCalendarEvent ? (
                  <div className="rounded-2xl bg-emerald-500/12 border border-emerald-400/25 p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="h-5 w-5 text-emerald-300 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-semibold text-emerald-100">
                          {t.magic.googleCalendar.savedTitle}
                        </p>
                        <p className="mt-0.5 text-xs text-emerald-200/80 leading-relaxed">
                          {t.magic.googleCalendar.savedDesc}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <a
                        href={savedCalendarEvent.htmlLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-300/30 text-emerald-100 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                      >
                        <span>{t.magic.googleCalendar.openEventBtn}</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                ) : hasCalendarToken && googleUser ? (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCalendarError(null);
                        setConfirmCalendarOpen(true);
                      }}
                      className="w-full min-h-[52px] px-4 rounded-2xl bg-white hover:bg-zinc-100 text-[#1F1F1F] border border-[#DADCE0] font-semibold text-sm flex items-center justify-center gap-2.5 shadow-sm transition-all active:scale-[0.98]"
                    >
                      <GoogleLogoSvg className="h-5 w-5 shrink-0" />
                      <span>{t.magic.googleCalendar.saveBtn}</span>
                    </button>

                    <div className="flex items-center justify-between gap-2 px-1 text-xs text-zinc-400">
                      <span className="truncate">
                        {t.magic.googleCalendar.connectedAs}{' '}
                        <span className="text-zinc-200 font-medium">{googleUser.email}</span>
                      </span>
                      <button
                        type="button"
                        onClick={handleCalendarSignOut}
                        className="inline-flex items-center gap-1 text-zinc-400 hover:text-white shrink-0 py-1"
                      >
                        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.magic.googleCalendar.switchAccount}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isConnectingGoogle}
                    onClick={handleGoogleConnectAndReview}
                    className="w-full min-h-[52px] px-4 rounded-2xl bg-white hover:bg-zinc-100 disabled:opacity-70 text-[#1F1F1F] border border-[#DADCE0] font-semibold text-sm flex items-center justify-center gap-3 shadow-sm transition-all active:scale-[0.98]"
                  >
                    {isConnectingGoogle ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin text-[#4285F4]" aria-hidden="true" />
                        <span>{t.magic.googleCalendar.signingInBtn}</span>
                      </>
                    ) : (
                      <>
                        <GoogleLogoSvg className="h-5 w-5 shrink-0" />
                        <span>{t.magic.googleCalendar.signInBtn}</span>
                      </>
                    )}
                  </button>
                )}

                {calendarError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-rose-500/12 border border-rose-400/25 px-3.5 py-2.5 text-xs text-rose-200 leading-relaxed"
                  >
                    {calendarError}
                  </div>
                )}
              </div>
            )}

            <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-3.5">
              <div className="text-xs text-zinc-400">{t.magic.manageTitle}</div>

              {isCancelled ? (
                <>
                  <button
                    type="button"
                    onClick={() => navigate({ screen: 'booking', slug: business.slug })}
                    className="w-full min-h-[56px] rounded-2xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-base flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                  >
                    <Calendar className="h-5 w-5" />
                    <span>{t.magic.bookAnotherBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => updateAppointmentStatus(appointment.token, 'confirmada')}
                    className="w-full min-h-[48px] rounded-2xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-zinc-300 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>{t.magic.restoreDemoBtn}</span>
                  </button>
                </>
              ) : isFinished ? (
                <button
                  type="button"
                  onClick={() => navigate({ screen: 'booking', slug: business.slug })}
                  className="w-full min-h-[56px] rounded-2xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-base flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                >
                  <Calendar className="h-5 w-5" />
                  <span>{t.magic.bookAnotherBtn}</span>
                </button>
              ) : isWithinLockWindow ? (
                <>
                  <div className="rounded-2xl bg-amber-500/10 border border-amber-400/25 p-3.5 flex items-start gap-2.5">
                    <Lock className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-amber-200">
                        {t.magic.policyLockedTitle}
                      </div>
                      <p className="text-xs text-amber-100/80 leading-relaxed">
                        {t.magic.policyLockedDesc(business.name, business.cancelLimitHours)}
                      </p>
                    </div>
                  </div>

                  {ownerWhatsappUrl && (
                    <a
                      href={ownerWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[56px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-base flex items-center justify-center gap-2.5 transition-all active:scale-[0.98]"
                    >
                      <MessageCircle className="h-5 w-5" aria-hidden="true" />
                      <span>{t.magic.contactWhatsappBtn}</span>
                    </a>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="min-h-[46px] px-3 rounded-2xl bg-white/[0.04] border border-white/10 text-zinc-500 font-medium text-xs flex items-center justify-center gap-1.5 opacity-55 cursor-not-allowed"
                    >
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t.magic.rescheduleBtn}</span>
                    </button>

                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="min-h-[46px] px-3 rounded-2xl bg-white/[0.04] border border-white/10 text-zinc-500 font-medium text-xs flex items-center justify-center gap-1.5 opacity-55 cursor-not-allowed"
                    >
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t.magic.cancelBtn}</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      navigate({
                        screen: 'booking',
                        slug: business.slug,
                        rescheduleToken: appointment.token,
                      })
                    }
                    className="w-full min-h-[56px] rounded-2xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-base flex items-center justify-center gap-2.5 transition-all active:scale-[0.98]"
                  >
                    <RefreshCw className="h-5 w-5" />
                    <span>{t.magic.rescheduleBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmCancelOpen(true)}
                    className="w-full min-h-[56px] rounded-2xl bg-rose-500/12 hover:bg-rose-500/20 border border-rose-400/30 text-rose-200 font-semibold text-base flex items-center justify-center gap-2.5 transition-all active:scale-[0.98]"
                  >
                    <XCircle className="h-5 w-5" />
                    <span>{t.magic.cancelBtn}</span>
                  </button>
                </>
              )}

              {!isWithinLockWindow && (
                <p className="pt-2 text-xs text-zinc-400 leading-relaxed">
                  {t.magic.policyNotice(business.name, business.cancelLimitHours)}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleCopyPassLink}
              className="w-full min-h-[46px] px-4 rounded-2xl glass-surface hover:bg-white/[0.08] text-xs font-medium text-zinc-300 hover:text-white flex items-center justify-center gap-2 transition-colors"
            >
              {copiedUrl ? (
                <>
                  <Check className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                  <span className="text-emerald-200">{t.magic.sharePassCopied}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                  <span>{t.magic.sharePassBtn}</span>
                </>
              )}
            </button>
          </aside>
        </div>
      </div>

      {/* Mandatory Google Calendar Confirmation Dialog */}
      {confirmCalendarOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gcal-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSavingCalendar) {
              setConfirmCalendarOpen(false);
            }
          }}
        >
          <div className="w-full sm:max-w-md glass-surface-strong rounded-t-3xl sm:rounded-3xl p-6 pb-8 sm:pb-6 border-t sm:border border-white/15 shadow-2xl">
            <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mb-5 sm:hidden" />

            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-[#1F1F1F] shadow-sm">
                <GoogleLogoSvg className="h-6 w-6" />
              </div>
              <div>
                <h3
                  id="gcal-dialog-title"
                  className="font-display text-xl font-semibold text-white"
                >
                  {t.magic.googleCalendar.confirmTitle}
                </h3>
                <p className="mt-1 text-xs text-zinc-300 leading-relaxed">
                  {t.magic.googleCalendar.confirmSubtitle}
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-2xl bg-black/35 border border-white/[0.08] p-4 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-3">
                <span className="text-zinc-400 shrink-0">
                  {t.magic.googleCalendar.confirmEventLabel}
                </span>
                <span className="text-white font-semibold text-right">{calendarEventSummary}</span>
              </div>

              <div className="flex items-start justify-between gap-3">
                <span className="text-zinc-400 shrink-0">
                  {t.magic.googleCalendar.confirmDateTimeLabel}
                </span>
                <span className="text-zinc-100 font-medium text-right capitalize">
                  {formatShortDate(appointment.dateISO, language)} ·{' '}
                  <span className="font-mono tabular-nums">
                    {formatTimeRange(appointment.time, appointment.endTime)}
                  </span>
                </span>
              </div>

              {business.address && (
                <div className="flex items-start justify-between gap-3">
                  <span className="text-zinc-400 shrink-0">
                    {t.magic.googleCalendar.confirmLocationLabel}
                  </span>
                  <span className="text-zinc-200 text-right">{business.address}</span>
                </div>
              )}

              <div className="flex items-start justify-between gap-3">
                <span className="text-zinc-400 inline-flex items-center gap-1 shrink-0">
                  <Bell className="h-3.5 w-3.5 text-[var(--niche-accent)]" aria-hidden="true" />
                  <span>{t.magic.googleCalendar.confirmRemindersLabel}</span>
                </span>
                <span className="text-zinc-200 text-right">
                  {t.magic.googleCalendar.confirmRemindersValue}
                </span>
              </div>

              {googleUser?.email && (
                <div className="pt-2 border-t border-white/[0.08] flex items-start justify-between gap-3">
                  <span className="text-zinc-400 shrink-0">
                    {t.magic.googleCalendar.confirmAccountLabel}
                  </span>
                  <span className="text-zinc-200 font-medium truncate text-right">
                    {googleUser.email}
                  </span>
                </div>
              )}
            </div>

            {calendarError && (
              <div
                role="alert"
                className="mt-4 rounded-xl bg-rose-500/12 border border-rose-400/25 px-3.5 py-2.5 text-xs text-rose-200"
              >
                {calendarError}
              </div>
            )}

            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                disabled={isSavingCalendar}
                onClick={handleConfirmSaveToGoogleCalendar}
                className="w-full min-h-[52px] rounded-2xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] disabled:opacity-70 text-[var(--niche-accent-fg)] font-semibold text-base flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
              >
                {isSavingCalendar ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                    <span>{t.magic.googleCalendar.savingBtn}</span>
                  </>
                ) : (
                  <>
                    <CalendarPlus className="h-5 w-5" aria-hidden="true" />
                    <span>{t.magic.googleCalendar.confirmBtn}</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={isSavingCalendar}
                onClick={() => setConfirmCalendarOpen(false)}
                className="w-full min-h-[50px] rounded-2xl bg-white/[0.07] hover:bg-white/[0.12] disabled:opacity-50 text-zinc-200 font-medium text-sm transition-colors"
              >
                {t.magic.googleCalendar.cancelBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Confirmation Dialog */}
      {confirmCancelOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmCancelOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md glass-surface-strong rounded-t-3xl sm:rounded-3xl p-6 pb-8 sm:pb-6 border-t sm:border border-white/15 shadow-2xl">
            <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mb-5 sm:hidden" />

            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 border border-rose-400/25 text-rose-300">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3
                  id="cancel-dialog-title"
                  className="font-display text-xl font-semibold text-white"
                >
                  {t.magic.dialogTitle}
                </h3>
                <p className="mt-1.5 text-sm text-zinc-300 leading-relaxed">
                  {t.magic.dialogDesc(
                    formatShortDate(appointment.dateISO, language),
                    formatTimeRange(appointment.time, appointment.endTime),
                    appointment.serviceName
                  )}
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="w-full min-h-[52px] rounded-2xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-base transition-colors active:scale-[0.98]"
              >
                {t.magic.dialogConfirmBtn}
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancelOpen(false)}
                className="w-full min-h-[50px] rounded-2xl bg-white/[0.07] hover:bg-white/[0.12] text-zinc-200 font-medium text-sm transition-colors"
              >
                {t.magic.dialogKeepBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
