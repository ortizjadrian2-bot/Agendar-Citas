import { useEffect, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  User,
  XCircle,
} from 'lucide-react';
import { ChatThreadView } from '../components/ChatThreadView';
import { CountdownBombCard } from '../components/CountdownBombCard';
import { NicheGlyphIcon } from '../components/NicheAtmosphereEffects';
import { ProductMediaReel } from '../components/ProductMediaReel';
import { StatusLabel } from '../components/StatusLabel';
import { getNicheConfig } from '../config/niches';
import { useApp } from '../context/AppContext';
import { PAYMENT_METHOD_LABELS } from '../i18n/translations';
import { buildClientThreadId, subscribeChatThread } from '../services/chatService';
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
  const {
    language,
    t,
    business,
    getAppointmentByToken,
    updateAppointmentStatus,
    addReservedProductToAppointment,
    removeReservedProductFromAppointment,
    navigate,
  } = useApp();

  const nicheCfg = getNicheConfig(business.niche);
  const nicheVoice = nicheCfg.copy[language];
  const isLight = nicheCfg.themeMode === 'light';
  const isPt = language === 'pt-BR';

  const appointment = getAppointmentByToken(token);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [justAddedProductId, setJustAddedProductId] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadFromOwner, setUnreadFromOwner] = useState(0);

  // Google Calendar auth & event creation state
  const [googleUser, setGoogleUser] = useState<FirebaseUser | null>(null);
  const [hasCalendarToken, setHasCalendarToken] = useState<boolean>(() => Boolean(getCalendarAccessToken()));
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [confirmCalendarOpen, setConfirmCalendarOpen] = useState(false);
  const [isSavingCalendar, setIsSavingCalendar] = useState(false);
  const [savedCalendarEvent, setSavedCalendarEvent] = useState<CreatedCalendarEvent | null>(null);
  const [calendarError, setCalendarError] = useState<string | null>(null);

  useEffect(() => {
    if (!appointment?.token) return;
    const threadId = buildClientThreadId(appointment.token);
    return subscribeChatThread(threadId, (th) => {
      const unread = th?.unreadByClient ?? 0;
      setUnreadFromOwner(unread);
      if (unread > 0) setChatOpen(true);
    });
  }, [appointment?.token]);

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
        <div className="niche-surface niche-card-radius p-8 max-w-md w-full text-center space-y-4">
          <h1 className="niche-display text-2xl font-semibold text-[var(--niche-text)]">
            {t.magic.notFoundTitle}
          </h1>
          <p className="text-sm text-[var(--niche-text-muted)]">{t.magic.notFoundDesc}</p>
          <button
            type="button"
            onClick={() => navigate({ screen: 'booking', slug: business.slug })}
            className="w-full min-h-[52px] niche-btn-radius bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-sm cursor-pointer"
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

  const availableProducts = business.hasProducts
    ? (business.products ?? []).filter((p) => p.active && p.stock > 0)
    : [];
  const reservedProducts = appointment.reservedProducts ?? [];
  const reservedProductsTotal =
    appointment.productsTotal ??
    reservedProducts.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const handleAddProductToPass = (productId: string) => {
    const prod = availableProducts.find((p) => p.id === productId);
    if (!prod) return;
    const ok = addReservedProductToAppointment(appointment.token, prod, 1);
    if (ok) {
      setJustAddedProductId(productId);
      window.setTimeout(() => setJustAddedProductId(null), 1600);
    }
  };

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
              className={`niche-surface niche-card-radius overflow-hidden transition-colors duration-200 ${
                isCancelled
                  ? isLight
                    ? 'border-rose-200 bg-rose-50/40'
                    : 'border-rose-400/30 bg-rose-950/[0.14]'
                  : ''
              }`}
            >
              {/* Niche Signature Top Accent Hairline */}
              <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[var(--niche-accent)]/70 to-transparent" />

              {/* Header */}
              <div className="p-5 sm:p-7 space-y-4 border-b border-[var(--niche-border)]">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-12 w-12 niche-inner-radius overflow-hidden shrink-0 border border-[var(--niche-border-strong)] bg-[var(--niche-surface-subtle)]">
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
                    <div className="min-w-0">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--niche-accent)]">
                        <NicheGlyphIcon niche={business.niche} className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{nicheVoice.passHeaderTag}</span>
                      </div>
                      <h1 className="niche-display text-xl sm:text-2xl font-semibold text-[var(--niche-text)] truncate">
                        {business.name}
                      </h1>
                    </div>
                  </div>

                  <StatusLabel status={appointment.status} size="md" themeMode={nicheCfg.themeMode} />
                </div>

                {/* Prominent Client Name */}
                <div className="pt-3 border-t border-[var(--niche-border)]">
                  <div className="inline-flex items-center gap-1.5 text-xs text-[var(--niche-text-muted)]">
                    <User className="h-3.5 w-3.5 text-[var(--niche-accent)]" aria-hidden="true" />
                    <span>{t.magic.clientLabel}</span>
                  </div>
                  <div
                    className={`mt-0.5 niche-display text-2xl sm:text-3xl font-bold tracking-tight truncate ${
                      isCancelled
                        ? 'text-[var(--niche-text-muted)] line-through'
                        : 'text-[var(--niche-text)]'
                    }`}
                  >
                    {appointment.clientName}
                  </div>
                </div>
              </div>

              {/* Cancelled Alert Banner */}
              {isCancelled && (
                <div
                  className={`mx-5 sm:mx-7 mt-5 niche-inner-radius border p-4 flex items-start gap-3 ${
                    isLight
                      ? 'bg-rose-50 border-rose-200'
                      : 'bg-rose-500/12 border-rose-400/25'
                  }`}
                >
                  <XCircle
                    className={`h-5 w-5 shrink-0 mt-0.5 ${
                      isLight ? 'text-rose-600' : 'text-rose-300'
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <p
                      className={`text-sm font-semibold ${
                        isLight ? 'text-rose-900' : 'text-rose-100'
                      }`}
                    >
                      {t.magic.cancelledTitle}
                    </p>
                    <p
                      className={`mt-0.5 text-xs leading-relaxed ${
                        isLight ? 'text-rose-700' : 'text-rose-200/80'
                      }`}
                    >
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
                      <div className="text-xs text-[var(--niche-text-muted)]">
                        {t.magic.reservedService}
                      </div>
                      <h2
                        className={`mt-1 niche-display text-2xl font-semibold ${
                          isCancelled
                            ? 'text-[var(--niche-text-muted)] line-through'
                            : 'text-[var(--niche-text)]'
                        }`}
                      >
                        {appointment.serviceName}
                      </h2>
                    </div>
                    <div
                      className={`font-mono text-xl font-semibold tabular-nums ${
                        isCancelled
                          ? 'text-[var(--niche-text-muted)] line-through'
                          : 'text-[var(--niche-accent)]'
                      }`}
                    >
                      {formatCurrency(appointment.price, language)}
                    </div>
                  </div>

                  {/* Highlighted Date & Time Row */}
                  <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="niche-subcard niche-inner-radius p-4">
                      <div className="flex items-center gap-2 text-xs text-[var(--niche-text-muted)]">
                        <Calendar
                          className="h-3.5 w-3.5 text-[var(--niche-accent)]"
                          aria-hidden="true"
                        />
                        <span>{t.magic.dateLabel}</span>
                      </div>
                      <div
                        className={`mt-1.5 text-base font-semibold capitalize ${
                          isCancelled
                            ? 'text-[var(--niche-text-muted)] line-through'
                            : 'text-[var(--niche-text)]'
                        }`}
                      >
                        {formatHumanDate(appointment.dateISO, language)}
                      </div>
                    </div>

                    <div className="niche-subcard niche-inner-radius p-4">
                      <div className="flex items-center gap-2 text-xs text-[var(--niche-text-muted)]">
                        <Clock
                          className="h-3.5 w-3.5 text-[var(--niche-accent)]"
                          aria-hidden="true"
                        />
                        <span>{t.magic.timeLabel}</span>
                      </div>
                      <div
                        className={`mt-1.5 font-mono text-sm sm:text-base font-semibold tabular-nums ${
                          isCancelled
                            ? 'text-[var(--niche-text-muted)] line-through'
                            : 'text-[var(--niche-text)]'
                        }`}
                      >
                        {formatTimeRange(appointment.time, appointment.endTime)}{' '}
                        <span className="font-sans text-xs font-normal text-[var(--niche-text-muted)]">
                          · {formatDuration(appointment.durationMin, language)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {appointment.status === 'reagendada' && appointment.previousTime && (
                    <p
                      className={`mt-3 text-xs ${
                        isLight ? 'text-amber-700' : 'text-amber-200/90'
                      }`}
                    >
                      {t.magic.rescheduledFrom(
                        formatShortDate(appointment.previousDateISO || appointment.dateISO, language),
                        appointment.previousTime
                      )}
                    </p>
                  )}
                </div>

                {/* Payment & Location Details */}
                <div className="pt-5 border-t border-[var(--niche-border)] space-y-2.5 text-sm">
                  {appointment.professionalName && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 text-[var(--niche-text-muted)]">
                        <NicheGlyphIcon
                          niche={business.niche}
                          className="h-4 w-4 text-[var(--niche-accent)]"
                        />
                        <span>{nicheVoice.professionalRoleLabel}</span>
                      </span>
                      <span className="font-medium text-[var(--niche-text)]">
                        {appointment.professionalName}
                      </span>
                    </div>
                  )}

                  {appointment.paymentStatus !== 'none' &&
                    appointment.paidAmount &&
                    appointment.paymentMethod && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-2 text-[var(--niche-text-muted)]">
                          <ShieldCheck
                            className={`h-4 w-4 ${
                              appointment.paymentStatus === 'pending_review'
                                ? isLight
                                  ? 'text-amber-600'
                                  : 'text-amber-300'
                                : isLight
                                  ? 'text-emerald-600'
                                  : 'text-emerald-300'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{t.magic.paymentLabel}</span>
                        </span>
                        <span
                          className={`font-medium text-xs sm:text-sm text-right ${
                            appointment.paymentStatus === 'pending_review'
                              ? isLight
                                ? 'text-amber-800'
                                : 'text-amber-300'
                              : isLight
                                ? 'text-emerald-800'
                                : 'text-emerald-300'
                          }`}
                        >
                          {appointment.paymentStatus === 'pending_review'
                            ? t.booking.confirmed.pendingBadge(
                                formatCurrency(appointment.paidAmount, language),
                                PAYMENT_METHOD_LABELS[language][appointment.paymentMethod]
                              )
                            : `${t.admin.paidDepositTag(
                                formatCurrency(appointment.paidAmount, language)
                              )} · ${PAYMENT_METHOD_LABELS[language][appointment.paymentMethod]}`}
                        </span>
                      </div>
                    )}

                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-[var(--niche-text-muted)]">
                      <Phone className="h-4 w-4" aria-hidden="true" />
                      <span>{t.magic.whatsappLabel}</span>
                    </span>
                    <span className="font-mono text-[var(--niche-text)] tabular-nums">
                      {appointment.clientWhatsapp}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-[var(--niche-text-muted)]">
                      <MapPin className="h-4 w-4" aria-hidden="true" />
                      <span>{t.magic.locationLabel}</span>
                    </span>
                    <span className="text-[var(--niche-text)] text-right truncate max-w-[230px]">
                      {business.address}
                    </span>
                  </div>
                </div>

                {/* Reserved Products to Pick Up at Appointment */}
                {reservedProducts.length > 0 && (
                  <div className="pt-5 border-t border-[var(--niche-border)] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--niche-accent)]">
                        <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {isPt
                            ? 'Produtos reservados para retirar na visita'
                            : 'Productos apartados para recoger en tu cita'}
                        </span>
                      </span>
                      <span className="font-mono text-sm font-semibold text-[var(--niche-accent)] tabular-nums">
                        {formatCurrency(reservedProductsTotal, language)}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {reservedProducts.map((rp) => (
                        <div
                          key={rp.productId}
                          className="niche-subcard niche-inner-radius p-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {rp.image ? (
                              <img
                                src={rp.image}
                                alt={rp.name}
                                className="h-10 w-13 rounded-lg object-cover shrink-0 border border-[var(--niche-border)]"
                              />
                            ) : (
                              <div className="h-10 w-10 rounded-lg bg-[var(--niche-accent-soft)] flex items-center justify-center shrink-0">
                                <Package className="h-4 w-4 text-[var(--niche-accent)]" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[var(--niche-text)] truncate">
                                {rp.quantity}× {rp.name}
                              </div>
                              <div className="font-mono text-[11px] text-[var(--niche-text-muted)] tabular-nums">
                                {formatCurrency(rp.price * rp.quantity, language)}
                              </div>
                            </div>
                          </div>

                          {!isCancelled && !isFinished && (
                            <button
                              type="button"
                              onClick={() =>
                                removeReservedProductFromAppointment(
                                  appointment.token,
                                  rp.productId
                                )
                              }
                              aria-label={isPt ? `Remover ${rp.name}` : `Quitar ${rp.name}`}
                              className="h-8 w-8 rounded-lg hover:bg-rose-500/15 text-[var(--niche-text-muted)] hover:text-rose-400 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    <p className="text-[11px] text-[var(--niche-text-muted)]">
                      {isPt
                        ? 'Você paga os produtos ao retirar durante seu atendimento.'
                        : 'Pagas tus productos al recogerlos en el local.'}
                    </p>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Actions Column */}
          <aside className="lg:col-span-5 space-y-4">
            {/* Save to Google Calendar Card */}
            {!isCancelled && (
              <div className="niche-surface niche-card-radius p-5 sm:p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="h-11 w-11 niche-inner-radius bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] flex items-center justify-center shrink-0">
                    <CalendarPlus
                      className="h-5 w-5 text-[var(--niche-accent)]"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-[var(--niche-text)]">
                      {t.magic.googleCalendar.cardTitle}
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--niche-text-muted)] leading-relaxed">
                      {t.magic.googleCalendar.cardDesc}
                    </p>
                  </div>
                </div>

                {savedCalendarEvent ? (
                  <div
                    className={`niche-inner-radius border p-4 space-y-3 ${
                      isLight
                        ? 'bg-emerald-50 border-emerald-200'
                        : 'bg-emerald-500/12 border-emerald-400/25'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2
                        className={`h-5 w-5 shrink-0 mt-0.5 ${
                          isLight ? 'text-emerald-600' : 'text-emerald-300'
                        }`}
                        aria-hidden="true"
                      />
                      <div>
                        <p
                          className={`text-sm font-semibold ${
                            isLight ? 'text-emerald-900' : 'text-emerald-100'
                          }`}
                        >
                          {t.magic.googleCalendar.savedTitle}
                        </p>
                        <p
                          className={`mt-0.5 text-xs leading-relaxed ${
                            isLight ? 'text-emerald-700' : 'text-emerald-200/80'
                          }`}
                        >
                          {t.magic.googleCalendar.savedDesc}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <a
                        href={savedCalendarEvent.htmlLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`flex-1 min-h-[44px] px-4 niche-btn-radius border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                          isLight
                            ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-600 text-white'
                            : 'bg-emerald-400/20 hover:bg-emerald-400/30 border-emerald-300/30 text-emerald-100'
                        }`}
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
                      className="w-full min-h-[52px] px-4 niche-btn-radius bg-white hover:bg-zinc-50 text-[#1F1F1F] border border-[#DADCE0] font-semibold text-sm flex items-center justify-center gap-2.5 shadow-sm transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <GoogleLogoSvg className="h-5 w-5 shrink-0" />
                      <span>{t.magic.googleCalendar.saveBtn}</span>
                    </button>

                    <div className="flex items-center justify-between gap-2 px-1 text-xs text-[var(--niche-text-muted)]">
                      <span className="truncate">
                        {t.magic.googleCalendar.connectedAs}{' '}
                        <span className="text-[var(--niche-text)] font-medium">
                          {googleUser.email}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={handleCalendarSignOut}
                        className="inline-flex items-center gap-1 text-[var(--niche-text-muted)] hover:text-[var(--niche-text)] shrink-0 py-1 cursor-pointer"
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
                    className="w-full min-h-[52px] px-4 niche-btn-radius bg-white hover:bg-zinc-50 disabled:opacity-70 text-[#1F1F1F] border border-[#DADCE0] font-semibold text-sm flex items-center justify-center gap-3 shadow-sm transition-all active:scale-[0.98] cursor-pointer"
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
                    className={`niche-inner-radius border px-3.5 py-2.5 text-xs leading-relaxed ${
                      isLight
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-rose-500/12 border-rose-400/25 text-rose-200'
                    }`}
                  >
                    {calendarError}
                  </div>
                )}
              </div>
            )}

            {/* Optional Add-On Product Picker on Magic Link */}
            {!isCancelled && !isFinished && availableProducts.length > 0 && (
              <div className="niche-surface niche-card-radius overflow-hidden">
                <button
                  type="button"
                  onClick={() => setProductPickerOpen((v) => !v)}
                  className="w-full p-5 flex items-center justify-between gap-3 text-left hover:bg-[var(--niche-surface-hover)] transition-colors cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="h-10 w-10 niche-inner-radius bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] flex items-center justify-center shrink-0">
                      <ShoppingBag
                        className="h-4 w-4 text-[var(--niche-accent)]"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-[var(--niche-text)]">
                        {isPt
                          ? 'Reservar produto para minha visita'
                          : 'Apartar un producto para mi cita'}
                      </h2>
                      <p className="mt-0.5 text-xs text-[var(--niche-text-muted)]">
                        {isPt
                          ? `${availableProducts.length} disponível(is) · Retire no local`
                          : `${availableProducts.length} disponible(s) · Recoge en el local`}
                      </p>
                    </div>
                  </div>
                  {productPickerOpen ? (
                    <ChevronUp className="h-4 w-4 text-[var(--niche-text-muted)] shrink-0" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[var(--niche-text-muted)] shrink-0" />
                  )}
                </button>

                {productPickerOpen && (
                  <div className="px-5 pb-5 pt-1 border-t border-[var(--niche-border)] grid grid-cols-2 gap-3">
                    {availableProducts.map((prod) => {
                      const wasJustAdded = justAddedProductId === prod.id;
                      return (
                        <div
                          key={prod.id}
                          className="niche-subcard niche-inner-radius overflow-hidden flex flex-col"
                        >
                          <div className="aspect-[4/3] w-full bg-[#14161e] overflow-hidden">
                            <ProductMediaReel
                              image={prod.image}
                              images={prod.images}
                              intervalMs={prod.reelIntervalMs}
                              alt={prod.name}
                              compact
                              fallback={
                                <div className="h-full w-full flex items-center justify-center bg-[var(--niche-accent-soft)]">
                                  <Package className="h-6 w-6 text-[var(--niche-accent)] opacity-75" />
                                </div>
                              }
                            />
                          </div>
                          <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                            <div>
                              <div className="text-xs font-semibold text-[var(--niche-text)] line-clamp-2 leading-snug">
                                {prod.name}
                              </div>
                              <div className="mt-1 flex items-center justify-between gap-1 text-[11px] tabular-nums">
                                <span className="font-mono font-semibold text-[var(--niche-accent)]">
                                  {formatCurrency(prod.price, language)}
                                </span>
                                <span className="text-[var(--niche-text-muted)]">
                                  {prod.stock <= 3
                                    ? isPt
                                      ? `Restam ${prod.stock}`
                                      : `Quedan ${prod.stock}`
                                    : isPt
                                      ? 'Em estoque'
                                      : 'Disponible'}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAddProductToPass(prod.id)}
                              className={`w-full min-h-[34px] px-2 niche-slot-radius text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                                wasJustAdded
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)]'
                              }`}
                            >
                              {wasJustAdded ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  <span>{isPt ? 'Reservado' : 'Apartado'}</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3.5 w-3.5" />
                                  <span>{isPt ? 'Reservar' : 'Apartar'}</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Direct In-App Ecosystem Chat with Business Owner */}
            <div className="niche-surface niche-card-radius overflow-hidden">
              <button
                type="button"
                onClick={() => setChatOpen((v) => !v)}
                className="w-full p-5 flex items-center justify-between gap-3 text-left hover:bg-[var(--niche-surface-hover)] transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="h-10 w-10 niche-inner-radius bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] flex items-center justify-center shrink-0">
                    <MessageCircle
                      className="h-4 w-4 text-[var(--niche-accent)]"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-semibold text-[var(--niche-text)] truncate">
                        {isPt
                          ? `Chat direto com ${business.name}`
                          : `Chat directo con ${business.name}`}
                      </h2>
                      {unreadFromOwner > 0 && (
                        <span className="font-mono text-xs font-bold text-[var(--niche-accent)] tabular-nums shrink-0">
                          ({unreadFromOwner})
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--niche-text-muted)]">
                      {isPt
                        ? 'Fale pelo sistema em tempo real sem depender do WhatsApp'
                        : 'Escribe en tiempo real aquí mismo sin depender de WhatsApp'}
                    </p>
                  </div>
                </div>
                {chatOpen ? (
                  <ChevronUp className="h-4 w-4 text-[var(--niche-text-muted)] shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[var(--niche-text-muted)] shrink-0" />
                )}
              </button>

              {chatOpen && (
                <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-[var(--niche-border)]">
                  <ChatThreadView
                    threadId={buildClientThreadId(appointment.token)}
                    channel="owner_client"
                    businessId={business.id}
                    businessSlug={business.slug}
                    businessName={business.name}
                    appointmentToken={appointment.token}
                    clientName={appointment.clientName}
                    clientWhatsapp={appointment.clientWhatsapp}
                    currentRole="client"
                    currentSenderName={appointment.clientName}
                    language={language}
                    surfaceTheme="niche"
                    isLight={isLight}
                    compactHeight
                    quickReplies={
                      isPt
                        ? [
                            { id: 'way', label: 'Estou chegando!', text: 'Olá! Já estou a caminho do local.' },
                            { id: 'late', label: 'Atraso 5 min', text: 'Olá! Vou chegar uns 5 minutinhos atrasado, tudo bem?' },
                            { id: 'question', label: 'Dúvida', text: 'Olá! Tenho uma dúvida rápida sobre o meu atendimento.' },
                          ]
                        : [
                            { id: 'way', label: '¡Ya voy en camino!', text: '¡Hola! Ya voy en camino al local.' },
                            { id: 'late', label: 'Llego 5 min tarde', text: 'Hola, llegaré unos 5 minutos tarde, ¿todo bien?' },
                            { id: 'question', label: 'Tengo una duda', text: 'Hola, tengo una consulta rápida sobre mi cita.' },
                          ]
                    }
                    emptyTitle={
                      isPt
                        ? `Envie uma mensagem para ${business.name}`
                        : `Envía un mensaje a ${business.name}`
                    }
                    emptyDescription={
                      isPt
                        ? 'O dono recebe na hora no painel dele e responde diretamente aqui.'
                        : 'El dueño lo recibe al instante en su panel y te responde aquí mismo.'
                    }
                    placeholder={
                      isPt
                        ? `Escreva para ${business.name}...`
                        : `Escribe a ${business.name}...`
                    }
                  />
                </div>
              )}
            </div>

            <div className="niche-surface niche-card-radius p-5 sm:p-6 space-y-3.5">
              <div className="text-xs text-[var(--niche-text-muted)]">{t.magic.manageTitle}</div>

              {isCancelled ? (
                <>
                  <button
                    type="button"
                    onClick={() => navigate({ screen: 'booking', slug: business.slug })}
                    className="niche-cta-btn w-full min-h-[56px] niche-btn-radius bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-base flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <Calendar className="h-5 w-5" />
                    <span>{t.magic.bookAnotherBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => updateAppointmentStatus(appointment.token, 'confirmada')}
                    className="w-full min-h-[48px] niche-btn-radius bg-[var(--niche-surface-subtle)] hover:bg-[var(--niche-surface-hover)] border border-[var(--niche-border-strong)] text-[var(--niche-text-secondary)] text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>{t.magic.restoreDemoBtn}</span>
                  </button>
                </>
              ) : isFinished ? (
                <button
                  type="button"
                  onClick={() => navigate({ screen: 'booking', slug: business.slug })}
                  className="niche-cta-btn w-full min-h-[56px] niche-btn-radius bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-base flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                >
                  <Calendar className="h-5 w-5" />
                  <span>{t.magic.bookAnotherBtn}</span>
                </button>
              ) : isWithinLockWindow ? (
                <>
                  <div
                    className={`niche-inner-radius border p-3.5 flex items-start gap-2.5 ${
                      isLight
                        ? 'bg-amber-50 border-amber-200'
                        : 'bg-amber-500/10 border-amber-400/25'
                    }`}
                  >
                    <Lock
                      className={`h-4 w-4 shrink-0 mt-0.5 ${
                        isLight ? 'text-amber-700' : 'text-amber-300'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <div
                        className={`text-xs font-semibold ${
                          isLight ? 'text-amber-900' : 'text-amber-200'
                        }`}
                      >
                        {t.magic.policyLockedTitle}
                      </div>
                      <p
                        className={`text-xs leading-relaxed ${
                          isLight ? 'text-amber-800' : 'text-amber-100/80'
                        }`}
                      >
                        {t.magic.policyLockedDesc(business.name, business.cancelLimitHours)}
                      </p>
                    </div>
                  </div>

                  {ownerWhatsappUrl && (
                    <a
                      href={ownerWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[56px] niche-btn-radius bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-base flex items-center justify-center gap-2.5 transition-all active:scale-[0.98]"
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
                      className="min-h-[46px] px-3 niche-btn-radius bg-[var(--niche-surface-subtle)] border border-[var(--niche-border)] text-[var(--niche-text-muted)] font-medium text-xs flex items-center justify-center gap-1.5 opacity-55 cursor-not-allowed"
                    >
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t.magic.rescheduleBtn}</span>
                    </button>

                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="min-h-[46px] px-3 niche-btn-radius bg-[var(--niche-surface-subtle)] border border-[var(--niche-border)] text-[var(--niche-text-muted)] font-medium text-xs flex items-center justify-center gap-1.5 opacity-55 cursor-not-allowed"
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
                    className="niche-cta-btn w-full min-h-[56px] niche-btn-radius bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-base flex items-center justify-center gap-2.5 transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <RefreshCw className="h-5 w-5" />
                    <span>{t.magic.rescheduleBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmCancelOpen(true)}
                    className={`w-full min-h-[56px] niche-btn-radius border font-semibold text-base flex items-center justify-center gap-2.5 transition-all active:scale-[0.98] cursor-pointer ${
                      isLight
                        ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-800'
                        : 'bg-rose-500/12 hover:bg-rose-500/20 border-rose-400/30 text-rose-200'
                    }`}
                  >
                    <XCircle className="h-5 w-5" />
                    <span>{t.magic.cancelBtn}</span>
                  </button>
                </>
              )}

              {!isWithinLockWindow && (
                <p className="pt-2 text-xs text-[var(--niche-text-muted)] leading-relaxed">
                  {t.magic.policyNotice(business.name, business.cancelLimitHours)}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleCopyPassLink}
              className="w-full min-h-[46px] px-4 niche-btn-radius niche-surface hover:bg-[var(--niche-surface-hover)] text-xs font-medium text-[var(--niche-text-secondary)] hover:text-[var(--niche-text)] flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {copiedUrl ? (
                <>
                  <Check
                    className={`h-4 w-4 ${isLight ? 'text-emerald-600' : 'text-emerald-300'}`}
                    aria-hidden="true"
                  />
                  <span className={isLight ? 'text-emerald-800' : 'text-emerald-200'}>
                    {t.magic.sharePassCopied}
                  </span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-[var(--niche-text-muted)]" aria-hidden="true" />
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gcal-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSavingCalendar) {
              setConfirmCalendarOpen(false);
            }
          }}
        >
          <div className="w-full sm:max-w-md niche-surface-strong rounded-t-3xl sm:niche-card-radius p-6 pb-8 sm:pb-6 shadow-2xl">
            <div className="w-10 h-1 bg-[var(--niche-border-strong)] rounded-full mx-auto mb-5 sm:hidden" />

            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center niche-inner-radius bg-white text-[#1F1F1F] border border-black/10 shadow-sm">
                <GoogleLogoSvg className="h-6 w-6" />
              </div>
              <div>
                <h3
                  id="gcal-dialog-title"
                  className="niche-display text-xl font-semibold text-[var(--niche-text)]"
                >
                  {t.magic.googleCalendar.confirmTitle}
                </h3>
                <p className="mt-1 text-xs text-[var(--niche-text-secondary)] leading-relaxed">
                  {t.magic.googleCalendar.confirmSubtitle}
                </p>
              </div>
            </div>

            <div className="mt-5 niche-subcard niche-inner-radius p-4 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-3">
                <span className="text-[var(--niche-text-muted)] shrink-0">
                  {t.magic.googleCalendar.confirmEventLabel}
                </span>
                <span className="text-[var(--niche-text)] font-semibold text-right">
                  {calendarEventSummary}
                </span>
              </div>

              <div className="flex items-start justify-between gap-3">
                <span className="text-[var(--niche-text-muted)] shrink-0">
                  {t.magic.googleCalendar.confirmDateTimeLabel}
                </span>
                <span className="text-[var(--niche-text)] font-medium text-right capitalize">
                  {formatShortDate(appointment.dateISO, language)} ·{' '}
                  <span className="font-mono tabular-nums">
                    {formatTimeRange(appointment.time, appointment.endTime)}
                  </span>
                </span>
              </div>

              {business.address && (
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[var(--niche-text-muted)] shrink-0">
                    {t.magic.googleCalendar.confirmLocationLabel}
                  </span>
                  <span className="text-[var(--niche-text-secondary)] text-right">
                    {business.address}
                  </span>
                </div>
              )}

              <div className="flex items-start justify-between gap-3">
                <span className="text-[var(--niche-text-muted)] inline-flex items-center gap-1 shrink-0">
                  <Bell className="h-3.5 w-3.5 text-[var(--niche-accent)]" aria-hidden="true" />
                  <span>{t.magic.googleCalendar.confirmRemindersLabel}</span>
                </span>
                <span className="text-[var(--niche-text-secondary)] text-right">
                  {t.magic.googleCalendar.confirmRemindersValue}
                </span>
              </div>

              {googleUser?.email && (
                <div className="pt-2 border-t border-[var(--niche-border)] flex items-start justify-between gap-3">
                  <span className="text-[var(--niche-text-muted)] shrink-0">
                    {t.magic.googleCalendar.confirmAccountLabel}
                  </span>
                  <span className="text-[var(--niche-text)] font-medium truncate text-right">
                    {googleUser.email}
                  </span>
                </div>
              )}
            </div>

            {calendarError && (
              <div
                role="alert"
                className={`mt-4 niche-inner-radius border px-3.5 py-2.5 text-xs ${
                  isLight
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-rose-500/12 border-rose-400/25 text-rose-200'
                }`}
              >
                {calendarError}
              </div>
            )}

            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                disabled={isSavingCalendar}
                onClick={handleConfirmSaveToGoogleCalendar}
                className="niche-cta-btn w-full min-h-[52px] niche-btn-radius bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] disabled:opacity-70 text-[var(--niche-accent-fg)] font-semibold text-base flex items-center justify-center gap-2 transition-colors active:scale-[0.98] cursor-pointer"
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
                className="w-full min-h-[50px] niche-btn-radius bg-[var(--niche-surface-subtle)] hover:bg-[var(--niche-surface-hover)] border border-[var(--niche-border-strong)] disabled:opacity-50 text-[var(--niche-text)] font-medium text-sm transition-colors cursor-pointer"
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmCancelOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md niche-surface-strong rounded-t-3xl sm:niche-card-radius p-6 pb-8 sm:pb-6 shadow-2xl">
            <div className="w-10 h-1 bg-[var(--niche-border-strong)] rounded-full mx-auto mb-5 sm:hidden" />

            <div className="flex items-start gap-3.5">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center niche-inner-radius border ${
                  isLight
                    ? 'bg-rose-50 border-rose-200 text-rose-600'
                    : 'bg-rose-500/15 border-rose-400/25 text-rose-300'
                }`}
              >
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3
                  id="cancel-dialog-title"
                  className="niche-display text-xl font-semibold text-[var(--niche-text)]"
                >
                  {t.magic.dialogTitle}
                </h3>
                <p className="mt-1.5 text-sm text-[var(--niche-text-secondary)] leading-relaxed">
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
                className="w-full min-h-[52px] niche-btn-radius bg-rose-600 hover:bg-rose-500 text-white font-semibold text-base transition-colors active:scale-[0.98] cursor-pointer"
              >
                {t.magic.dialogConfirmBtn}
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancelOpen(false)}
                className="w-full min-h-[50px] niche-btn-radius bg-[var(--niche-surface-subtle)] hover:bg-[var(--niche-surface-hover)] border border-[var(--niche-border-strong)] text-[var(--niche-text)] font-medium text-sm transition-colors cursor-pointer"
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
