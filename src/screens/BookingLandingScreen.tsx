import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Copy,
  CreditCard,
  Landmark,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Ticket,
  User,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AnimatedMoneyFigure } from '../components/AnimatedEarningsCounter';
import {
  NICHE_MOTION_PROFILES,
  NicheCardSheen,
  NicheConfirmationBurst,
  NicheHeroAtmosphere,
} from '../components/NicheAtmosphereEffects';
import { useApp } from '../context/AppContext';
import {
  COUNTRY_CODES,
  getDefaultCountryCodeForLanguage,
  PAYMENT_METHOD_LABELS,
  PAYMENT_POLICY_META,
} from '../i18n/translations';
import { Appointment, PaymentHold, PaymentMethodId } from '../types';
import {
  buildPublicUrl,
  buildUpcomingDays,
  calculatePaymentDue,
  copyToClipboard,
  formatCurrency,
  formatDuration,
  formatHoldCountdown,
  formatHumanDate,
  formatShortDate,
  formatTimeRange,
  getTimeSlotsForDay,
  TimeSlotOption,
} from '../utils/scheduling';

interface BookingLandingScreenProps {
  rescheduleToken?: string;
}

function splitPhoneParts(full: string, fallbackCode: string): { code: string; num: string } {
  const trimmed = full.trim();
  if (!trimmed) return { code: fallbackCode, num: '' };
  const match = COUNTRY_CODES.find((c) => trimmed.startsWith(c.code));
  if (match) {
    return { code: match.code, num: trimmed.slice(match.code.length).trim() };
  }
  return { code: fallbackCode, num: trimmed };
}

function CheckoutMethodIcon({ method }: { method: PaymentMethodId }) {
  switch (method) {
    case 'pix':
      return <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'transfer':
      return <Landmark className="h-4 w-4 shrink-0" aria-hidden="true" />;
    default:
      return <CreditCard className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
}

export function BookingLandingScreen({ rescheduleToken }: BookingLandingScreenProps) {
  const {
    language,
    t,
    business,
    appointments,
    paymentHolds,
    validateSlotAvailability,
    createPaymentHold,
    releasePaymentHold,
    createAppointment,
    rescheduleAppointment,
    getAppointmentByToken,
    navigate,
  } = useApp();

  const prefersReducedMotion = useReducedMotion();
  const nicheMotion = NICHE_MOTION_PROFILES[business.niche];

  // Active checkout hold (blocks slot for 10 min while client completes payment)
  const [activeHold, setActiveHold] = useState<PaymentHold | null>(null);
  const activeHoldRef = useRef<PaymentHold | null>(null);
  const [holdNowMs, setHoldNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    activeHoldRef.current = activeHold;
  }, [activeHold]);

  useEffect(() => {
    return () => {
      if (activeHoldRef.current) {
        releasePaymentHold(activeHoldRef.current.id);
      }
    };
  }, [releasePaymentHold]);

  const rescheduleTarget = useMemo(
    () => (rescheduleToken ? getAppointmentByToken(rescheduleToken) : undefined),
    [rescheduleToken, getAppointmentByToken]
  );

  const isRescheduleMode = Boolean(rescheduleToken && rescheduleTarget);
  const showProfessionals = business.hasProfessionals && business.professionals.length > 0;

  // Multi-service selection (1 or more services)
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(() => {
    if (rescheduleTarget) {
      const matched = rescheduleTarget.serviceIds.filter((id) =>
        business.services.some((s) => s.id === id)
      );
      if (matched.length > 0) return matched;
    }
    return business.services[0] ? [business.services[0].id] : [];
  });

  // '' means "Any available"
  const [selectedProfessional, setSelectedProfessional] = useState<string>(() => {
    if (
      rescheduleTarget?.professionalName &&
      business.professionals.some((p) => p.name === rescheduleTarget.professionalName)
    ) {
      return rescheduleTarget.professionalName;
    }
    return '';
  });

  const selectedServices = useMemo(() => {
    const matched = business.services.filter((s) => selectedServiceIds.includes(s.id));
    if (matched.length > 0) return matched;
    return business.services[0] ? [business.services[0]] : [];
  }, [business.services, selectedServiceIds]);

  const totalDurationMin = useMemo(
    () => selectedServices.reduce((sum, s) => sum + s.durationMin, 0),
    [selectedServices]
  );

  const totalPrice = useMemo(
    () => selectedServices.reduce((sum, s) => sum + s.price, 0),
    [selectedServices]
  );

  // Days calculated specifically for the summed totalDurationMin (respecting holds & lead time)
  const upcomingDays = useMemo(
    () =>
      buildUpcomingDays(
        business,
        totalDurationMin,
        appointments,
        language,
        14,
        rescheduleTarget?.token,
        selectedProfessional || undefined,
        paymentHolds,
        activeHold?.id,
        true
      ),
    [
      business,
      totalDurationMin,
      appointments,
      language,
      rescheduleTarget?.token,
      selectedProfessional,
      paymentHolds,
      activeHold?.id,
    ]
  );

  const firstAvailableDay = useMemo(
    () =>
      upcomingDays.find((d) => d.enabled && d.availableCount > 0)?.dateISO ??
      upcomingDays.find((d) => d.enabled)?.dateISO ??
      upcomingDays[0].dateISO,
    [upcomingDays]
  );

  const [selectedDateISO, setSelectedDateISO] = useState<string>(firstAvailableDay);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlotOption | null>(null);

  const defaultCountryCode = getDefaultCountryCodeForLanguage(language);
  const initialPhone = splitPhoneParts(rescheduleTarget?.clientWhatsapp ?? '', defaultCountryCode);

  // Client & payment checkout sheet state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetStep, setSheetStep] = useState<'details' | 'payment'>('details');
  const [clientName, setClientName] = useState(rescheduleTarget?.clientName ?? '');
  const [clientCountryCode, setClientCountryCode] = useState(initialPhone.code);
  const [clientWhatsappNum, setClientWhatsappNum] = useState(initialPhone.num);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!rescheduleTarget) {
      setClientCountryCode(getDefaultCountryCodeForLanguage(language));
    }
  }, [language, rescheduleTarget]);

  // Payment step state
  const digitalMethods = useMemo(() => {
    const filtered = business.payment.acceptedMethods.filter((m) => m !== 'cash');
    return filtered.length > 0 ? filtered : (['card', 'pix'] as PaymentMethodId[]);
  }, [business.payment.acceptedMethods]);

  const [chosenPaymentMethod, setChosenPaymentMethod] = useState<PaymentMethodId>(
    digitalMethods[0] ?? 'card'
  );
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);

  // Confirmation state
  const [confirmedApt, setConfirmedApt] = useState<Appointment | null>(null);
  const [copiedMagic, setCopiedMagic] = useState(false);
  const [coverImgFailed, setCoverImgFailed] = useState(false);

  useEffect(() => {
    setCoverImgFailed(false);
  }, [business.coverImage]);

  // Sync valid services & client info
  useEffect(() => {
    if (rescheduleTarget) {
      const matched = rescheduleTarget.serviceIds.filter((id) =>
        business.services.some((s) => s.id === id)
      );
      if (matched.length > 0) setSelectedServiceIds(matched);
      setClientName(rescheduleTarget.clientName);
      const parsed = splitPhoneParts(rescheduleTarget.clientWhatsapp, defaultCountryCode);
      setClientCountryCode(parsed.code);
      setClientWhatsappNum(parsed.num);
    } else {
      setSelectedServiceIds((prev) => {
        const valid = prev.filter((id) => business.services.some((s) => s.id === id));
        if (valid.length > 0) return valid;
        return business.services[0] ? [business.services[0].id] : [];
      });
    }
  }, [business.services, rescheduleTarget, defaultCountryCode]);

  useEffect(() => {
    if (!digitalMethods.includes(chosenPaymentMethod)) {
      setChosenPaymentMethod(digitalMethods[0] ?? 'card');
    }
  }, [digitalMethods, chosenPaymentMethod]);

  useEffect(() => {
    if (!showProfessionals) {
      setSelectedProfessional('');
    } else if (
      selectedProfessional &&
      !business.professionals.some((p) => p.name === selectedProfessional)
    ) {
      setSelectedProfessional('');
    }
  }, [showProfessionals, business.professionals, selectedProfessional]);

  // Auto-select first day that actually has room for totalDurationMin
  useEffect(() => {
    const match = upcomingDays.find((d) => d.dateISO === selectedDateISO);
    if (!match || !match.enabled || match.availableCount === 0) {
      setSelectedDateISO(firstAvailableDay);
    }
  }, [upcomingDays, selectedDateISO, firstAvailableDay]);

  const timeSlots = useMemo(() => {
    if (selectedServices.length === 0 || totalDurationMin <= 0) return [];
    return getTimeSlotsForDay(
      business,
      selectedDateISO,
      totalDurationMin,
      appointments,
      rescheduleTarget?.token,
      selectedProfessional || undefined,
      paymentHolds,
      activeHold?.id,
      true
    );
  }, [
    business,
    selectedDateISO,
    selectedServices.length,
    totalDurationMin,
    appointments,
    rescheduleTarget?.token,
    selectedProfessional,
    paymentHolds,
    activeHold?.id,
  ]);

  const freeSlots = useMemo(() => timeSlots.filter((s) => s.available), [timeSlots]);
  const anyDayHasSlots = useMemo(
    () => upcomingDays.some((d) => d.enabled && d.availableCount > 0),
    [upcomingDays]
  );

  const paymentDue = useMemo(
    () => calculatePaymentDue(business.payment, totalPrice),
    [business.payment, totalPrice]
  );

  const requiresPaymentNow = !isRescheduleMode && paymentDue.requiresCheckout;

  const dayStepNum = showProfessionals ? 3 : 2;
  const timeStepNum = showProfessionals ? 4 : 3;

  const toggleService = (serviceId: string) => {
    setSelectedSlot(null);
    setSelectedServiceIds((prev) => {
      if (prev.includes(serviceId)) {
        if (prev.length === 1) return prev; // Keep at least 1 service selected
        return prev.filter((id) => id !== serviceId);
      }
      return [...prev, serviceId];
    });
  };

  const holdCountdown = activeHold
    ? formatHoldCountdown(activeHold.expiresAt, holdNowMs)
    : null;
  const isHoldExpired = Boolean(activeHold && holdCountdown?.expired);

  // Live 1-second timer while in payment checkout hold
  useEffect(() => {
    if (!activeHold || sheetStep !== 'payment') return;
    setHoldNowMs(Date.now());
    const id = window.setInterval(() => {
      const now = Date.now();
      setHoldNowMs(now);
      if (new Date(activeHold.expiresAt).getTime() <= now) {
        releasePaymentHold(activeHold.id);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeHold, sheetStep, releasePaymentHold]);

  const releaseActiveHoldNow = () => {
    if (activeHold) {
      releasePaymentHold(activeHold.id);
      setActiveHold(null);
    }
  };

  const closeSheetSafely = () => {
    if (isProcessingPayment) return;
    releaseActiveHoldNow();
    setSheetOpen(false);
  };

  const handleSelectSlot = (slot: TimeSlotOption) => {
    releaseActiveHoldNow();
    setSelectedSlot(slot);
    setFormError(null);
    setSheetStep('details');
    setIsProcessingPayment(false);
    setSheetOpen(true);
  };

  const finalizeAndLockBooking = (paidMethod?: PaymentMethodId) => {
    if (!selectedSlot || selectedServices.length === 0) return;

    const fullClientWhatsapp = `${clientCountryCode} ${clientWhatsappNum.trim()}`;
    const resolvedProfessional = showProfessionals
      ? selectedProfessional || business.professionals[0]?.name
      : undefined;

    // Final atomic anti-conflict validation before saving
    const check = validateSlotAvailability({
      dateISO: selectedDateISO,
      time: selectedSlot.time,
      durationMin: totalDurationMin,
      professionalName: resolvedProfessional,
      clientWhatsapp: fullClientWhatsapp,
      ignoreToken: isRescheduleMode ? rescheduleTarget?.token : undefined,
      ignoreHoldId: activeHold?.id,
      isManual: false,
    });

    if (!check.ok) {
      releaseActiveHoldNow();
      setSheetStep('details');
      setFormError(t.booking.errors[check.reason]);
      return;
    }

    if (isRescheduleMode && rescheduleTarget) {
      const updated = rescheduleAppointment(rescheduleTarget.token, {
        services: selectedServices,
        dateISO: selectedDateISO,
        time: selectedSlot.time,
        clientName,
        clientWhatsapp: fullClientWhatsapp,
        professionalName: resolvedProfessional,
      });
      if (updated) {
        setSheetOpen(false);
        setConfirmedApt(updated);
      }
      return;
    }

    const created = createAppointment({
      services: selectedServices,
      dateISO: selectedDateISO,
      time: selectedSlot.time,
      clientName,
      clientWhatsapp: fullClientWhatsapp,
      professionalName: resolvedProfessional,
      paymentStatus: requiresPaymentNow
        ? paymentDue.isNoShowHold
          ? 'no_show_authorized'
          : 'deposit_paid'
        : 'none',
      paidAmount: requiresPaymentNow ? paymentDue.dueNow : undefined,
      paymentMethod: requiresPaymentNow ? paidMethod ?? chosenPaymentMethod : undefined,
      ignoreHoldId: activeHold?.id,
    });
    setActiveHold(null);
    setSheetOpen(false);
    setConfirmedApt(created);
  };

  const handleSubmitDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot || selectedServices.length === 0) return;

    if (clientName.trim().length < 2) {
      setFormError(t.booking.errors.nameRequired);
      return;
    }
    if (clientWhatsappNum.replace(/\D/g, '').length < 8) {
      setFormError(t.booking.errors.whatsappRequired);
      return;
    }
    setFormError(null);

    const fullClientWhatsapp = `${clientCountryCode} ${clientWhatsappNum.trim()}`;
    const resolvedProfessional = showProfessionals
      ? selectedProfessional || business.professionals[0]?.name
      : undefined;

    if (requiresPaymentNow) {
      // Lock the slot temporarily for 10 minutes while client completes payment
      const holdRes = createPaymentHold({
        services: selectedServices,
        dateISO: selectedDateISO,
        time: selectedSlot.time,
        clientName,
        clientWhatsapp: fullClientWhatsapp,
        professionalName: resolvedProfessional,
        dueNow: paymentDue.dueNow,
      });
      if (!holdRes.ok) {
        setFormError(t.booking.errors[holdRes.reason]);
        return;
      }
      setActiveHold(holdRes.hold);
      setHoldNowMs(Date.now());
      setSheetStep('payment');
      return;
    }

    finalizeAndLockBooking();
  };

  const handlePayAndLock = () => {
    if (isProcessingPayment || isHoldExpired) return;
    setIsProcessingPayment(true);
    window.setTimeout(() => {
      setIsProcessingPayment(false);
      finalizeAndLockBooking(chosenPaymentMethod);
    }, 650);
  };

  const handleCopyMagicLink = async () => {
    if (!confirmedApt) return;
    const url = buildPublicUrl(`/cita/${confirmedApt.token}`);
    await copyToClipboard(url);
    setCopiedMagic(true);
    window.setTimeout(() => setCopiedMagic(false), 2200);
  };

  const handleCopyPixCode = async () => {
    await copyToClipboard('00020126580014BR.GOV.BCB.PIX0136turno-demo-pix-reserva52040000');
    setCopiedPix(true);
    window.setTimeout(() => setCopiedPix(false), 2000);
  };

  // --- CONFIRMATION VIEW WITH MAGIC LINK ---
  if (confirmedApt) {
    const magicUrl = buildPublicUrl(`/cita/${confirmedApt.token}`);
    const wasRescheduled = confirmedApt.status === 'reagendada';
    const confirmedRange = formatTimeRange(confirmedApt.time, confirmedApt.endTime);
    const clientWhatsappDigits = confirmedApt.clientWhatsapp.replace(/\D/g, '');
    const selfWhatsappMessage = t.booking.confirmed.whatsappSelfText(
      business.name,
      confirmedApt.serviceName,
      formatHumanDate(confirmedApt.dateISO, language),
      confirmedRange,
      magicUrl
    );
    const selfWhatsappUrl = clientWhatsappDigits
      ? `https://wa.me/${clientWhatsappDigits}?text=${encodeURIComponent(selfWhatsappMessage)}`
      : `https://wa.me/?text=${encodeURIComponent(selfWhatsappMessage)}`;

    return (
      <main
        data-niche={business.niche}
        className="niche-canvas min-h-dvh px-4 pt-7 pb-28 sm:px-6 lg:pt-14"
      >
        <div className="mx-auto max-w-xl">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={nicheMotion.spring}
            className="glass-surface relative overflow-hidden rounded-3xl p-6 sm:p-8"
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--niche-accent)]/50 to-transparent" />
            <div className="flex items-center gap-3.5">
              <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--niche-accent-soft-strong)] border border-[var(--niche-accent-border-subtle)] text-[var(--niche-accent)]">
                <NicheConfirmationBurst niche={business.niche} />
                <motion.span
                  initial={prefersReducedMotion ? false : { scale: 0.4, rotate: -18 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={nicheMotion.spring}
                  className="relative z-10 flex items-center justify-center"
                >
                  <Check className="h-6 w-6" aria-hidden="true" />
                </motion.span>
              </div>
              <div>
                <p className="text-xs font-medium text-[var(--niche-accent)]">
                  {wasRescheduled
                    ? t.booking.confirmed.rescheduledKicker
                    : t.booking.confirmed.newKicker}
                </p>
                <h1 className="niche-display text-2xl sm:text-3xl font-semibold text-white">
                  {t.booking.confirmed.greeting(confirmedApt.clientName.split(' ')[0])}
                </h1>
              </div>
            </div>

            {confirmedApt.paymentStatus !== 'none' &&
              confirmedApt.paidAmount &&
              confirmedApt.paymentMethod && (
                <div className="mt-5 rounded-2xl bg-emerald-500/10 border border-emerald-400/25 px-4 py-3 text-xs sm:text-sm text-emerald-200 flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  <span>
                    {confirmedApt.paymentStatus === 'no_show_authorized'
                      ? t.booking.confirmed.paymentBadgeNoShow(
                          formatCurrency(confirmedApt.paidAmount, language),
                          PAYMENT_METHOD_LABELS[language][confirmedApt.paymentMethod]
                        )
                      : t.booking.confirmed.paymentBadgePaid(
                          formatCurrency(confirmedApt.paidAmount, language),
                          PAYMENT_METHOD_LABELS[language][confirmedApt.paymentMethod]
                        )}
                  </span>
                </div>
              )}

            <div className="mt-5 rounded-2xl bg-black/30 border border-white/[0.08] p-4 sm:p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-zinc-400">{business.name}</div>
                  <div className="text-base font-semibold text-white mt-0.5">
                    {confirmedApt.serviceName}
                  </div>
                  {confirmedApt.professionalName && (
                    <div className="mt-1 text-xs text-zinc-300 inline-flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                      <span>{confirmedApt.professionalName}</span>
                    </div>
                  )}
                </div>
                <div className="font-mono text-base font-semibold text-[var(--niche-accent)] tabular-nums shrink-0">
                  {formatCurrency(confirmedApt.price, language)}
                </div>
              </div>

              <div className="pt-3 border-t border-white/[0.07] flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-zinc-200 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-[var(--niche-accent)]" />
                  <span>{formatHumanDate(confirmedApt.dateISO, language)}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono">
                  <Clock className="h-4 w-4 text-[var(--niche-accent)]" />
                  <span>
                    {confirmedRange} · {formatDuration(confirmedApt.durationMin, language)}
                  </span>
                </span>
              </div>
            </div>

            <div className="mt-5 rounded-2xl bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Ticket className="h-4 w-4 text-[var(--niche-accent)]" aria-hidden="true" />
                  <span className="text-sm font-semibold text-white">
                    {t.booking.confirmed.magicTitle}
                  </span>
                </div>
                <span className="text-xs text-[var(--niche-accent)]">
                  {t.booking.confirmed.magicNoPassword}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-zinc-300 leading-relaxed">
                {t.booking.confirmed.magicDesc}
              </p>

              <div className="mt-3 font-mono text-xs text-zinc-200 break-all bg-black/35 rounded-xl px-3.5 py-2.5 border border-white/[0.08]">
                {magicUrl}
              </div>

              <div className="mt-3.5 space-y-2.5">
                <motion.button
                  type="button"
                  whileTap={prefersReducedMotion ? undefined : { scale: nicheMotion.tapScale }}
                  transition={nicheMotion.spring}
                  onClick={() => navigate({ screen: 'magic', token: confirmedApt.token })}
                  className="niche-cta-btn w-full min-h-[52px] rounded-2xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-base flex items-center justify-center gap-2 transition-colors"
                >
                  <span>{t.booking.confirmed.openMagicBtn}</span>
                  <ArrowRight className="h-5 w-5" />
                </motion.button>

                <a
                  href={selfWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[50px] rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-sm font-semibold flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.booking.confirmed.sendWhatsappBtn}</span>
                </a>

                <button
                  type="button"
                  onClick={handleCopyMagicLink}
                  className="w-full min-h-[48px] rounded-2xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                >
                  {copiedMagic ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-300" />
                      <span>{t.booking.confirmed.copiedMagicBtn}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>{t.booking.confirmed.copyMagicBtn}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={() => {
                  setConfirmedApt(null);
                  setSelectedSlot(null);
                  if (isRescheduleMode) {
                    navigate({ screen: 'booking', slug: business.slug });
                  }
                }}
                className="min-h-[44px] px-4 text-xs text-zinc-400 hover:text-white underline underline-offset-4"
              >
                {t.booking.confirmed.backToBooking}
              </button>
            </div>
          </motion.div>
        </div>
      </main>
    );
  }

  // --- MAIN PUBLIC BOOKING VIEW ---
  return (
    <main data-niche={business.niche} className="niche-canvas min-h-dvh pb-28">
      {/* Reschedule banner */}
      {isRescheduleMode && rescheduleTarget && (
        <div className="sticky top-0 z-30 bg-[var(--niche-bg)]/95 backdrop-blur-xl border-b border-[var(--niche-accent-border-subtle)] px-4 py-3">
          <div className="mx-auto max-w-6xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <RefreshCw
                className="h-4 w-4 text-[var(--niche-accent)] shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-semibold text-white truncate">
                  {t.booking.reschedulingTitle(rescheduleTarget.clientName)}
                </p>
                <p className="text-[11px] text-zinc-400 truncate">
                  {t.booking.previousSchedule(
                    formatShortDate(rescheduleTarget.dateISO, language),
                    formatTimeRange(rescheduleTarget.time, rescheduleTarget.endTime)
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate({ screen: 'magic', token: rescheduleTarget.token })}
              className="min-h-[38px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-zinc-200 flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t.booking.cancelChange}</span>
            </button>
          </div>
        </div>
      )}

      {/* Atmospheric Niche Hero Banner */}
      <section className="relative overflow-hidden border-b border-white/[0.07]">
        <div className="relative h-56 sm:h-64 lg:h-72 w-full bg-[var(--niche-bg)] overflow-hidden">
          {!coverImgFailed ? (
            <img
              src={business.coverImage}
              alt={business.name}
              referrerPolicy="no-referrer"
              onError={() => setCoverImgFailed(true)}
              className={`h-full w-full object-cover object-center opacity-78 ${
                prefersReducedMotion ? '' : 'niche-hero-kenburns'
              }`}
            />
          ) : (
            <div className="h-full w-full bg-white/[0.04]" />
          )}
          <div className="absolute inset-0 niche-hero-fade" />
          <NicheHeroAtmosphere niche={business.niche} />

          <div className="absolute inset-x-0 bottom-0 px-4 pb-5 sm:px-6 lg:pb-7">
            <div className="mx-auto max-w-6xl">
              <motion.p
                key={`cat-${business.niche}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: nicheMotion.heroRevealDuration, ease: nicheMotion.ease }}
                className="text-xs font-medium tracking-wide text-[var(--niche-accent)]"
              >
                {business.category}
              </motion.p>
              <motion.h1
                key={`title-${business.niche}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: nicheMotion.heroRevealDuration,
                  delay: prefersReducedMotion ? 0 : 0.06,
                  ease: nicheMotion.ease,
                }}
                className="mt-1 niche-display text-3xl sm:text-4xl font-semibold tracking-tight text-white"
              >
                {business.name}
              </motion.h1>
              <motion.div
                key={`meta-${business.niche}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: nicheMotion.heroRevealDuration,
                  delay: prefersReducedMotion ? 0 : 0.12,
                  ease: nicheMotion.ease,
                }}
                className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-zinc-300"
              >
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                  <span>{business.address}</span>
                </span>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span>{t.common.cancelPolicyShort(business.cancelLimitHours)}</span>
                {business.payment.policy !== 'none' && (
                  <>
                    <span aria-hidden="true" className="text-zinc-600">
                      ·
                    </span>
                    <span className="text-[var(--niche-accent)]">
                      {PAYMENT_POLICY_META[language][business.payment.policy].short}
                    </span>
                  </>
                )}
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Responsive Booking Grid */}
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-start">
          {/* Column 1: Multi-Service Selection */}
          <section className="lg:col-span-5 space-y-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="niche-display text-lg sm:text-xl font-semibold text-white">
                {t.booking.stepService}
              </h2>
              <span className="text-xs text-zinc-400">{t.booking.multiServiceHint}</span>
            </div>

            <div className="space-y-2.5">
              {business.services.map((srv) => {
                const isSelected = selectedServices.some((s) => s.id === srv.id);
                return (
                  <motion.button
                    key={srv.id}
                    type="button"
                    aria-pressed={isSelected}
                    whileHover={prefersReducedMotion ? undefined : { y: nicheMotion.cardHoverY }}
                    whileTap={prefersReducedMotion ? undefined : { scale: nicheMotion.tapScale }}
                    transition={nicheMotion.spring}
                    onClick={() => toggleService(srv.id)}
                    className={`relative overflow-hidden w-full text-left rounded-2xl p-4 sm:p-5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--niche-accent)] border ${
                      isSelected
                        ? 'bg-[var(--niche-accent-soft)] border-[var(--niche-accent-border)] shadow-[0_12px_28px_-14px_var(--niche-accent-shadow)]'
                        : 'glass-surface hover:bg-white/[0.07] hover:border-white/[0.16] border-white/[0.09]'
                    }`}
                  >
                    <NicheCardSheen active={isSelected} />
                    <div className="relative z-10 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-[var(--niche-accent)] border-[var(--niche-accent)] text-[var(--niche-accent-fg)]'
                              : 'border-white/25 bg-black/30'
                          }`}
                        >
                          <AnimatePresence mode="wait" initial={false}>
                            {isSelected && (
                              <motion.span
                                key="checked"
                                initial={prefersReducedMotion ? false : { scale: 0.4, rotate: -20 }}
                                animate={{ scale: 1, rotate: 0 }}
                                exit={prefersReducedMotion ? undefined : { scale: 0.4, opacity: 0 }}
                                transition={nicheMotion.spring}
                                className="flex items-center justify-center"
                              >
                                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </span>
                        <div className="min-w-0">
                          <div className="text-base font-semibold text-white">{srv.name}</div>
                          {srv.description && (
                            <p className="mt-1 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                              {srv.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono text-base font-semibold text-[var(--niche-accent)] tabular-nums">
                          {formatCurrency(srv.price, language)}
                        </div>
                        <div className="mt-0.5 text-xs text-zinc-400 tabular-nums">
                          {formatDuration(srv.durationMin, language)}
                        </div>
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>

            {/* Live Summed Duration & Price Bar */}
            <motion.div
              key={`${selectedServices.length}-${totalPrice}`}
              initial={prefersReducedMotion ? false : { scale: 0.988 }}
              animate={{ scale: 1 }}
              transition={nicheMotion.spring}
              className="relative overflow-hidden rounded-2xl bg-white/[0.045] border border-[var(--niche-accent-border-subtle)] px-4 py-3.5 flex items-center justify-between gap-3"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--niche-accent)]/40 to-transparent" />
              <div className="min-w-0">
                <div className="text-xs font-medium text-white">
                  {t.booking.selectedServicesSummary(
                    selectedServices.length,
                    formatDuration(totalDurationMin, language)
                  )}
                </div>
                <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                  {selectedServices.map((s) => s.name).join(' + ')}
                </div>
              </div>
              <div className="font-mono text-base font-semibold text-[var(--niche-accent)] tabular-nums shrink-0">
                <AnimatedMoneyFigure value={totalPrice} language={language} />
              </div>
            </motion.div>
          </section>

          {/* Column 2: Professional + Live Available Days + Specific Free Time Ranges */}
          <section className="lg:col-span-7 space-y-6">
            {showProfessionals && (
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="niche-display text-lg sm:text-xl font-semibold text-white">
                    {t.booking.stepProfessional(2)}
                  </h2>
                  <span className="text-xs text-zinc-400">
                    {selectedProfessional || t.common.anyProfessional}
                  </span>
                </div>

                <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: nicheMotion.tapScale }}
                    transition={nicheMotion.spring}
                    onClick={() => {
                      setSelectedProfessional('');
                      setSelectedSlot(null);
                    }}
                    className={`relative min-h-[54px] px-4 rounded-2xl flex items-center gap-2.5 transition-colors shrink-0 border ${
                      selectedProfessional === ''
                        ? 'border-[var(--niche-accent-border)] text-white'
                        : 'glass-surface text-zinc-300 hover:bg-white/[0.08]'
                    }`}
                  >
                    {selectedProfessional === '' && (
                      <motion.span
                        layoutId="booking-pro-active-bg"
                        transition={nicheMotion.spring}
                        className="absolute inset-0 rounded-2xl bg-[var(--niche-accent-soft-strong)] shadow-[0_8px_22px_-12px_var(--niche-accent-shadow)]"
                      />
                    )}
                    <Users
                      className="relative z-10 h-4 w-4 text-[var(--niche-accent)] shrink-0"
                      aria-hidden="true"
                    />
                    <div className="relative z-10 text-left">
                      <div className="text-xs sm:text-sm font-medium whitespace-nowrap">
                        {t.common.anyProfessional}
                      </div>
                      <div className="text-[10px] text-zinc-400 whitespace-nowrap">
                        {t.booking.anyProfessionalSub}
                      </div>
                    </div>
                  </motion.button>

                  {business.professionals.map((pro) => {
                    const active = selectedProfessional === pro.name;
                    const initials = pro.name
                      .split(' ')
                      .map((w) => w[0])
                      .slice(0, 2)
                      .join('')
                      .toUpperCase();
                    return (
                      <motion.button
                        key={pro.id}
                        type="button"
                        whileTap={prefersReducedMotion ? undefined : { scale: nicheMotion.tapScale }}
                        transition={nicheMotion.spring}
                        onClick={() => {
                          setSelectedProfessional(pro.name);
                          setSelectedSlot(null);
                        }}
                        className={`relative min-h-[54px] px-4 rounded-2xl flex items-center gap-2.5 transition-colors shrink-0 border ${
                          active
                            ? 'border-[var(--niche-accent-border)] text-white'
                            : 'glass-surface text-zinc-300 hover:bg-white/[0.08]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="booking-pro-active-bg"
                            transition={nicheMotion.spring}
                            className="absolute inset-0 rounded-2xl bg-[var(--niche-accent-soft-strong)] shadow-[0_8px_22px_-12px_var(--niche-accent-shadow)]"
                          />
                        )}
                        <span
                          className={`relative z-10 h-7 w-7 rounded-xl flex items-center justify-center niche-display text-xs font-semibold shrink-0 transition-colors ${
                            active
                              ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)]'
                              : 'bg-white/[0.08] text-zinc-200'
                          }`}
                        >
                          {initials}
                        </span>
                        <span className="relative z-10 text-xs sm:text-sm font-medium whitespace-nowrap">
                          {pro.name}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Day Scroller: only days with continuous availability for totalDurationMin are enabled */}
            <div className="space-y-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="niche-display text-lg sm:text-xl font-semibold text-white">
                  {t.booking.stepDay(dayStepNum)}
                </h2>
                <span className="text-xs text-zinc-400 capitalize">
                  {formatHumanDate(selectedDateISO, language)}
                </span>
              </div>

              <div
                className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0"
                role="listbox"
                aria-label={t.booking.stepDay(dayStepNum)}
              >
                {upcomingDays.map((day) => {
                  const hasRoom = day.enabled && day.availableCount > 0;
                  const isSelected = day.dateISO === selectedDateISO && hasRoom;
                  return (
                    <motion.button
                      key={day.dateISO}
                      type="button"
                      disabled={!hasRoom}
                      whileHover={
                        hasRoom && !isSelected && !prefersReducedMotion
                          ? { y: -2 }
                          : undefined
                      }
                      whileTap={
                        hasRoom && !prefersReducedMotion
                          ? { scale: nicheMotion.tapScale }
                          : undefined
                      }
                      transition={nicheMotion.spring}
                      onClick={() => {
                        setSelectedDateISO(day.dateISO);
                        setSelectedSlot(null);
                      }}
                      className={`relative min-w-[70px] min-h-[84px] rounded-2xl px-2.5 py-2.5 flex flex-col items-center justify-between transition-colors duration-150 shrink-0 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--niche-accent)] ${
                        !hasRoom
                          ? 'bg-white/[0.015] border-white/[0.04] text-zinc-600 cursor-not-allowed'
                          : isSelected
                            ? 'border-[var(--niche-accent)] text-[var(--niche-accent-fg)]'
                            : 'glass-surface text-zinc-200 hover:bg-white/[0.08] hover:border-white/[0.18]'
                      }`}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="booking-day-active-bg"
                          transition={nicheMotion.spring}
                          className="absolute inset-0 rounded-2xl bg-[var(--niche-accent)] shadow-[0_10px_26px_-6px_var(--niche-accent-shadow)]"
                        />
                      )}
                      <span
                        className={`relative z-10 text-[11px] font-medium ${
                          isSelected
                            ? 'opacity-80'
                            : hasRoom
                              ? 'text-zinc-400'
                              : 'text-zinc-600'
                        }`}
                      >
                        {day.relativeTag ?? day.weekdayShort}
                      </span>
                      <span className="relative z-10 niche-display text-xl font-bold tabular-nums leading-none">
                        {day.dayNumber}
                      </span>
                      <span
                        className={`relative z-10 text-[10px] whitespace-nowrap ${
                          isSelected
                            ? 'opacity-80 font-semibold'
                            : hasRoom
                              ? 'text-zinc-400'
                              : 'text-zinc-600'
                        }`}
                      >
                        {!day.enabled
                          ? t.common.closed
                          : day.availableCount === 0
                            ? t.common.full
                            : day.monthShort}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {/* Specific Free Time Ranges (e.g. 9am - 10:30am) */}
            <div className="glass-surface relative overflow-hidden rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--niche-accent)]/35 to-transparent" />
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="niche-display text-lg sm:text-xl font-semibold text-white">
                  {t.booking.stepTime(timeStepNum)}
                </h2>
                <span className="text-xs text-[var(--niche-accent)] font-medium tabular-nums">
                  {formatDuration(totalDurationMin, language)} ·{' '}
                  {t.booking.slotsCount(freeSlots.length)}
                </span>
              </div>

              {!anyDayHasSlots ? (
                <div className="rounded-2xl border border-dashed border-white/12 p-6 text-center text-sm text-zinc-400">
                  {t.booking.noDaysAvailable}
                </div>
              ) : freeSlots.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/12 p-6 text-center text-sm text-zinc-400">
                  {t.booking.noSlots}
                </div>
              ) : (
                <div
                  key={`${selectedDateISO}-${selectedProfessional}-${totalDurationMin}`}
                  className="grid grid-cols-2 sm:grid-cols-3 gap-2.5"
                >
                  {freeSlots.map((slot, idx) => {
                    const isPicked = selectedSlot?.time === slot.time && sheetOpen;
                    return (
                      <motion.button
                        key={slot.time}
                        type="button"
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.22,
                          delay: prefersReducedMotion
                            ? 0
                            : Math.min(idx * nicheMotion.slotStagger, 0.14),
                          ease: nicheMotion.ease,
                        }}
                        whileHover={
                          prefersReducedMotion ? undefined : { y: nicheMotion.cardHoverY }
                        }
                        whileTap={
                          prefersReducedMotion ? undefined : { scale: nicheMotion.tapScale }
                        }
                        onClick={() => handleSelectSlot(slot)}
                        className={`niche-slot-btn min-h-[50px] rounded-xl px-3 font-mono text-xs sm:text-sm font-medium tabular-nums whitespace-nowrap border flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--niche-accent)] ${
                          isPicked
                            ? 'bg-[var(--niche-accent)] border-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold shadow-[0_8px_22px_-8px_var(--niche-accent-shadow)]'
                            : 'bg-white/[0.05] hover:bg-[var(--niche-accent-soft-strong)] hover:border-[var(--niche-accent-border)] border-white/10 text-white'
                        }`}
                      >
                        {slot.rangeLabel}
                      </motion.button>
                    );
                  })}
                </div>
              )}

              <div className="pt-3 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                <span className="truncate max-w-full">
                  {t.booking.selectedSummary}{' '}
                  <strong className="text-zinc-200">
                    {selectedServices.map((s) => s.name).join(' + ')}
                  </strong>
                  {showProfessionals && (
                    <>
                      {' · '}
                      <span>{selectedProfessional || t.common.anyProfessional}</span>
                    </>
                  )}
                </span>
                <span className="tabular-nums font-medium text-[var(--niche-accent)]">
                  {formatDuration(totalDurationMin, language)} ·{' '}
                  <AnimatedMoneyFigure value={totalPrice} language={language} />
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Bottom Sheet: Step A (Name & WhatsApp) -> Step B (Pay First to Lock Calendar) */}
      <AnimatePresence>
        {sheetOpen && selectedSlot && (
          <motion.div
            key="booking-sheet-backdrop"
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-sheet-title"
            onClick={(e) => {
              if (e.target === e.currentTarget && !isProcessingPayment) closeSheetSafely();
            }}
          >
            <motion.div
              key="booking-sheet-card"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 40, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: 28, scale: 0.98 }}
              transition={nicheMotion.spring}
              className="relative w-full sm:max-w-md glass-surface-strong rounded-t-3xl sm:rounded-3xl p-6 pb-8 sm:pb-6 shadow-2xl border-t sm:border border-white/15 max-h-[92dvh] overflow-y-auto"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--niche-accent)]/55 to-transparent" />
              <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mb-5 sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--niche-accent)]">
                  {sheetStep === 'payment'
                    ? t.booking.sheetPayKicker
                    : isRescheduleMode
                      ? t.booking.sheetRescheduleKicker
                      : t.booking.sheetNewKicker}
                </p>
                <h3
                  id="booking-sheet-title"
                  className="niche-display text-lg sm:text-xl font-semibold text-white mt-0.5 leading-snug"
                >
                  {selectedServices.map((s) => s.name).join(' + ')}
                </h3>
                <p className="mt-1 text-xs text-zinc-300 tabular-nums">
                  {formatHumanDate(selectedDateISO, language)} ·{' '}
                  <span className="font-mono text-white font-medium">
                    {selectedSlot.rangeLabel}
                  </span>{' '}
                  · {formatDuration(totalDurationMin, language)}
                </p>
              </div>
              <button
                type="button"
                disabled={isProcessingPayment}
                onClick={closeSheetSafely}
                aria-label={t.common.cancel}
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.08]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* SHEET STEP A / STEP B with smooth niche transition */}
            <AnimatePresence mode="wait" initial={false}>
            {sheetStep === 'details' && (
              <motion.form
                key="sheet-step-details"
                initial={prefersReducedMotion ? false : { opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, x: -12 }}
                transition={{ duration: 0.18, ease: nicheMotion.ease }}
                onSubmit={handleSubmitDetails}
                className="mt-5 space-y-4"
              >
                {formError && (
                  <div className="rounded-xl bg-rose-500/12 border border-rose-400/25 px-3.5 py-2.5 text-xs text-rose-200">
                    {formError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="client-name"
                    className="block text-xs font-medium text-zinc-300 mb-1.5"
                  >
                    {t.booking.clientNameLabel}
                  </label>
                  <input
                    id="client-name"
                    type="text"
                    autoFocus
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder={t.booking.clientNamePlaceholder}
                    className="w-full min-h-[52px] rounded-2xl bg-black/45 border border-white/14 px-4 text-base text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent)] focus:ring-1 focus:ring-[var(--niche-accent)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="client-wa"
                    className="block text-xs font-medium text-zinc-300 mb-1.5"
                  >
                    {t.booking.clientWhatsappLabel}
                  </label>
                  <div className="flex items-stretch gap-2">
                    <select
                      aria-label={t.create.whatsappCountryAria}
                      value={clientCountryCode}
                      onChange={(e) => setClientCountryCode(e.target.value)}
                      className="min-h-[52px] w-[108px] shrink-0 rounded-2xl bg-black/45 border border-white/14 px-2.5 font-mono text-sm text-white focus:outline-none focus:border-[var(--niche-accent)]"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={`${c.iso}-${c.code}`} value={c.code} className="bg-[#11131B]">
                          {c.iso} {c.code}
                        </option>
                      ))}
                    </select>
                    <input
                      id="client-wa"
                      type="tel"
                      inputMode="tel"
                      value={clientWhatsappNum}
                      onChange={(e) => setClientWhatsappNum(e.target.value)}
                      placeholder={t.booking.clientWhatsappPlaceholder}
                      className="flex-1 min-w-0 min-h-[52px] rounded-2xl bg-black/45 border border-white/14 px-4 text-base text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent)] focus:ring-1 focus:ring-[var(--niche-accent)]"
                    />
                  </div>
                </div>

                {/* Payment breakdown preview */}
                {requiresPaymentNow && (
                  <div className="rounded-2xl bg-black/35 border border-white/[0.08] p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-zinc-400 tabular-nums">
                      <span>{t.booking.paymentSummaryTotal}</span>
                      <span>{formatCurrency(totalPrice, language)}</span>
                    </div>
                    <div className="flex items-center justify-between text-white font-semibold text-sm tabular-nums">
                      <span>
                        {paymentDue.isNoShowHold
                          ? t.booking.paymentDueNowNoShow
                          : t.booking.paymentDueNowDeposit}
                      </span>
                      <span className="font-mono text-[var(--niche-accent)]">
                        {formatCurrency(paymentDue.dueNow, language)}
                      </span>
                    </div>
                    {!paymentDue.isNoShowHold && paymentDue.remainingAtVenue > 0 && (
                      <div className="flex items-center justify-between text-zinc-400 tabular-nums pt-1 border-t border-white/[0.06]">
                        <span>{t.booking.paymentBalanceAtVenue}</span>
                        <span>{formatCurrency(paymentDue.remainingAtVenue, language)}</span>
                      </div>
                    )}
                  </div>
                )}

                <motion.button
                  type="submit"
                  whileTap={prefersReducedMotion ? undefined : { scale: nicheMotion.tapScale }}
                  transition={nicheMotion.spring}
                  className="niche-cta-btn w-full min-h-[54px] rounded-2xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-base flex items-center justify-center gap-2 transition-colors"
                >
                  <span>
                    {isRescheduleMode
                      ? t.booking.confirmRescheduleBtn
                      : requiresPaymentNow
                        ? paymentDue.isNoShowHold
                          ? t.booking.continueToNoShowBtn(
                              formatCurrency(paymentDue.dueNow, language)
                            )
                          : t.booking.continueToPaymentBtn(
                              formatCurrency(paymentDue.dueNow, language)
                            )
                        : t.booking.confirmNewBtn}
                  </span>
                  {requiresPaymentNow ? (
                    <ArrowRight className="h-5 w-5" />
                  ) : (
                    <Check className="h-5 w-5" />
                  )}
                </motion.button>
              </motion.form>
            )}

            {/* SHEET STEP B: PAY FIRST -> 10-MINUTE TEMPORARY HOLD LOCK */}
            {sheetStep === 'payment' && (
              <motion.div
                key="sheet-step-payment"
                initial={prefersReducedMotion ? false : { opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, x: 14 }}
                transition={{ duration: 0.18, ease: nicheMotion.ease }}
                className="mt-5 space-y-4"
              >
                {/* Temporary Payment Hold Countdown Banner */}
                {isHoldExpired ? (
                  <div className="rounded-2xl bg-rose-500/12 border border-rose-400/30 p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle
                        className="h-5 w-5 text-rose-300 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div className="space-y-1">
                        <div className="text-sm font-semibold text-rose-100">
                          {t.booking.hold.expiredTitle}
                        </div>
                        <p className="text-xs text-rose-200/85 leading-relaxed">
                          {t.booking.hold.expiredDesc}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        releaseActiveHoldNow();
                        setSelectedSlot(null);
                        setSheetOpen(false);
                      }}
                      className="w-full min-h-[46px] rounded-xl bg-white text-[#090A0F] font-semibold text-sm"
                    >
                      {t.booking.hold.pickAnotherBtn}
                    </button>
                  </div>
                ) : (
                  <>
                    {holdCountdown && (
                      <div
                        className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 ${
                          holdCountdown.remainingMs <= 120_000
                            ? 'bg-amber-500/12 border-amber-400/30'
                            : 'bg-emerald-500/10 border-emerald-400/25'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <Lock
                            className={`h-4 w-4 shrink-0 mt-0.5 ${
                              holdCountdown.remainingMs <= 120_000
                                ? 'text-amber-300'
                                : 'text-emerald-300'
                            }`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div
                              className={`text-xs font-semibold ${
                                holdCountdown.remainingMs <= 120_000
                                  ? 'text-amber-100'
                                  : 'text-emerald-100'
                              }`}
                            >
                              {t.booking.hold.bannerTitle}
                            </div>
                            <p className="text-[11px] text-zinc-300 leading-relaxed mt-0.5">
                              {t.booking.hold.bannerDesc}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                            {t.booking.hold.timeLeftLabel}
                          </div>
                          <div
                            className={`font-mono text-lg font-bold tabular-nums ${
                              holdCountdown.remainingMs <= 120_000
                                ? 'text-amber-300'
                                : 'text-emerald-300'
                            }`}
                          >
                            {holdCountdown.label}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="rounded-2xl bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] p-4 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs text-zinc-300">
                          {paymentDue.isNoShowHold
                            ? t.booking.paymentDueNowNoShow
                            : t.booking.paymentDueNowDeposit}
                        </div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">
                          {t.booking.paymentLockedBanner}
                        </div>
                      </div>
                      <div className="font-mono text-xl font-bold text-[var(--niche-accent)] tabular-nums shrink-0">
                        {formatCurrency(paymentDue.dueNow, language)}
                      </div>
                    </div>

                    {/* Method selector */}
                    <div className="space-y-2">
                      <div className="text-xs font-medium text-zinc-300">
                        {t.booking.choosePaymentMethod}
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {digitalMethods.map((method) => {
                          const active = chosenPaymentMethod === method;
                          return (
                            <button
                              key={method}
                              type="button"
                              onClick={() => setChosenPaymentMethod(method)}
                              className={`min-h-[46px] px-2.5 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
                                active
                                  ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] border-[var(--niche-accent)] font-semibold'
                                  : 'bg-white/[0.04] border-white/10 text-zinc-300 hover:bg-white/[0.08]'
                              }`}
                            >
                              <CheckoutMethodIcon method={method} />
                              <span className="truncate">
                                {PAYMENT_METHOD_LABELS[language][method]}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Simulated payment method instructions */}
                    <div className="rounded-2xl bg-black/40 border border-white/[0.08] p-4 space-y-2.5">
                      {chosenPaymentMethod === 'pix' && (
                        <>
                          <div className="flex items-center justify-between gap-2 text-xs text-zinc-300">
                            <span>{t.booking.pixSimulatedCodeLabel}</span>
                            <button
                              type="button"
                              onClick={handleCopyPixCode}
                              className="text-[var(--niche-accent)] hover:underline font-medium"
                            >
                              {copiedPix ? t.common.copied : t.common.copyLink}
                            </button>
                          </div>
                          <div className="font-mono text-[11px] text-zinc-400 break-all bg-black/40 rounded-xl px-3 py-2 border border-white/[0.06]">
                            00020126580014BR.GOV.BCB.PIX0136turno-demo-pix-reserva
                          </div>
                        </>
                      )}

                      {chosenPaymentMethod === 'card' && (
                        <div className="flex items-center justify-between gap-3 text-xs sm:text-sm text-zinc-200">
                          <span className="inline-flex items-center gap-2">
                            <CreditCard className="h-4 w-4 text-[var(--niche-accent)]" />
                            <span>{t.booking.cardSimulatedLabel}</span>
                          </span>
                          <span className="font-mono text-xs text-zinc-400">12/28</span>
                        </div>
                      )}

                      {chosenPaymentMethod === 'transfer' && (
                        <div className="text-xs text-zinc-300 font-mono leading-relaxed">
                          {t.booking.transferSimulatedLabel}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={isProcessingPayment}
                        onClick={() => {
                          releaseActiveHoldNow();
                          setSheetStep('details');
                        }}
                        className="min-h-[54px] px-4 rounded-2xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-200 text-sm font-medium flex items-center justify-center gap-1.5"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        <span>{t.common.back}</span>
                      </button>

                      <motion.button
                        type="button"
                        disabled={isProcessingPayment || isHoldExpired}
                        whileTap={
                          prefersReducedMotion || isProcessingPayment || isHoldExpired
                            ? undefined
                            : { scale: nicheMotion.tapScale }
                        }
                        transition={nicheMotion.spring}
                        onClick={handlePayAndLock}
                        className="niche-cta-btn flex-1 min-h-[54px] rounded-2xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors disabled:opacity-75"
                      >
                        {isProcessingPayment ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>{t.booking.processingPayment}</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="h-4 w-4" />
                            <span>
                              {paymentDue.isNoShowHold
                                ? t.booking.authorizeAndLockBtn(
                                    formatCurrency(paymentDue.dueNow, language)
                                  )
                                : t.booking.payAndLockBtn(
                                    formatCurrency(paymentDue.dueNow, language)
                                  )}
                            </span>
                          </>
                        )}
                      </motion.button>
                    </div>
                  </>
                )}
              </motion.div>
            )}
            </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
