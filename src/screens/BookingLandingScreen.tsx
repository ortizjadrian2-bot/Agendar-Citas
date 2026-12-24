import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Landmark,
  Loader2,
  Lock,
  MessageCircle,
  Minus,
  Package,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Ticket,
  Upload,
  User,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AnimatedMoneyFigure } from '../components/AnimatedEarningsCounter';
import {
  NICHE_MOTION_PROFILES,
  NicheCardSheen,
  NicheConfirmationBurst,
} from '../components/NicheAtmosphereEffects';
import { BusinessLandingPage } from '../components/BusinessLandingPage';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { NicheBookingHero } from '../components/NicheBookingHero';
import { PixQrCodeBox } from '../components/PixQrCodeBox';
import { ProductMediaReel } from '../components/ProductMediaReel';
import { StripeCardMode, StripeCheckoutBox } from '../components/StripeCheckoutBox';
import { getNicheConfig } from '../config/niches';
import { useApp } from '../context/AppContext';
import { useShowcaseChoreography, useStaggerEntrance } from '../hooks/useTurnoMotion';
import {
  COUNTRY_CODES,
  getDefaultCountryCodeForLanguage,
  PAYMENT_METHOD_LABELS,
} from '../i18n/translations';
import {
  Appointment,
  AppointmentPaymentStatus,
  AppointmentStatus,
  PaymentHold,
  PaymentMethodId,
  ReceiptVerificationResult,
  ReservedProductItem,
} from '../types';
import { readAndOptimizeImage } from '../utils/imageUpload';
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
  getLocalDateISO,
  getTimeSlotsForDay,
  isBrazilBusiness,
  TimeSlotOption,
} from '../utils/scheduling';

interface BookingLandingScreenProps {
  rescheduleToken?: string;
  startInBooking?: boolean;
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

/** Guards the public booking page: unknown slugs must show "not found" instead of another business. */
export function BookingLandingScreen(props: BookingLandingScreenProps) {
  const { route, business, language, navigate, notFoundSlug } = useApp();
  const wantedSlug = route.screen === 'booking' ? route.slug : undefined;
  const mismatch = Boolean(wantedSlug) && business.slug !== wantedSlug;
  const [gaveUp, setGaveUp] = useState(false);
  const confirmedMissing = Boolean(wantedSlug) && notFoundSlug === wantedSlug;

  useEffect(() => {
    setGaveUp(false);
    if (!mismatch || confirmedMissing) return undefined;
    // Allow a moment for the cloud lookup of /b/:slug to hydrate the business before declaring it missing
    const id = window.setTimeout(() => setGaveUp(true), 3000);
    return () => window.clearTimeout(id);
  }, [mismatch, wantedSlug, confirmedMissing]);

  if (mismatch) {
    const isPtLang = language === 'pt-BR';
    const isNotFound = gaveUp || confirmedMissing;
    return (
      <main className="min-h-dvh px-4 flex items-center justify-center bg-[#090A0F] text-[#F5F5F7]">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.04] p-8 text-center space-y-4">
          <h1 className="text-xl font-semibold">
            {isNotFound
              ? isPtLang
                ? 'Negócio não encontrado'
                : 'Negocio no encontrado'
              : isPtLang
                ? 'Carregando agenda...'
                : 'Cargando agenda...'}
          </h1>
          {isNotFound && (
            <>
              <p className="text-sm text-zinc-400">
                {isPtLang
                  ? 'Confira se o link está correto ou peça um novo link ao estabelecimento.'
                  : 'Verifica que el enlace sea correcto o pide uno nuevo al establecimiento.'}
              </p>
              <button
                type="button"
                onClick={() => navigate({ screen: 'landing' })}
                className="w-full min-h-[48px] rounded-xl bg-[#E5B96F] text-[#090A0F] font-semibold text-sm cursor-pointer"
              >
                {isPtLang ? 'Ir para o início' : 'Ir al inicio'}
              </button>
            </>
          )}
        </div>
      </main>
    );
  }

  return <BookingLandingInner {...props} />;
}

function BookingLandingInner({ rescheduleToken, startInBooking }: BookingLandingScreenProps) {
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
    logSystemEvent,
  } = useApp();

  const prefersReducedMotion = useReducedMotion();
  const nicheCfg = getNicheConfig(business.niche);
  const nicheVoice = nicheCfg.copy[language];
  const isLight = nicheCfg.themeMode === 'light';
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

  // Optional owner landing page. Off by default and never shown for reschedules
  // or when the client used the direct /b/:slug?agendar=1 link.
  const [showLanding, setShowLanding] = useState(
    () => Boolean(business.landingPage?.enabled) && !rescheduleToken && !startInBooking
  );
  useEffect(() => {
    if (rescheduleToken || startInBooking) {
      setShowLanding(false);
      return;
    }
    setShowLanding(Boolean(business.landingPage?.enabled));
  }, [business.id, business.landingPage?.enabled, rescheduleToken, startInBooking]);

  const enterBooking = () => {
    setShowLanding(false);
    try {
      window.scrollTo({ top: 0, behavior: 'auto' });
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: 'auto' });
      });
      const url = new URL(window.location.href);
      url.searchParams.set('agendar', '1');
      window.history.replaceState({}, '', `${url.pathname}${url.search}`);
    } catch {
      // URL update is cosmetic; booking still opens.
    }
  };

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

  // Optional retail product catalog (visible only when owner enables hasProducts & stock > 0)
  const availableProducts = useMemo(() => {
    if (!business.hasProducts || isRescheduleMode) return [];
    return (business.products ?? []).filter((p) => p.active && p.stock > 0);
  }, [business.hasProducts, business.products, isRescheduleMode]);

  const [selectedProductsQty, setSelectedProductsQty] = useState<Record<string, number>>({});

  const adjustSelectedProduct = (productId: string, delta: number, maxStock: number) => {
    setSelectedProductsQty((prev) => {
      const current = prev[productId] ?? 0;
      const next = Math.max(0, Math.min(maxStock, current + delta));
      if (next === 0) {
        const clone = { ...prev };
        delete clone[productId];
        return clone;
      }
      return { ...prev, [productId]: next };
    });
  };

  const selectedReservedProducts = useMemo<ReservedProductItem[]>(() => {
    const items: ReservedProductItem[] = [];
    for (const prod of availableProducts) {
      const qty = Math.min(prod.stock, selectedProductsQty[prod.id] ?? 0);
      if (qty > 0) {
        items.push({
          productId: prod.id,
          name: prod.name,
          price: prod.price,
          quantity: qty,
          image: prod.image,
        });
      }
    }
    return items;
  }, [availableProducts, selectedProductsQty]);

  const selectedProductsTotal = useMemo(
    () => selectedReservedProducts.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [selectedReservedProducts]
  );

  const selectedProductsCount = useMemo(
    () => selectedReservedProducts.reduce((sum, item) => sum + item.quantity, 0),
    [selectedReservedProducts]
  );

  // Days calculated specifically for the summed totalDurationMin (respecting holds & lead time)
  // Do not ignore rescheduleTarget.token here so the customer's existing slot and overlapping times are excluded
  const upcomingDays = useMemo(
    () =>
      buildUpcomingDays(
        business,
        totalDurationMin,
        appointments,
        language,
        14,
        undefined,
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
  const [clientEmail, setClientEmail] = useState(rescheduleTarget?.clientEmail ?? '');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!rescheduleTarget) {
      setClientCountryCode(getDefaultCountryCodeForLanguage(language));
    }
  }, [language, rescheduleTarget]);

  // Payment step state & Hybrid verification configuration
  const verificationMode = business.payment.verificationMode ?? 'hybrid';
  const aiAutoApprove = business.payment.aiAutoApprove ?? true;

  // Live gateway status: card is only offered when the real gateway of this language is configured.
  const [gatewayStatus, setGatewayStatus] = useState<{ stripe: boolean; mercadoPago: boolean } | null>(
    null
  );
  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch('/api/payments/stripe/config')
        .then((r) => r.json())
        .catch(() => null),
      fetch('/api/payments/mercadopago/config')
        .then((r) => r.json())
        .catch(() => null),
    ]).then(([stripeCfg, mpCfg]) => {
      if (!alive) return;
      setGatewayStatus({
        stripe: Boolean((stripeCfg as { liveMode?: boolean } | null)?.liveMode),
        mercadoPago: Boolean((mpCfg as { liveMode?: boolean } | null)?.liveMode),
      });
    });
    return () => {
      alive = false;
    };
  }, []);

  const cardGatewayReady = gatewayStatus
    ? language === 'pt-BR'
      ? gatewayStatus.mercadoPago
      : gatewayStatus.stripe
    : false;
  const pixKeyReady = Boolean(business.payment.bankDetails?.accountIdentifier?.trim());

  // Direct WhatsApp contact, used when online payment is not configured yet.
  const businessWhatsappDigits = business.whatsapp.replace(/\D/g, '');
  const businessWhatsappHref = businessWhatsappDigits
    ? `https://wa.me/${businessWhatsappDigits}?text=${encodeURIComponent(
        language === 'pt-BR'
          ? `Olá ${business.name}! Quero confirmar meu horário${
              selectedSlot
                ? ` de ${formatHumanDate(selectedDateISO, language, business.timezone)} às ${selectedSlot.rangeLabel}`
                : ''
            } e combinar o pagamento do sinal.`
          : `¡Hola ${business.name}! Quiero confirmar mi horario${
              selectedSlot
                ? ` del ${formatHumanDate(selectedDateISO, language, business.timezone)} a las ${selectedSlot.rangeLabel}`
                : ''
            } y acordar el pago del anticipo.`
      )}`
    : undefined;
  const bankTransferReady =
    pixKeyReady || Boolean(business.payment.bankDetails?.stripePaymentLink?.trim());
  const businessInBrazil = isBrazilBusiness(business);

  const digitalMethods = useMemo(() => {
    const isAvailable = (method: PaymentMethodId) => {
      if (method === 'card') return cardGatewayReady;
      if (method === 'pix') return (language === 'pt-BR' || businessInBrazil) && pixKeyReady;
      if (method === 'transfer') return bankTransferReady;
      return false;
    };
    const configured: PaymentMethodId[] =
      verificationMode === 'gateway_auto'
        ? (language === 'pt-BR' || businessInBrazil ? ['pix', 'card'] : ['card'])
        : verificationMode === 'ai_receipt'
          ? business.payment.acceptedMethods.filter((m) => m !== 'cash' && m !== 'card')
          : business.payment.acceptedMethods;
    // Only show methods the business really configured. Never invent a method.
    const available = configured.filter((m) => m !== 'cash' && isAvailable(m));
    return available.filter((m, i) => available.indexOf(m) === i);
  }, [
    business.payment.acceptedMethods,
    businessInBrazil,
    language,
    verificationMode,
    cardGatewayReady,
    pixKeyReady,
    bankTransferReady,
  ]);

  const [chosenPaymentMethod, setChosenPaymentMethod] = useState<PaymentMethodId>(
    digitalMethods[0] ?? 'card'
  );

  useEffect(() => {
    if (digitalMethods.length === 0) return;
    if (!digitalMethods.includes(chosenPaymentMethod)) {
      setChosenPaymentMethod(digitalMethods[0]);
    }
  }, [digitalMethods, chosenPaymentMethod]);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);
  const [copiedBankAccount, setCopiedBankAccount] = useState(false);

  // AI Receipt Verification & Live Dynamic Pix state (transfer / pix path)
  const [receiptImage, setReceiptImage] = useState<string | null>(null);
  const [isVerifyingReceipt, setIsVerifyingReceipt] = useState(false);
  const [receiptAudit, setReceiptAudit] = useState<ReceiptVerificationResult | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [gatewayError, setGatewayError] = useState<string | null>(null);
  const [isDynamicPixActive, setIsDynamicPixActive] = useState(false);
  const [stripeCardMode, setStripeCardMode] = useState<StripeCardMode>('demo');
  const receiptInputRef = useRef<HTMLInputElement | null>(null);

  // Confirmation state
  const [confirmedApt, setConfirmedApt] = useState<Appointment | null>(null);
  const [copiedMagic, setCopiedMagic] = useState(false);
  const [coverImgFailed, setCoverImgFailed] = useState(false);
  const [failedServiceImages, setFailedServiceImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setCoverImgFailed(false);
  }, [business.coverImage]);

  useEffect(() => {
    setFailedServiceImages({});
  }, [business.services]);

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
      undefined,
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

  const resetReceiptState = () => {
    setReceiptImage(null);
    setIsVerifyingReceipt(false);
    setReceiptAudit(null);
    setReceiptError(null);
    setGatewayError(null);
    setIsDynamicPixActive(false);
    if (receiptInputRef.current) {
      receiptInputRef.current.value = '';
    }
  };

  useEffect(() => {
    if (chosenPaymentMethod !== 'pix' || language !== 'pt-BR') {
      setIsDynamicPixActive(false);
    }
  }, [chosenPaymentMethod, language]);

  const closeSheetSafely = () => {
    if (isProcessingPayment || isVerifyingReceipt) return;
    releaseActiveHoldNow();
    resetReceiptState();
    setSheetOpen(false);
  };

  const handleSelectSlot = (slot: TimeSlotOption) => {
    releaseActiveHoldNow();
    resetReceiptState();
    setSelectedSlot(slot);
    setFormError(null);
    setSheetStep('details');
    setIsProcessingPayment(false);
    setSheetOpen(true);
  };

  const finalizeAndLockBooking = (
    paidMethod?: PaymentMethodId,
    paymentMeta?: {
      status?: AppointmentStatus;
      paymentStatus?: AppointmentPaymentStatus;
      receiptImage?: string;
      receiptVerification?: ReceiptVerificationResult;
      paymentGatewayRef?: string;
      /** Saved without any payment yet (no method configured). */
      unpaid?: boolean;
    }
  ) => {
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
      clientEmail: business.collectClientEmail ? clientEmail.trim() || undefined : undefined,
      professionalName: resolvedProfessional,
      status: paymentMeta?.status ?? 'confirmada',
      paymentStatus: requiresPaymentNow
        ? (paymentMeta?.paymentStatus ?? 'deposit_paid')
        : 'none',
      paidAmount: requiresPaymentNow && !paymentMeta?.unpaid ? paymentDue.dueNow : undefined,
      paymentMethod:
        requiresPaymentNow && !paymentMeta?.unpaid
          ? paidMethod ?? chosenPaymentMethod
          : undefined,
      receiptImage: paymentMeta?.receiptImage,
      receiptVerification: paymentMeta?.receiptVerification,
      paymentGatewayRef: paymentMeta?.paymentGatewayRef,
      ignoreHoldId: activeHold?.id,
      reservedProducts: selectedReservedProducts.length > 0 ? selectedReservedProducts : undefined,
    });
    setActiveHold(null);
    setSelectedProductsQty({});
    resetReceiptState();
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
      resetReceiptState();
      setActiveHold(holdRes.hold);
      setHoldNowMs(Date.now());
      setSheetStep('payment');
      return;
    }

    finalizeAndLockBooking();
  };

  const handleReceiptFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setReceiptError(null);
    setReceiptAudit(null);
    setGatewayError(null);

    let optimizedDataUrl: string;
    try {
      optimizedDataUrl = await readAndOptimizeImage(file, 1280, 0.88);
    } catch {
      setReceiptError(
        language === 'pt-BR'
          ? 'Selecione uma imagem válida (JPG, PNG ou WebP).'
          : 'Selecciona una imagen válida (JPG, PNG o WebP).'
      );
      return;
    }

    setReceiptImage(optimizedDataUrl);
    setIsVerifyingReceipt(true);

    try {
      const clientKnownHashes = appointments
        .map((a) => a.receiptVerification?.receiptHash)
        .filter((h): h is string => Boolean(h));

      const clientKnownE2eIds = appointments
        .map((a) => a.receiptVerification?.pixEndToEndId)
        .filter((id): id is string => Boolean(id));

      const response = await fetch('/api/payments/verify-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: optimizedDataUrl,
          expectedAmount: paymentDue.dueNow,
          currencySymbol: language === 'pt-BR' ? 'R$' : '$',
          businessName: business.name,
          accountHolder: business.payment.bankDetails?.accountHolder,
          accountIdentifier: business.payment.bankDetails?.accountIdentifier,
          bankName: business.payment.bankDetails?.bankName,
          paymentMethod: chosenPaymentMethod === 'pix' ? 'pix' : 'transfer',
          language,
          todayISO: getLocalDateISO(0, business.timezone),
          clientKnownHashes,
          clientKnownE2eIds,
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | (ReceiptVerificationResult & { error?: string })
        | null;

      if (!response.ok || !payload || !payload.verdict) {
        throw new Error(
          payload?.error ||
            (language === 'pt-BR'
              ? 'Não foi possível verificar o comprovante agora. Tente novamente.'
              : 'No pudimos verificar el comprobante en este momento. Intenta de nuevo.')
        );
      }

      setReceiptAudit(payload);
      logSystemEvent({
        category: 'payment_ai',
        severity:
          payload.verdict === 'rejected'
            ? 'warning'
            : payload.verdict === 'needs_review'
              ? 'warning'
              : 'info',
        action: `ai_receipt_${payload.verdict}`,
        summary: `IA analizó comprobante (${payload.verdict}, ${Math.round(payload.confidence * 100)}%): ${payload.reason}`,
        businessId: business.id,
        businessName: business.name,
        actor: `Cliente · ${clientName.trim() || 'Sin nombre'}`,
      });
    } catch (err) {
      setReceiptAudit(null);
      const errMsg =
        err instanceof Error
          ? err.message
          : language === 'pt-BR'
            ? 'Erro ao conectar com a verificação por IA.'
            : 'Error al conectar con la verificación por IA.';
      setReceiptError(errMsg);
      logSystemEvent({
        category: 'payment_ai',
        severity: 'warning',
        action: 'ai_receipt_error',
        summary: `Error al verificar comprobante con IA: ${errMsg}`,
        businessId: business.id,
        businessName: business.name,
        actor: `Cliente · ${clientName.trim() || 'Sin nombre'}`,
      });
    } finally {
      setIsVerifyingReceipt(false);
    }
  };

  const handlePayAndLock = async () => {
    if (isProcessingPayment || isVerifyingReceipt || isHoldExpired) return;
    setGatewayError(null);

    // Path 1: Instant Gateway (Card Demo Mode) — validated server-side before locking
    // Note: Live Stripe Checkout auto-approves via StripeCheckoutBox, and Stripe Payment Link flows through Path 2 AI audit.
    if (chosenPaymentMethod === 'card' && stripeCardMode === 'demo') {
      setIsProcessingPayment(true);
      try {
        const res = await fetch('/api/payments/gateway-confirm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: paymentDue.dueNow,
            currency: language === 'pt-BR' ? 'BRL' : 'USD',
            language,
            method: 'card',
            holdId: activeHold?.id,
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          gatewayRef?: string;
          error?: string;
        } | null;

        if (!res.ok || !data?.ok || !data.gatewayRef) {
          throw new Error(
            data?.error ||
              (language === 'pt-BR'
                ? 'Não foi possível confirmar o pagamento no servidor.'
                : 'No pudimos confirmar el pago en el servidor.')
          );
        }

        finalizeAndLockBooking('card', {
          status: 'confirmada',
          paymentStatus: 'deposit_paid',
          paymentGatewayRef: data.gatewayRef,
        });
      } catch (err) {
        setGatewayError(
          err instanceof Error
            ? err.message
            : language === 'pt-BR'
              ? 'Erro ao validar o pagamento.'
              : 'Error al validar el pago.'
        );
      } finally {
        setIsProcessingPayment(false);
      }
      return;
    }

    // Path 2: Transfer / Pix with Gemini AI Receipt Verification — ZERO BYPASS
    if (!receiptImage || !receiptAudit || receiptAudit.verdict === 'rejected') {
      return;
    }

    setIsProcessingPayment(true);
    try {
      if (receiptAudit.verdict === 'verified' && aiAutoApprove) {
        // Register receipt fingerprint + Pix E2E ID server-side so this payment cannot be reused
        await fetch('/api/payments/mark-receipt-used', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            receiptHash: receiptAudit.receiptHash,
            pixEndToEndId: receiptAudit.pixEndToEndId ?? undefined,
          }),
        }).catch(() => {
          // Best-effort registration
        });

        finalizeAndLockBooking(chosenPaymentMethod, {
          status: 'confirmada',
          paymentStatus: 'deposit_paid',
          receiptImage,
          receiptVerification: receiptAudit,
        });
      } else {
        // Needs quick 1-tap owner approval (either AI flagged needs_review or owner disabled auto-approve)
        finalizeAndLockBooking(chosenPaymentMethod, {
          status: 'pendiente_pago',
          paymentStatus: 'pending_review',
          receiptImage,
          receiptVerification: receiptAudit,
        });
      }
    } finally {
      setIsProcessingPayment(false);
    }
  };

  // No online method configured: keep the client's slot in the agenda as pending payment.
  const handleSavePendingPayment = () => {
    if (isProcessingPayment) return;
    setIsProcessingPayment(true);
    try {
      finalizeAndLockBooking(undefined, {
        status: 'pendiente_pago',
        paymentStatus: 'none',
        unpaid: true,
      });
    } finally {
      setIsProcessingPayment(false);
    }
  };

  const handleCopyMagicLink = async () => {
    if (!confirmedApt) return;
    const url = buildPublicUrl(`/cita/${confirmedApt.token}`);
    await copyToClipboard(url);
    setCopiedMagic(true);
    window.setTimeout(() => setCopiedMagic(false), 2200);
  };

  const handleCopyPixCode = async () => {
    const pixTarget =
      business.payment.bankDetails?.accountIdentifier?.trim() ||
      '00020126580014BR.GOV.BCB.PIX0136turno-demo-pix-reserva52040000';
    await copyToClipboard(pixTarget);
    setCopiedPix(true);
    window.setTimeout(() => setCopiedPix(false), 2000);
  };

  const handleCopyBankAccount = async () => {
    const acct = business.payment.bankDetails?.accountIdentifier?.trim();
    if (!acct) return;
    await copyToClipboard(acct);
    setCopiedBankAccount(true);
    window.setTimeout(() => setCopiedBankAccount(false), 2000);
  };

  // Must remain above all early returns to preserve React hook call order (#310)
  const bookingRootRef = useRef<HTMLElement | null>(null);
  useShowcaseChoreography(bookingRootRef, [business.id, business.niche, showLanding]);
  useStaggerEntrance(bookingRootRef, [business.id, business.niche, showLanding, selectedDateISO], {
    selector: '.niche-slot-btn',
    y: 8,
    stagger: 0.02,
    duration: 0.3,
  });

  // --- SUSPENDED OR EXPIRED SUBSCRIPTION VIEW ---
  if (
    business.status === 'suspended' ||
    (business.id !== 'biz-demo' && business.subscriptionStatus === 'expired')
  ) {
    const waDigits = business.whatsapp.replace(/\D/g, '');
    const waHref = waDigits
      ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
          language === 'pt-BR'
            ? `Olá ${business.name}, vi que a agenda online está pausada e gostaria de consultar horários.`
            : `Hola ${business.name}, vi que la agenda online está pausada y me gustaría consultar horarios.`
        )}`
      : undefined;

    return (
      <main
        data-niche={business.niche}
        className="niche-canvas relative min-h-dvh px-4 pt-12 pb-28 flex items-center justify-center"
      >
        <div className="absolute top-3 right-3 sm:top-4 sm:right-6 z-30">
          <LanguageSwitcher variant="niche" />
        </div>
        <div className="w-full max-w-md niche-surface niche-card-radius p-6 sm:p-8 text-center space-y-5">
          <div
            className={`mx-auto flex h-12 w-12 items-center justify-center niche-inner-radius border ${
              isLight
                ? 'bg-amber-50 border-amber-200 text-amber-700'
                : 'bg-amber-500/15 border-amber-400/30 text-amber-300'
            }`}
          >
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <p
              className={`text-xs font-medium ${
                isLight ? 'text-amber-700' : 'text-amber-300'
              }`}
            >
              {business.name}
            </p>
            <h1 className="niche-display text-2xl font-semibold text-[var(--niche-text)]">
              {language === 'pt-BR'
                ? 'Agenda pausada temporariamente'
                : 'Agenda pausada temporalmente'}
            </h1>
            <p className="text-sm text-[var(--niche-text-muted)] leading-relaxed">
              {business.status === 'suspended' && business.suspensionReason
                ? business.suspensionReason
                : language === 'pt-BR'
                  ? 'Os agendamentos online estão pausados no momento. Fale direto pelo WhatsApp para consultar horários disponíveis.'
                  : 'Las reservas online están pausadas por el momento. Escribe directo por WhatsApp para consultar horarios disponibles.'}
            </p>
          </div>
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[50px] px-4 w-full niche-btn-radius bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors shadow-lg shadow-emerald-900/30"
            >
              <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {language === 'pt-BR'
                  ? `Falar no WhatsApp com ${business.name}`
                  : `Hablar por WhatsApp con ${business.name}`}
              </span>
            </a>
          )}
        </div>
      </main>
    );
  }

  // --- OPTIONAL OWNER LANDING PAGE (presentation) ---
  if (showLanding && business.landingPage?.enabled && !rescheduleToken) {
    return (
      <BusinessLandingPage business={business} language={language} onBook={enterBooking} />
    );
  }

  // --- CONFIRMATION VIEW WITH MAGIC LINK ---
  if (confirmedApt) {
    const magicUrl = buildPublicUrl(`/cita/${confirmedApt.token}`);
    const wasRescheduled = confirmedApt.status === 'reagendada';
    const isPendingReview = confirmedApt.status === 'pendiente_pago';
    const isPendingPayment = isPendingReview && !confirmedApt.receiptImage && !confirmedApt.paidAmount;
    const confirmedRange = formatTimeRange(confirmedApt.time, confirmedApt.endTime);
    const clientWhatsappDigits = confirmedApt.clientWhatsapp.replace(/\D/g, '');
    const selfWhatsappMessage = t.booking.confirmed.whatsappSelfText(
      business.name,
      confirmedApt.serviceName,
      formatHumanDate(confirmedApt.dateISO, language, business.timezone),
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
          <div className="mb-3 flex justify-end">
            <LanguageSwitcher variant="niche" />
          </div>
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={nicheMotion.spring}
            className="niche-surface niche-card-radius relative overflow-hidden p-6 sm:p-8"
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--niche-accent)]/55 to-transparent" />
            <div className="flex items-center gap-3.5">
              <div
                className={`relative flex h-12 w-12 shrink-0 items-center justify-center niche-inner-radius border ${
                  isPendingReview
                    ? isLight
                      ? 'bg-amber-50 border-amber-200 text-amber-700'
                      : 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                    : 'bg-[var(--niche-accent-soft-strong)] border-[var(--niche-accent-border-subtle)] text-[var(--niche-accent)]'
                }`}
              >
                {!isPendingReview && <NicheConfirmationBurst niche={business.niche} />}
                <motion.span
                  initial={prefersReducedMotion ? false : { scale: 0.4, rotate: -18 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={nicheMotion.spring}
                  className="relative z-10 flex items-center justify-center"
                >
                  {isPendingReview ? (
                    <Clock className="h-6 w-6" aria-hidden="true" />
                  ) : (
                    <Check className="h-6 w-6" aria-hidden="true" />
                  )}
                </motion.span>
              </div>
              <div>
                <p
                  className={`text-xs font-medium ${
                    isPendingReview
                      ? isLight
                        ? 'text-amber-700'
                        : 'text-amber-300'
                      : 'text-[var(--niche-accent)]'
                  }`}
                >
                  {isPendingReview
                    ? isPendingPayment
                      ? t.booking.confirmed.pendingPaymentKicker
                      : t.booking.confirmed.pendingKicker
                    : wasRescheduled
                      ? t.booking.confirmed.rescheduledKicker
                      : nicheVoice.passHeaderTag}
                </p>
                <h1 className="niche-display text-2xl sm:text-3xl font-semibold text-[var(--niche-text)]">
                  {isPendingReview
                    ? t.booking.confirmed.pendingGreeting(confirmedApt.clientName.split(' ')[0])
                    : nicheVoice.confirmGreeting(confirmedApt.clientName.split(' ')[0])}
                </h1>
              </div>
            </div>

            {isPendingPayment ? (
              <div
                className={`mt-5 niche-inner-radius border px-4 py-3.5 ${
                  isLight
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-amber-500/12 border-amber-400/30 text-amber-100'
                }`}
              >
                <p className="text-xs leading-relaxed">
                  {t.booking.confirmed.pendingPaymentBanner}
                </p>
              </div>
            ) : isPendingReview && confirmedApt.paidAmount && confirmedApt.paymentMethod ? (
              <div
                className={`mt-5 niche-inner-radius border px-4 py-3.5 space-y-1.5 ${
                  isLight
                    ? 'bg-amber-50 border-amber-200'
                    : 'bg-amber-500/12 border-amber-400/30'
                }`}
              >
                <div
                  className={`flex items-center gap-2 text-xs sm:text-sm font-semibold ${
                    isLight ? 'text-amber-900' : 'text-amber-200'
                  }`}
                >
                  <Clock
                    className={`h-4 w-4 shrink-0 ${
                      isLight ? 'text-amber-600' : 'text-amber-300'
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {t.booking.confirmed.pendingBadge(
                      formatCurrency(confirmedApt.paidAmount, language),
                      PAYMENT_METHOD_LABELS[language][confirmedApt.paymentMethod]
                    )}
                  </span>
                </div>
                <p
                  className={`text-xs leading-relaxed ${
                    isLight ? 'text-amber-800' : 'text-amber-100/80'
                  }`}
                >
                  {t.booking.confirmed.pendingBanner}
                </p>
              </div>
            ) : (
              confirmedApt.paymentStatus !== 'none' &&
              confirmedApt.paidAmount &&
              confirmedApt.paymentMethod && (
                <div
                  className={`mt-5 niche-inner-radius border px-4 py-3 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2 ${
                    isLight
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-emerald-500/10 border-emerald-400/25 text-emerald-200'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <ShieldCheck
                      className={`h-4 w-4 shrink-0 ${
                        isLight ? 'text-emerald-600' : 'text-emerald-300'
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {t.booking.confirmed.paymentBadgePaid(
                        formatCurrency(confirmedApt.paidAmount, language),
                        PAYMENT_METHOD_LABELS[language][confirmedApt.paymentMethod]
                      )}
                    </span>
                  </span>
                  {confirmedApt.receiptVerification?.verdict === 'verified' && (
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                        isLight ? 'text-emerald-700' : 'text-emerald-300'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {t.admin.paymentVerify.aiVerifiedTag(
                          confirmedApt.receiptVerification.confidence
                        )}
                      </span>
                    </span>
                  )}
                </div>
              )
            )}

            <div className="mt-5 niche-subcard niche-inner-radius p-4 sm:p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-[var(--niche-text-muted)]">{business.name}</div>
                  <div className="text-base font-semibold text-[var(--niche-text)] mt-0.5">
                    {confirmedApt.serviceName}
                  </div>
                  {confirmedApt.professionalName && (
                    <div className="mt-1 text-xs text-[var(--niche-text-secondary)] inline-flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                      <span>{confirmedApt.professionalName}</span>
                    </div>
                  )}
                </div>
                <div className="font-mono text-base font-semibold text-[var(--niche-accent)] tabular-nums shrink-0">
                  {formatCurrency(confirmedApt.price, language)}
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--niche-border)] flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[var(--niche-text-secondary)] tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-[var(--niche-accent)]" />
                  <span>{formatHumanDate(confirmedApt.dateISO, language, business.timezone)}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono">
                  <Clock className="h-4 w-4 text-[var(--niche-accent)]" />
                  <span>
                    {confirmedRange} · {formatDuration(confirmedApt.durationMin, language)}
                  </span>
                </span>
              </div>

              {confirmedApt.reservedProducts && confirmedApt.reservedProducts.length > 0 && (
                <div className="pt-3 border-t border-[var(--niche-border)] space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--niche-text)]">
                    <span className="inline-flex items-center gap-1.5 text-[var(--niche-accent)]">
                      <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {language === 'pt-BR'
                          ? 'Produtos reservados para retirar na visita'
                          : 'Productos apartados para recoger en tu cita'}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums text-[var(--niche-accent)]">
                      {formatCurrency(
                        confirmedApt.productsTotal ??
                          confirmedApt.reservedProducts.reduce(
                            (sum, p) => sum + p.price * p.quantity,
                            0
                          ),
                        language
                      )}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {confirmedApt.reservedProducts.map((rp) => (
                      <div
                        key={rp.productId}
                        className="flex items-center justify-between gap-2 text-xs text-[var(--niche-text-secondary)] tabular-nums"
                      >
                        <span className="truncate">
                          {rp.quantity}× {rp.name}
                        </span>
                        <span className="font-mono shrink-0">
                          {formatCurrency(rp.price * rp.quantity, language)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-[var(--niche-text-muted)]">
                    {language === 'pt-BR'
                      ? 'Pagamento dos produtos na retirada durante o atendimento.'
                      : 'Los productos se pagan al recogerlos en tu cita.'}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-5 niche-inner-radius bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Ticket className="h-4 w-4 text-[var(--niche-accent)]" aria-hidden="true" />
                  <span className="text-sm font-semibold text-[var(--niche-text)]">
                    {t.booking.confirmed.magicTitle}
                  </span>
                </div>
                <span className="text-xs font-medium text-[var(--niche-accent)]">
                  {t.booking.confirmed.magicNoPassword}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[var(--niche-text-secondary)] leading-relaxed">
                {t.booking.confirmed.magicDesc}
              </p>

              <div className="mt-3 font-mono text-xs text-[var(--niche-text)] break-all bg-[var(--niche-surface)] niche-inner-radius px-3.5 py-2.5 border border-[var(--niche-border)]">
                {magicUrl}
              </div>

              <div className="mt-3.5 space-y-2.5">
                <motion.button
                  type="button"
                  whileTap={prefersReducedMotion ? undefined : { scale: nicheMotion.tapScale }}
                  transition={nicheMotion.spring}
                  onClick={() => navigate({ screen: 'magic', token: confirmedApt.token })}
                  className="niche-cta-btn w-full min-h-[52px] niche-btn-radius bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>{t.booking.confirmed.openMagicBtn}</span>
                  <ArrowRight className="h-5 w-5" />
                </motion.button>

                <a
                  href={selfWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`w-full min-h-[50px] niche-btn-radius border text-sm font-semibold flex items-center justify-center gap-2 transition-colors active:scale-[0.98] ${
                    isLight
                      ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-900'
                      : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/35 text-emerald-200'
                  }`}
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.booking.confirmed.sendWhatsappBtn}</span>
                </a>

                <button
                  type="button"
                  onClick={handleCopyMagicLink}
                  className="w-full min-h-[48px] niche-btn-radius bg-[var(--niche-surface)] hover:bg-[var(--niche-surface-hover)] border border-[var(--niche-border-strong)] text-[var(--niche-text)] text-sm font-medium flex items-center justify-center gap-2 transition-colors active:scale-[0.98] cursor-pointer"
                >
                  {copiedMagic ? (
                    <>
                      <Check
                        className={`h-4 w-4 ${isLight ? 'text-emerald-600' : 'text-emerald-300'}`}
                      />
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
                className="min-h-[44px] px-4 text-xs text-[var(--niche-text-muted)] hover:text-[var(--niche-text)] underline underline-offset-4 cursor-pointer"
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
    <main
      ref={bookingRootRef}
      data-niche={business.niche}
      className="niche-canvas relative min-h-dvh pb-28"
    >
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
                <p className="text-xs sm:text-sm font-semibold text-[var(--niche-text)] truncate">
                  {t.booking.reschedulingTitle(rescheduleTarget.clientName)}
                </p>
                <p className="text-[11px] text-[var(--niche-text-muted)] truncate">
                  {t.booking.previousSchedule(
                    formatShortDate(rescheduleTarget.dateISO, language),
                    formatTimeRange(rescheduleTarget.time, rescheduleTarget.endTime)
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <LanguageSwitcher variant="niche" />
              <button
                type="button"
                onClick={() => navigate({ screen: 'magic', token: rescheduleTarget.token })}
                className="min-h-[38px] px-3 niche-btn-radius bg-[var(--niche-surface)] hover:bg-[var(--niche-surface-hover)] border border-[var(--niche-border)] text-xs font-medium text-[var(--niche-text)] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{t.booking.cancelChange}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {!isRescheduleMode && (
        <div className="absolute top-3 right-3 sm:top-4 sm:right-6 z-30">
          <LanguageSwitcher variant="niche" />
        </div>
      )}

      {/* Bespoke Niche Architectural Hero */}
      <NicheBookingHero
        business={business}
        language={language}
        cancelPolicyText={t.common.cancelPolicyShort(business.cancelLimitHours)}
        coverImgFailed={coverImgFailed}
        onCoverImgError={() => setCoverImgFailed(true)}
      />

      {/* Main Responsive Booking Grid */}
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:pt-9">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-start">
          {/* Column 1: Multi-Service Selection */}
          <section className="lg:col-span-5 space-y-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="niche-display text-lg sm:text-xl font-semibold text-[var(--niche-text)]">
                {nicheVoice.serviceStepTitle}
              </h2>
              <span className="text-xs text-[var(--niche-text-muted)]">
                {t.booking.multiServiceHint}
              </span>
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
                    className={`relative overflow-hidden w-full text-left niche-card-radius p-4 sm:p-5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--niche-accent)] border cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--niche-accent-soft)] border-[var(--niche-accent-border)] shadow-[0_12px_28px_-14px_var(--niche-accent-shadow)]'
                        : 'niche-surface hover:bg-[var(--niche-surface-hover)] hover:border-[var(--niche-border-strong)]'
                    }`}
                  >
                    <NicheCardSheen active={isSelected} niche={business.niche} />
                    <div className="relative z-10 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-[var(--niche-accent)] border-[var(--niche-accent)] text-[var(--niche-accent-fg)]'
                              : 'border-[var(--niche-border-strong)] bg-[var(--niche-surface-subtle)]'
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
                        {srv.image && !failedServiceImages[srv.id] && (
                          <div className="h-14 w-14 sm:h-16 sm:w-16 niche-inner-radius overflow-hidden border border-[var(--niche-border)] bg-[var(--niche-surface-subtle)] shrink-0">
                            <img
                              src={srv.image}
                              alt={srv.name}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedServiceImages((prev) => ({ ...prev, [srv.id]: true }))
                              }
                              className="h-full w-full object-cover"
                            />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-base font-semibold text-[var(--niche-text)]">
                            {srv.name}
                          </div>
                          {srv.description && (
                            <p className="mt-1 text-xs sm:text-sm text-[var(--niche-text-muted)] leading-relaxed">
                              {srv.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono text-base font-semibold text-[var(--niche-accent)] tabular-nums">
                          {formatCurrency(srv.price, language)}
                        </div>
                        <div className="mt-0.5 text-xs text-[var(--niche-text-muted)] tabular-nums">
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
              className="relative overflow-hidden niche-surface niche-card-radius border-[var(--niche-accent-border-subtle)] px-4 py-3.5 flex items-center justify-between gap-3"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--niche-accent)]/45 to-transparent" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--niche-text)]">
                  {t.booking.selectedServicesSummary(
                    selectedServices.length,
                    formatDuration(totalDurationMin, language)
                  )}
                </div>
                <div className="text-[11px] text-[var(--niche-text-muted)] truncate mt-0.5">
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
                  <h2 className="niche-display text-lg sm:text-xl font-semibold text-[var(--niche-text)]">
                    {nicheVoice.professionalStepTitle}
                  </h2>
                  <span className="text-xs text-[var(--niche-text-muted)]">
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
                    className={`relative min-h-[54px] px-4 niche-card-radius flex items-center gap-2.5 transition-colors shrink-0 border cursor-pointer ${
                      selectedProfessional === ''
                        ? 'border-[var(--niche-accent-border)] text-[var(--niche-text)]'
                        : 'niche-surface text-[var(--niche-text-secondary)] hover:bg-[var(--niche-surface-hover)]'
                    }`}
                  >
                    {selectedProfessional === '' && (
                      <motion.span
                        layoutId="booking-pro-active-bg"
                        transition={nicheMotion.spring}
                        className="absolute inset-0 niche-card-radius bg-[var(--niche-accent-soft-strong)] shadow-[0_8px_22px_-12px_var(--niche-accent-shadow)]"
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
                      <div className="text-[10px] text-[var(--niche-text-muted)] whitespace-nowrap">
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
                        className={`relative min-h-[54px] px-4 niche-card-radius flex items-center gap-2.5 transition-colors shrink-0 border cursor-pointer ${
                          active
                            ? 'border-[var(--niche-accent-border)] text-[var(--niche-text)]'
                            : 'niche-surface text-[var(--niche-text-secondary)] hover:bg-[var(--niche-surface-hover)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="booking-pro-active-bg"
                            transition={nicheMotion.spring}
                            className="absolute inset-0 niche-card-radius bg-[var(--niche-accent-soft-strong)] shadow-[0_8px_22px_-12px_var(--niche-accent-shadow)]"
                          />
                        )}
                        {pro.avatar ? (
                          <img
                            src={pro.avatar}
                            alt={pro.name}
                            className={`relative z-10 h-8 w-8 niche-inner-radius object-cover shrink-0 border transition-colors ${
                              active
                                ? 'border-[var(--niche-accent)]'
                                : 'border-[var(--niche-border-strong)]'
                            }`}
                          />
                        ) : (
                          <span
                            className={`relative z-10 h-8 w-8 niche-inner-radius flex items-center justify-center niche-display text-xs font-semibold shrink-0 transition-colors ${
                              active
                                ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)]'
                                : 'bg-[var(--niche-surface-subtle)] text-[var(--niche-text)] border border-[var(--niche-border)]'
                            }`}
                          >
                            {initials}
                          </span>
                        )}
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
                <h2 className="niche-display text-lg sm:text-xl font-semibold text-[var(--niche-text)]">
                  {t.booking.stepDay(dayStepNum)}
                </h2>
                <span className="text-xs text-[var(--niche-text-muted)] capitalize">
                  {formatHumanDate(selectedDateISO, language, business.timezone)}
                </span>
              </div>

              <div
                className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0"
                role="listbox"
                aria-label={t.booking.stepDay(dayStepNum)}
              >
                {upcomingDays.map((day) => {
                  const hasRoom = day.enabled && day.availableCount > 0;
                  const isSelected = day.dateISO === selectedDateISO && day.enabled;
                  return (
                    <motion.button
                      key={day.dateISO}
                      type="button"
                      disabled={!day.enabled}
                      whileHover={
                        day.enabled && !isSelected && !prefersReducedMotion
                          ? { y: -2 }
                          : undefined
                      }
                      whileTap={
                        day.enabled && !prefersReducedMotion
                          ? { scale: nicheMotion.tapScale }
                          : undefined
                      }
                      transition={nicheMotion.spring}
                      onClick={() => {
                        setSelectedDateISO(day.dateISO);
                        setSelectedSlot(null);
                      }}
                      className={`relative min-w-[70px] min-h-[84px] niche-card-radius px-2.5 py-2.5 flex flex-col items-center justify-between transition-colors duration-150 shrink-0 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--niche-accent)] ${
                        !day.enabled
                          ? 'bg-[var(--niche-surface-subtle)] border-[var(--niche-border)] text-[var(--niche-text-muted)] opacity-40 cursor-not-allowed'
                          : isSelected
                            ? 'border-[var(--niche-accent)] text-[var(--niche-accent-fg)] cursor-pointer'
                            : !hasRoom
                              ? 'bg-[var(--niche-surface-subtle)] border-[var(--niche-border)] text-[var(--niche-text-muted)] opacity-65 hover:opacity-90 cursor-pointer'
                              : 'niche-surface text-[var(--niche-text)] hover:bg-[var(--niche-surface-hover)] hover:border-[var(--niche-border-strong)] cursor-pointer'
                      }`}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="booking-day-active-bg"
                          transition={nicheMotion.spring}
                          className="absolute inset-0 niche-card-radius bg-[var(--niche-accent)] shadow-[0_10px_26px_-6px_var(--niche-accent-shadow)]"
                        />
                      )}
                      <span
                        className={`relative z-10 text-[11px] font-medium ${
                          isSelected
                            ? 'opacity-85'
                            : 'text-[var(--niche-text-muted)]'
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
                            ? 'opacity-85 font-semibold'
                            : 'text-[var(--niche-text-muted)]'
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
            <div className="niche-surface niche-card-radius relative overflow-hidden p-5 sm:p-6 space-y-4">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--niche-accent)]/40 to-transparent" />
              <div className="space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="niche-display text-lg sm:text-xl font-semibold text-[var(--niche-text)]">
                    {t.booking.stepTime(timeStepNum)}
                  </h2>
                  <span className="text-xs text-[var(--niche-accent)] font-semibold tabular-nums">
                    {formatDuration(totalDurationMin, language)} ·{' '}
                    {t.booking.slotsCount(freeSlots.length)}
                  </span>
                </div>
                <p className="text-xs text-[var(--niche-text-muted)]">
                  {nicheVoice.slotPromptHint}
                </p>
              </div>

              {!anyDayHasSlots ? (
                <div
                  role="alert"
                  className={`niche-inner-radius border p-5 text-center space-y-2 ${
                    isLight
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-amber-500/10 border-amber-400/30 text-amber-100'
                  }`}
                >
                  <p className="text-sm font-semibold">
                    {language === 'pt-BR'
                      ? `Não há espaço livre de ${formatDuration(totalDurationMin, language)} nos próximos dias`
                      : `No hay espacio libre de ${formatDuration(totalDurationMin, language)} en los próximos días`}
                  </p>
                  <p className="text-xs opacity-80">{t.booking.noDaysAvailable}</p>
                </div>
              ) : freeSlots.length === 0 ? (
                <div
                  role="alert"
                  className={`niche-inner-radius border p-5 text-center space-y-3 ${
                    isLight
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-amber-500/10 border-amber-400/30 text-amber-100'
                  }`}
                >
                  <div className="space-y-1">
                    <p className="text-sm font-semibold">
                      {language === 'pt-BR'
                        ? `Não há espaço de ${formatDuration(totalDurationMin, language)} disponível neste dia`
                        : `No hay espacio de ${formatDuration(totalDurationMin, language)} disponible en este día`}
                    </p>
                    <p className="text-xs opacity-85 leading-relaxed">
                      {language === 'pt-BR'
                        ? 'Os horários livres de hoje não comportam a duração total dos serviços escolhidos. Escolha outra data ou reduza os serviços.'
                        : 'Los huecos disponibles de este día no alcanzan para la duración total de los servicios elegidos. Elige otra fecha o ajusta los servicios.'}
                    </p>
                  </div>
                  {(() => {
                    const nextAvailableDay = upcomingDays.find(
                      (d) => d.enabled && d.availableCount > 0 && d.dateISO !== selectedDateISO
                    );
                    if (!nextAvailableDay) return null;
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDateISO(nextAvailableDay.dateISO);
                          setSelectedSlot(null);
                        }}
                        className="min-h-[42px] px-4 niche-btn-radius bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {language === 'pt-BR'
                          ? `Ver próximo dia livre (${nextAvailableDay.weekdayShort} ${nextAvailableDay.dayNumber})`
                          : `Ver próximo día libre (${nextAvailableDay.weekdayShort} ${nextAvailableDay.dayNumber})`}
                      </button>
                    );
                  })()}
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
                        className={`niche-slot-btn niche-slot-radius min-h-[50px] px-3 font-mono text-xs sm:text-sm font-medium tabular-nums whitespace-nowrap border flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--niche-accent)] cursor-pointer ${
                          isPicked
                            ? 'bg-[var(--niche-accent)] border-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold shadow-[0_8px_22px_-8px_var(--niche-accent-shadow)]'
                            : 'bg-[var(--niche-surface-subtle)] hover:bg-[var(--niche-accent-soft-strong)] hover:border-[var(--niche-accent-border)] border-[var(--niche-border)] text-[var(--niche-text)]'
                        }`}
                      >
                        {slot.rangeLabel}
                      </motion.button>
                    );
                  })}
                </div>
              )}

              <div className="pt-3 border-t border-[var(--niche-border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--niche-text-muted)]">
                <span className="truncate max-w-full">
                  {t.booking.selectedSummary}{' '}
                  <strong className="text-[var(--niche-text)]">
                    {selectedServices.map((s) => s.name).join(' + ')}
                  </strong>
                  {showProfessionals && (
                    <>
                      {' · '}
                      <span>{selectedProfessional || t.common.anyProfessional}</span>
                    </>
                  )}
                </span>
                <span className="tabular-nums font-semibold text-[var(--niche-accent)]">
                  {formatDuration(totalDurationMin, language)} ·{' '}
                  <AnimatedMoneyFigure value={totalPrice} language={language} />
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Optional Retail Product Storefront Showcase (Auto-Formatted 4:3 Studio Cards) */}
        {availableProducts.length > 0 && (
          <section className="mt-8 sm:mt-10 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShoppingBag
                  className="h-4 w-4 text-[var(--niche-accent)] shrink-0"
                  aria-hidden="true"
                />
                <h2 className="niche-display text-lg sm:text-xl font-semibold text-[var(--niche-text)]">
                  {language === 'pt-BR'
                    ? 'Reserve produtos para retirar na sua visita'
                    : 'Aparta productos para recoger en tu cita'}
                </h2>
              </div>
              <span className="text-xs text-[var(--niche-text-muted)]">
                {selectedProductsCount > 0
                  ? language === 'pt-BR'
                    ? `${selectedProductsCount} selecionado(s) · ${formatCurrency(selectedProductsTotal, language)}`
                    : `${selectedProductsCount} apartado(s) · ${formatCurrency(selectedProductsTotal, language)}`
                  : language === 'pt-BR'
                    ? 'Opcional · Pague ao retirar no local'
                    : 'Opcional · Pagas al recoger en el local'}
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
              {availableProducts.map((prod) => {
                const qty = selectedProductsQty[prod.id] ?? 0;
                const isPicked = qty > 0;
                const isLowStock = prod.stock <= 3;
                return (
                  <article
                    key={prod.id}
                    className={`niche-card-radius overflow-hidden flex flex-col border transition-all duration-200 hover:-translate-y-0.5 ${
                      isPicked
                        ? 'bg-[var(--niche-accent-soft)] border-[var(--niche-accent-border)] shadow-[0_12px_28px_-14px_var(--niche-accent-shadow)]'
                        : 'niche-surface hover:border-[var(--niche-border-strong)]'
                    }`}
                  >
                    {/* Uniform 4:3 Studio Product Frame (auto-loops as GIF when 2+ photos) */}
                    <div className="aspect-[4/3] w-full bg-[#14161e] overflow-hidden">
                      <ProductMediaReel
                        image={prod.image}
                        images={prod.images}
                        intervalMs={prod.reelIntervalMs}
                        alt={prod.name}
                        fallback={
                          <div className="h-full w-full flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-[var(--niche-accent-soft)] via-[var(--niche-surface-subtle)] to-transparent text-[var(--niche-text-muted)]">
                            <Package
                              className="h-7 w-7 text-[var(--niche-accent)] opacity-75"
                              aria-hidden="true"
                            />
                          </div>
                        }
                      />
                    </div>

                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1">
                        <h3 className="text-xs sm:text-sm font-semibold text-[var(--niche-text)] leading-snug line-clamp-2">
                          {prod.name}
                        </h3>
                        {prod.description && (
                          <p className="text-[11px] text-[var(--niche-text-muted)] line-clamp-2 leading-relaxed">
                            {prod.description}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-sm sm:text-base font-semibold text-[var(--niche-accent)] tabular-nums">
                            {formatCurrency(prod.price, language)}
                          </span>
                          <span
                            className={`text-[10px] sm:text-[11px] font-medium tabular-nums ${
                              isLowStock
                                ? isLight
                                  ? 'text-amber-700'
                                  : 'text-amber-300'
                                : 'text-[var(--niche-text-muted)]'
                            }`}
                          >
                            {isLowStock
                              ? language === 'pt-BR'
                                ? `Restam ${prod.stock}`
                                : `Quedan ${prod.stock}`
                              : language === 'pt-BR'
                                ? 'Disponível'
                                : 'Disponible'}
                          </span>
                        </div>

                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => adjustSelectedProduct(prod.id, 1, prod.stock)}
                            className="w-full min-h-[38px] px-3 niche-slot-radius bg-[var(--niche-surface-subtle)] hover:bg-[var(--niche-accent)] hover:text-[var(--niche-accent-fg)] border border-[var(--niche-border-strong)] hover:border-[var(--niche-accent)] text-xs font-semibold text-[var(--niche-text)] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{language === 'pt-BR' ? 'Reservar' : 'Apartar'}</span>
                          </button>
                        ) : (
                          <div className="w-full min-h-[38px] niche-slot-radius bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] flex items-center justify-between px-1.5">
                            <button
                              type="button"
                              onClick={() => adjustSelectedProduct(prod.id, -1, prod.stock)}
                              aria-label={language === 'pt-BR' ? 'Remover 1' : 'Quitar 1'}
                              className="h-7 w-7 rounded-lg hover:bg-black/15 flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="font-mono text-xs font-bold tabular-nums">
                              {qty} {language === 'pt-BR' ? 'no carrinho' : 'apartado(s)'}
                            </span>
                            <button
                              type="button"
                              disabled={qty >= prod.stock}
                              onClick={() => adjustSelectedProduct(prod.id, 1, prod.stock)}
                              aria-label={language === 'pt-BR' ? 'Adicionar 1' : 'Agregar 1'}
                              className="h-7 w-7 rounded-lg hover:bg-black/15 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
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
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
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
              className="relative w-full sm:max-w-md niche-surface-strong rounded-t-3xl sm:niche-card-radius p-5 sm:p-6 pb-8 sm:pb-6 shadow-2xl max-h-[92dvh] overflow-y-auto overflow-x-hidden"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--niche-accent)]/55 to-transparent" />
              <div className="w-10 h-1 bg-[var(--niche-border-strong)] rounded-full mx-auto mb-5 sm:hidden" />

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
                    className="niche-display text-lg sm:text-xl font-semibold text-[var(--niche-text)] mt-0.5 leading-snug"
                  >
                    {selectedServices.map((s) => s.name).join(' + ')}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--niche-text-muted)] tabular-nums">
                    {formatHumanDate(selectedDateISO, language, business.timezone)} ·{' '}
                    <span className="font-mono text-[var(--niche-text)] font-medium">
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
                  className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center niche-inner-radius text-[var(--niche-text-muted)] hover:text-[var(--niche-text)] hover:bg-[var(--niche-surface-hover)] cursor-pointer"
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
                      <div
                        className={`niche-inner-radius border px-3.5 py-2.5 text-xs ${
                          isLight
                            ? 'bg-rose-50 border-rose-200 text-rose-800'
                            : 'bg-rose-500/12 border-rose-400/25 text-rose-200'
                        }`}
                      >
                        {formError}
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="client-name"
                        className="block text-xs font-medium text-[var(--niche-text-secondary)] mb-1.5"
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
                        className="w-full min-h-[52px] niche-inner-radius bg-[var(--niche-surface-subtle)] border border-[var(--niche-border-strong)] px-4 text-base text-[var(--niche-text)] placeholder:text-[var(--niche-text-muted)] focus:outline-none focus:border-[var(--niche-accent)] focus:ring-1 focus:ring-[var(--niche-accent)]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="client-wa"
                        className="block text-xs font-medium text-[var(--niche-text-secondary)] mb-1.5"
                      >
                        {t.booking.clientWhatsappLabel}
                      </label>
                      <div className="flex items-stretch gap-2">
                        <select
                          aria-label={t.create.whatsappCountryAria}
                          value={clientCountryCode}
                          onChange={(e) => setClientCountryCode(e.target.value)}
                          className="h-[52px] leading-normal w-[108px] shrink-0 niche-inner-radius bg-[var(--niche-surface-subtle)] border border-[var(--niche-border-strong)] px-2.5 font-mono text-sm text-[var(--niche-text)] focus:outline-none focus:border-[var(--niche-accent)]"
                        >
                          {COUNTRY_CODES.map((c) => (
                            <option
                              key={`${c.iso}-${c.code}`}
                              value={c.code}
                              className={isLight ? 'bg-white text-slate-900' : 'bg-[#11131B] text-white'}
                            >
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
                          className="flex-1 min-w-0 min-h-[52px] niche-inner-radius bg-[var(--niche-surface-subtle)] border border-[var(--niche-border-strong)] px-4 text-base text-[var(--niche-text)] placeholder:text-[var(--niche-text-muted)] focus:outline-none focus:border-[var(--niche-accent)] focus:ring-1 focus:ring-[var(--niche-accent)]"
                        />
                      </div>
                    </div>

                    {business.collectClientEmail && (
                      <div>
                        <label
                          htmlFor="client-email"
                          className="block text-xs font-medium text-[var(--niche-text-secondary)] mb-1.5"
                        >
                          {language === 'pt-BR'
                            ? 'E-mail (opcional · para confirmação e calendário .ics)'
                            : 'Correo electrónico (opcional · para confirmación y calendario .ics)'}
                        </label>
                        <input
                          id="client-email"
                          type="email"
                          inputMode="email"
                          value={clientEmail}
                          onChange={(e) => setClientEmail(e.target.value)}
                          placeholder={language === 'pt-BR' ? 'voce@email.com' : 'tu@correo.com'}
                          className="w-full min-h-[52px] niche-inner-radius bg-[var(--niche-surface-subtle)] border border-[var(--niche-border-strong)] px-4 text-base text-[var(--niche-text)] placeholder:text-[var(--niche-text-muted)] focus:outline-none focus:border-[var(--niche-accent)] focus:ring-1 focus:ring-[var(--niche-accent)]"
                        />
                      </div>
                    )}

                    {/* Reserved products summary preview */}
                    {selectedReservedProducts.length > 0 && (
                      <div className="niche-subcard niche-inner-radius p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2 font-semibold text-[var(--niche-text)]">
                          <span className="inline-flex items-center gap-1.5 text-[var(--niche-accent)]">
                            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {language === 'pt-BR'
                                ? 'Produtos reservados (retirar na visita)'
                                : 'Productos apartados (recoges en tu cita)'}
                            </span>
                          </span>
                          <span className="font-mono tabular-nums text-[var(--niche-accent)]">
                            {formatCurrency(selectedProductsTotal, language)}
                          </span>
                        </div>
                        <div className="space-y-1">
                          {selectedReservedProducts.map((rp) => (
                            <div
                              key={rp.productId}
                              className="flex items-center justify-between gap-2 text-[var(--niche-text-secondary)] tabular-nums"
                            >
                              <span className="truncate">
                                {rp.quantity}× {rp.name}
                              </span>
                              <span className="font-mono shrink-0">
                                {formatCurrency(rp.price * rp.quantity, language)}
                              </span>
                            </div>
                          ))}
                        </div>
                        <p className="text-[11px] text-[var(--niche-text-muted)] pt-1 border-t border-[var(--niche-border)]">
                          {language === 'pt-BR'
                            ? 'Você paga os produtos ao retirar no local.'
                            : 'Los productos se pagan al recogerlos en el local.'}
                        </p>
                      </div>
                    )}

                    {/* Payment breakdown preview */}
                    {requiresPaymentNow && (
                      <div className="niche-subcard niche-inner-radius p-4 space-y-2 text-xs">
                        <div className="flex items-center justify-between text-[var(--niche-text-muted)] tabular-nums">
                          <span>{t.booking.paymentSummaryTotal}</span>
                          <span>{formatCurrency(totalPrice, language)}</span>
                        </div>
                        <div className="flex items-center justify-between text-[var(--niche-text)] font-semibold text-sm tabular-nums">
                          <span>{t.booking.paymentDueNowDeposit}</span>
                          <span className="font-mono text-[var(--niche-accent)]">
                            {formatCurrency(paymentDue.dueNow, language)}
                          </span>
                        </div>
                        {paymentDue.remainingAtVenue > 0 && (
                          <div className="flex items-center justify-between text-[var(--niche-text-muted)] tabular-nums pt-1 border-t border-[var(--niche-border)]">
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
                      className="niche-cta-btn w-full min-h-[54px] niche-btn-radius bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <span>
                        {isRescheduleMode
                          ? t.booking.confirmRescheduleBtn
                          : requiresPaymentNow
                            ? t.booking.continueToPaymentBtn(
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
                      <div
                        className={`niche-inner-radius border p-4 space-y-3 ${
                          isLight
                            ? 'bg-rose-50 border-rose-200'
                            : 'bg-rose-500/12 border-rose-400/30'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <AlertTriangle
                            className={`h-5 w-5 shrink-0 mt-0.5 ${
                              isLight ? 'text-rose-600' : 'text-rose-300'
                            }`}
                            aria-hidden="true"
                          />
                          <div className="space-y-1">
                            <div
                              className={`text-sm font-semibold ${
                                isLight ? 'text-rose-900' : 'text-rose-100'
                              }`}
                            >
                              {t.booking.hold.expiredTitle}
                            </div>
                            <p
                              className={`text-xs leading-relaxed ${
                                isLight ? 'text-rose-700' : 'text-rose-200/85'
                              }`}
                            >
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
                          className="w-full min-h-[46px] niche-btn-radius bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold text-sm cursor-pointer"
                        >
                          {t.booking.hold.pickAnotherBtn}
                        </button>
                      </div>
                    ) : (
                      <>
                        {holdCountdown && (
                          <div
                            className={`niche-inner-radius p-3.5 border flex items-center justify-between gap-3 ${
                              holdCountdown.remainingMs <= 120_000
                                ? isLight
                                  ? 'bg-amber-50 border-amber-200'
                                  : 'bg-amber-500/12 border-amber-400/30'
                                : isLight
                                  ? 'bg-emerald-50 border-emerald-200'
                                  : 'bg-emerald-500/10 border-emerald-400/25'
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <Lock
                                className={`h-4 w-4 shrink-0 mt-0.5 ${
                                  holdCountdown.remainingMs <= 120_000
                                    ? isLight
                                      ? 'text-amber-700'
                                      : 'text-amber-300'
                                    : isLight
                                      ? 'text-emerald-700'
                                      : 'text-emerald-300'
                                }`}
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <div
                                  className={`text-xs font-semibold ${
                                    holdCountdown.remainingMs <= 120_000
                                      ? isLight
                                        ? 'text-amber-900'
                                        : 'text-amber-100'
                                      : isLight
                                        ? 'text-emerald-900'
                                        : 'text-emerald-100'
                                  }`}
                                >
                                  {t.booking.hold.bannerTitle}
                                </div>
                                <p className="text-[11px] text-[var(--niche-text-secondary)] leading-relaxed mt-0.5">
                                  {t.booking.hold.bannerDesc}
                                </p>
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <div className="text-[10px] uppercase tracking-wider text-[var(--niche-text-muted)]">
                                {t.booking.hold.timeLeftLabel}
                              </div>
                              <div
                                className={`font-mono text-lg font-bold tabular-nums ${
                                  holdCountdown.remainingMs <= 120_000
                                    ? isLight
                                      ? 'text-amber-700'
                                      : 'text-amber-300'
                                    : isLight
                                      ? 'text-emerald-700'
                                      : 'text-emerald-300'
                                }`}
                              >
                                {holdCountdown.label}
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="niche-inner-radius bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] p-4 flex items-center justify-between gap-3">
                          <div>
                            <div className="text-xs font-medium text-[var(--niche-text)]">
                              {t.booking.paymentDueNowDeposit}
                            </div>
                            <div className="text-[11px] text-[var(--niche-text-muted)] mt-0.5">
                              {t.booking.paymentLockedBanner}
                            </div>
                          </div>
                          <div className="font-mono text-xl font-bold text-[var(--niche-accent)] tabular-nums shrink-0">
                            {formatCurrency(paymentDue.dueNow, language)}
                          </div>
                        </div>

                        {/* Method selector */}
                        <div className="space-y-2">
                          <div className="text-xs font-medium text-[var(--niche-text-secondary)]">
                            {t.booking.choosePaymentMethod}
                          </div>
                          {digitalMethods.length === 0 && (
                            <div className="niche-inner-radius border border-amber-400/40 bg-amber-400/10 p-3.5">
                              <p className="text-xs font-semibold text-[var(--niche-text)]">
                                {t.booking.paymentMissingConfigTitle}
                              </p>
                              <p className="mt-1 text-[11px] leading-relaxed text-[var(--niche-text-muted)]">
                                {t.booking.paymentMissingConfigDesc}
                              </p>
                              {businessWhatsappHref && (
                                <a
                                  href={businessWhatsappHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-3 w-full min-h-[46px] niche-inner-radius bg-emerald-600 hover:bg-emerald-500 px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white transition-colors"
                                >
                                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                                  <span>{t.booking.paymentMissingConfigWhatsapp}</span>
                                </a>
                              )}
                              <button
                                type="button"
                                disabled={isProcessingPayment || isHoldExpired}
                                onClick={handleSavePendingPayment}
                                className="mt-2 w-full min-h-[46px] niche-inner-radius bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-[var(--niche-accent-fg)] transition-colors disabled:opacity-60 cursor-pointer"
                              >
                                {isProcessingPayment ? (
                                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Calendar className="h-4 w-4" aria-hidden="true" />
                                )}
                                <span>{t.booking.paymentMissingConfigSaveBtn}</span>
                              </button>
                            </div>
                          )}
                          <div
                            className={`${digitalMethods.length === 0 ? 'hidden ' : ''}grid gap-2 ${
                              digitalMethods.length === 1
                                ? 'grid-cols-1'
                                : digitalMethods.length === 2
                                  ? 'grid-cols-2'
                                  : 'grid-cols-3'
                            }`}
                          >
                            {digitalMethods.map((method) => {
                              const active = chosenPaymentMethod === method;
                              return (
                                <button
                                  key={method}
                                  type="button"
                                  onClick={() => {
                                    if (chosenPaymentMethod !== method) {
                                      setChosenPaymentMethod(method);
                                      resetReceiptState();
                                    }
                                  }}
                                  className={`min-h-[46px] min-w-0 px-1.5 sm:px-2.5 niche-slot-radius text-[11px] sm:text-xs font-medium flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 border transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] border-[var(--niche-accent)] font-semibold'
                                      : 'bg-[var(--niche-surface-subtle)] border-[var(--niche-border)] text-[var(--niche-text-secondary)] hover:bg-[var(--niche-surface-hover)]'
                                  }`}
                                >
                                  <CheckoutMethodIcon method={method} />
                                  <span className="leading-tight text-center">
                                    {PAYMENT_METHOD_LABELS[language][method]}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* PATH A: STRIPE CARD (LIVE CHECKOUT / OWNER PAYMENT LINK / DEMO PREVIEW) */}
                        {chosenPaymentMethod === 'card' && cardGatewayReady && (
                          <StripeCheckoutBox
                            amount={paymentDue.dueNow}
                            language={language}
                            businessName={business.name}
                            businessSlug={business.slug}
                            description={selectedServices.map((s) => s.name).join(' + ')}
                            customerName={clientName}
                            holdId={activeHold?.id}
                            stripePaymentLink={business.payment.bankDetails?.stripePaymentLink}
                            stripeConnectAccountId={
                              business.payment.bankDetails?.stripeConnectAccountId
                            }
                            isHoldExpired={isHoldExpired}
                            themeMode={nicheCfg.themeMode}
                            cardSimulatedLabel={t.booking.cardSimulatedLabel}
                            gatewayTitle={t.booking.verifyFlow.gatewayTitle}
                            gatewayDesc={t.booking.verifyFlow.gatewayDesc}
                            gatewaySecurityBadge={t.booking.verifyFlow.gatewaySecurityBadge}
                            gatewayError={gatewayError}
                            onModeChange={setStripeCardMode}
                            onAutoApproved={(gatewayRef) => {
                              logSystemEvent({
                                category: 'payment_ai',
                                severity: 'info',
                                action: 'stripe_checkout_approved',
                                summary: `Pago con tarjeta aprobado automáticamente en Stripe (${gatewayRef})`,
                                businessId: business.id,
                                businessName: business.name,
                                actor: `Cliente · ${clientName.trim() || 'Sin nombre'}`,
                              });
                              finalizeAndLockBooking('card', {
                                status: 'confirmada',
                                paymentStatus: 'deposit_paid',
                                paymentGatewayRef: gatewayRef,
                              });
                            }}
                          />
                        )}

                        {/* PATH B: TRANSFER / PIX / OWNER STRIPE PAYMENT LINK (AI RECEIPT VERIFICATION) */}
                        {(chosenPaymentMethod === 'transfer' ||
                          chosenPaymentMethod === 'pix' ||
                          (chosenPaymentMethod === 'card' &&
                            stripeCardMode === 'payment_link')) && (
                          <div className="space-y-3">
                            {/* Step 1: Brazil Real Pix QR (Dynamic Mercado Pago OR Static Banco Central EMV) vs Standard Bank Details */}
                            {chosenPaymentMethod === 'pix' ? (
                              <PixQrCodeBox
                                language={language}
                                pixKey={
                                  (business.payment.bankDetails?.accountIdentifier || '')
                                    .split(' · ')[0]
                                    .trim()
                                }
                                merchantName={
                                  business.payment.bankDetails?.accountHolder || business.name
                                }
                                amount={paymentDue.dueNow}
                                description={selectedServices.map((s) => s.name).join(' + ')}
                                payerName={clientName}
                                holdId={activeHold?.id}
                                verificationMode={verificationMode}
                                isHoldExpired={isHoldExpired}
                                themeMode={nicheCfg.themeMode}
                                onDynamicModeChange={setIsDynamicPixActive}
                                onAutoApproved={(gatewayRef) => {
                                  logSystemEvent({
                                    category: 'payment_ai',
                                    severity: 'info',
                                    action: 'mercadopago_pix_approved',
                                    summary: `Pix Dinâmico aprovado automaticamente pelo Mercado Pago (${gatewayRef})`,
                                    businessId: business.id,
                                    businessName: business.name,
                                    actor: `Cliente · ${clientName.trim() || 'Sin nombre'}`,
                                  });
                                  finalizeAndLockBooking('pix', {
                                    status: 'confirmada',
                                    paymentStatus: 'deposit_paid',
                                    paymentGatewayRef: gatewayRef,
                                  });
                                }}
                              />
                            ) : chosenPaymentMethod !== 'card' ? (
                              <div className="niche-subcard niche-inner-radius p-4 space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-[var(--niche-text)]">
                                    {t.booking.verifyFlow.transferStepTitle}
                                  </span>
                                  {business.payment.bankDetails?.accountIdentifier && (
                                    <button
                                      type="button"
                                      onClick={handleCopyBankAccount}
                                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--niche-accent)] hover:underline shrink-0 cursor-pointer"
                                    >
                                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>
                                        {copiedBankAccount
                                          ? t.booking.verifyFlow.accountCopied
                                          : t.booking.verifyFlow.copyAccountBtn}
                                      </span>
                                    </button>
                                  )}
                                </div>

                                <div className="niche-inner-radius bg-[var(--niche-surface)] border border-[var(--niche-border)] p-3 space-y-1.5 text-xs">
                                  {business.payment.bankDetails?.bankName && (
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[var(--niche-text-muted)]">
                                        {t.admin.paymentVerify.detectedBankLabel}
                                      </span>
                                      <span className="font-medium text-[var(--niche-text)] text-right">
                                        {business.payment.bankDetails.bankName}
                                      </span>
                                    </div>
                                  )}
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[var(--niche-text-muted)]">
                                      {t.admin.paymentVerify.accountHolderLabel}
                                    </span>
                                    <span className="font-medium text-[var(--niche-text)] text-right">
                                      {business.payment.bankDetails?.accountHolder || business.name}
                                    </span>
                                  </div>
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2">
                                    <span className="text-[var(--niche-text-muted)] shrink-0">
                                      {t.admin.paymentVerify.accountIdLabel}
                                    </span>
                                    <span className="font-mono text-[11px] text-[var(--niche-accent)] sm:text-right break-words">
                                      {business.payment.bankDetails?.accountIdentifier ||
                                        t.booking.transferSimulatedLabel}
                                    </span>
                                  </div>
                                  {business.payment.bankDetails?.instructions && (
                                    <p className="pt-1.5 border-t border-[var(--niche-border)] text-[11px] text-[var(--niche-text-muted)] leading-relaxed">
                                      {business.payment.bankDetails.instructions}
                                    </p>
                                  )}
                                </div>
                              </div>
                            ) : null}

                            {/* Step 2: Receipt upload + Gemini Vision AI audit (hidden automatically when Live Dynamic Pix is active) */}
                            {!(chosenPaymentMethod === 'pix' && language === 'pt-BR' && isDynamicPixActive) && (
                              <div className="niche-subcard niche-inner-radius p-4 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-[var(--niche-text)] inline-flex items-center gap-1.5">
                                    <Sparkles
                                      className="h-3.5 w-3.5 text-[var(--niche-accent)]"
                                      aria-hidden="true"
                                    />
                                    <span>{t.booking.verifyFlow.uploadStepTitle}</span>
                                  </span>
                                  {receiptImage && !isVerifyingReceipt && (
                                    <button
                                      type="button"
                                      onClick={() => receiptInputRef.current?.click()}
                                      className="text-[11px] font-medium text-[var(--niche-accent)] hover:underline cursor-pointer"
                                    >
                                      {t.booking.verifyFlow.changeReceiptBtn}
                                    </button>
                                  )}
                                </div>

                                <input
                                  ref={receiptInputRef}
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  onChange={handleReceiptFileChange}
                                  className="hidden"
                                />

                                {!receiptImage ? (
                                  <button
                                    type="button"
                                    onClick={() => receiptInputRef.current?.click()}
                                    className="w-full niche-inner-radius border border-dashed border-[var(--niche-border-strong)] hover:border-[var(--niche-accent-border)] bg-[var(--niche-surface)] hover:bg-[var(--niche-surface-hover)] px-4 py-5 flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-pointer"
                                  >
                                    <div className="flex h-10 w-10 items-center justify-center niche-inner-radius bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] text-[var(--niche-accent)]">
                                      <Upload className="h-5 w-5" aria-hidden="true" />
                                    </div>
                                    <span className="text-xs font-semibold text-[var(--niche-text)]">
                                      {t.booking.verifyFlow.uploadBtn}
                                    </span>
                                    <span className="text-[11px] text-[var(--niche-text-muted)] max-w-xs leading-relaxed">
                                      {t.booking.verifyFlow.uploadHint}
                                    </span>
                                  </button>
                                ) : (
                                  <div className="space-y-3">
                                    {/* Uploaded receipt thumbnail */}
                                    <div className="relative overflow-hidden niche-inner-radius border border-[var(--niche-border)] bg-black/80">
                                      <img
                                        src={receiptImage}
                                        alt={t.booking.verifyFlow.uploadStepTitle}
                                        className="max-h-44 w-full object-contain"
                                      />
                                      {isVerifyingReceipt && (
                                        <div className="absolute inset-0 bg-black/75 backdrop-blur-xs flex flex-col items-center justify-center gap-2 px-4 text-center">
                                          <Loader2 className="h-6 w-6 animate-spin text-[var(--niche-accent)]" />
                                          <div className="text-xs font-semibold text-white">
                                            {t.booking.verifyFlow.analyzingTitle}
                                          </div>
                                          <p className="text-[11px] text-zinc-300 max-w-xs leading-relaxed">
                                            {t.booking.verifyFlow.analyzingDesc}
                                          </p>
                                        </div>
                                      )}
                                    </div>

                                    {/* API / upload error */}
                                    {receiptError && (
                                      <div
                                        className={`niche-inner-radius border p-3 space-y-1.5 ${
                                          isLight
                                            ? 'bg-rose-50 border-rose-200'
                                            : 'bg-rose-500/12 border-rose-400/30'
                                        }`}
                                      >
                                        <div
                                          className={`flex items-start gap-2 text-xs ${
                                            isLight ? 'text-rose-800' : 'text-rose-200'
                                          }`}
                                        >
                                          <XCircle
                                            className={`h-4 w-4 shrink-0 mt-0.5 ${
                                              isLight ? 'text-rose-600' : 'text-rose-300'
                                            }`}
                                          />
                                          <span>{receiptError}</span>
                                        </div>
                                      </div>
                                    )}

                                    {/* Gemini AI Structured Audit Result */}
                                    {receiptAudit && !isVerifyingReceipt && (
                                      <div
                                        className={`niche-inner-radius border p-3.5 space-y-3 ${
                                          receiptAudit.verdict === 'verified'
                                            ? isLight
                                              ? 'bg-emerald-50 border-emerald-200'
                                              : 'bg-emerald-500/10 border-emerald-400/30'
                                            : receiptAudit.verdict === 'needs_review'
                                              ? isLight
                                                ? 'bg-amber-50 border-amber-200'
                                                : 'bg-amber-500/10 border-amber-400/30'
                                              : isLight
                                                ? 'bg-rose-50 border-rose-200'
                                                : 'bg-rose-500/12 border-rose-400/35'
                                        }`}
                                      >
                                        <div className="flex items-start justify-between gap-2">
                                          <div className="flex items-center gap-2 min-w-0">
                                            {receiptAudit.verdict === 'verified' && (
                                              <CheckCircle2
                                                className={`h-4 w-4 shrink-0 ${
                                                  isLight ? 'text-emerald-600' : 'text-emerald-300'
                                                }`}
                                              />
                                            )}
                                            {receiptAudit.verdict === 'needs_review' && (
                                              <Clock
                                                className={`h-4 w-4 shrink-0 ${
                                                  isLight ? 'text-amber-600' : 'text-amber-300'
                                                }`}
                                              />
                                            )}
                                            {receiptAudit.verdict === 'rejected' && (
                                              <XCircle
                                                className={`h-4 w-4 shrink-0 ${
                                                  isLight ? 'text-rose-600' : 'text-rose-300'
                                                }`}
                                              />
                                            )}
                                            <span
                                              className={`text-xs font-semibold ${
                                                receiptAudit.verdict === 'verified'
                                                  ? isLight
                                                    ? 'text-emerald-900'
                                                    : 'text-emerald-200'
                                                  : receiptAudit.verdict === 'needs_review'
                                                    ? isLight
                                                      ? 'text-amber-900'
                                                      : 'text-amber-200'
                                                    : isLight
                                                      ? 'text-rose-900'
                                                      : 'text-rose-200'
                                              }`}
                                            >
                                              {receiptAudit.verdict === 'verified'
                                                ? t.booking.verifyFlow.verdictVerifiedTitle
                                                : receiptAudit.verdict === 'needs_review'
                                                  ? t.booking.verifyFlow.verdictReviewTitle
                                                  : t.booking.verifyFlow.verdictRejectedTitle}
                                            </span>
                                          </div>
                                          <span className="font-mono text-[11px] font-semibold text-[var(--niche-text)] shrink-0 tabular-nums">
                                            {receiptAudit.confidence}%
                                          </span>
                                        </div>

                                        {/* 4-point AI audit matrix */}
                                        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                                          {[
                                            {
                                              label: t.booking.verifyFlow.checkIsReceipt,
                                              ok: receiptAudit.isPaymentReceipt,
                                            },
                                            {
                                              label: t.booking.verifyFlow.checkCompleted,
                                              ok: receiptAudit.paymentCompleted,
                                            },
                                            {
                                              label: t.booking.verifyFlow.checkAmount,
                                              ok: receiptAudit.amountMatches,
                                            },
                                            {
                                              label: t.booking.verifyFlow.checkRecipient,
                                              ok: receiptAudit.recipientMatches,
                                            },
                                          ].map((chk) => (
                                            <div
                                              key={chk.label}
                                              className={`rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 border ${
                                                chk.ok
                                                  ? isLight
                                                    ? 'bg-emerald-100/70 border-emerald-200 text-emerald-900'
                                                    : 'bg-emerald-500/10 border-emerald-400/20 text-emerald-200'
                                                  : isLight
                                                    ? 'bg-rose-100/70 border-rose-200 text-rose-900'
                                                    : 'bg-rose-500/10 border-rose-400/20 text-rose-200'
                                              }`}
                                            >
                                              {chk.ok ? (
                                                <CheckCircle2
                                                  className={`h-3.5 w-3.5 shrink-0 ${
                                                    isLight ? 'text-emerald-600' : 'text-emerald-300'
                                                  }`}
                                                />
                                              ) : (
                                                <XCircle
                                                  className={`h-3.5 w-3.5 shrink-0 ${
                                                    isLight ? 'text-rose-600' : 'text-rose-300'
                                                  }`}
                                                />
                                              )}
                                              <span className="truncate">{chk.label}</span>
                                            </div>
                                          ))}
                                        </div>

                                        {/* Extracted facts */}
                                        {(receiptAudit.detectedAmount !== null ||
                                          receiptAudit.detectedBankOrApp ||
                                          receiptAudit.detectedReference ||
                                          receiptAudit.pixEndToEndId) && (
                                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--niche-text-secondary)] border-t border-[var(--niche-border)] pt-2">
                                            {receiptAudit.detectedAmount !== null && (
                                              <span>
                                                {t.admin.paymentVerify.detectedAmountLabel}:{' '}
                                                <strong className="font-mono text-[var(--niche-text)]">
                                                  {formatCurrency(receiptAudit.detectedAmount, language)}
                                                </strong>
                                              </span>
                                            )}
                                            {receiptAudit.detectedBankOrApp && (
                                              <span>
                                                {t.admin.paymentVerify.detectedBankLabel}:{' '}
                                                <strong className="text-[var(--niche-text)]">
                                                  {receiptAudit.detectedBankOrApp}
                                                </strong>
                                              </span>
                                            )}
                                            {receiptAudit.detectedReference && (
                                              <span>
                                                {t.admin.paymentVerify.detectedRefLabel}:{' '}
                                                <strong className="font-mono text-[var(--niche-text)]">
                                                  {receiptAudit.detectedReference}
                                                </strong>
                                              </span>
                                            )}
                                            {receiptAudit.pixEndToEndId && (
                                              <span className="w-full">
                                                ID Pix (E2E):{' '}
                                                <strong
                                                  className={`font-mono break-all ${
                                                    isLight ? 'text-emerald-800' : 'text-emerald-200'
                                                  }`}
                                                >
                                                  {receiptAudit.pixEndToEndId}
                                                </strong>
                                              </span>
                                            )}
                                          </div>
                                        )}

                                        <p className="text-xs text-[var(--niche-text-secondary)] leading-relaxed">
                                          {receiptAudit.reason}
                                        </p>

                                        {receiptAudit.redFlags.length > 0 && (
                                          <ul
                                            className={`space-y-1 text-[11px] list-disc pl-4 ${
                                              isLight ? 'text-rose-800' : 'text-rose-200/90'
                                            }`}
                                          >
                                            {receiptAudit.redFlags.map((flag, idx) => (
                                              <li key={idx}>{flag}</li>
                                            ))}
                                          </ul>
                                        )}

                                        {receiptAudit.verdict === 'rejected' && (
                                          <div
                                            className={`rounded-xl border px-3 py-2 text-[11px] font-medium leading-relaxed ${
                                              isLight
                                                ? 'bg-rose-100/80 border-rose-200 text-rose-900'
                                                : 'bg-rose-500/15 border-rose-400/25 text-rose-100'
                                            }`}
                                          >
                                            {t.booking.verifyFlow.rejectedLockNote}
                                          </div>
                                        )}

                                        {(receiptAudit.verdict === 'needs_review' ||
                                          (receiptAudit.verdict === 'verified' && !aiAutoApprove)) && (
                                          <div
                                            className={`rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${
                                              isLight
                                                ? 'bg-amber-100/80 border-amber-200 text-amber-900'
                                                : 'bg-amber-500/15 border-amber-400/25 text-amber-100'
                                            }`}
                                          >
                                            {t.booking.verifyFlow.pendingReviewInfo}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Bottom Action Row — Zero-Bypass Gate */}
                        <div className="flex items-center gap-2.5 pt-1">
                          <button
                            type="button"
                            disabled={isProcessingPayment || isVerifyingReceipt}
                            onClick={() => {
                              releaseActiveHoldNow();
                              resetReceiptState();
                              setSheetStep('details');
                            }}
                            className="min-h-[54px] px-4 niche-btn-radius bg-[var(--niche-surface-subtle)] hover:bg-[var(--niche-surface-hover)] border border-[var(--niche-border-strong)] text-[var(--niche-text)] text-sm font-medium flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                          >
                            <ArrowLeft className="h-4 w-4" />
                            <span>{t.common.back}</span>
                          </button>

                          {digitalMethods.length === 0 ? null : chosenPaymentMethod === 'card' &&
                            stripeCardMode === 'live_checkout' ? (
                            <div
                              className={`flex-1 min-h-[54px] px-3.5 niche-btn-radius border font-medium text-xs sm:text-sm flex items-center justify-center gap-2 ${
                                isLight
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                  : 'bg-emerald-500/12 border-emerald-400/30 text-emerald-200'
                              }`}
                            >
                              <Loader2
                                className={`h-4 w-4 animate-spin shrink-0 ${
                                  isLight ? 'text-emerald-600' : 'text-emerald-300'
                                }`}
                              />
                              <span className="truncate">
                                {language === 'pt-BR'
                                  ? 'Aguardando confirmação automática do Stripe...'
                                  : 'Esperando confirmación automática de Stripe...'}
                              </span>
                            </div>
                          ) : chosenPaymentMethod === 'card' && stripeCardMode === 'loading' ? (
                            <div className="flex-1 min-h-[54px] px-3.5 niche-btn-radius border border-[var(--niche-border)] bg-[var(--niche-surface-subtle)] text-[var(--niche-text-muted)] font-medium text-xs sm:text-sm flex items-center justify-center gap-2">
                              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                              <span className="truncate">
                                {language === 'pt-BR'
                                  ? 'Conectando Stripe...'
                                  : 'Conectando con Stripe...'}
                              </span>
                            </div>
                          ) : chosenPaymentMethod === 'card' &&
                            cardGatewayReady &&
                            stripeCardMode === 'demo' ? (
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
                              className="niche-cta-btn flex-1 min-h-[54px] niche-btn-radius bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors disabled:opacity-75 cursor-pointer"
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
                                    {t.booking.payAndLockBtn(
                                      formatCurrency(paymentDue.dueNow, language)
                                    )}
                                  </span>
                                </>
                              )}
                            </motion.button>
                          ) : chosenPaymentMethod === 'pix' &&
                            isDynamicPixActive ? (
                            <div
                              className={`flex-1 min-h-[54px] px-3.5 niche-btn-radius border font-medium text-xs sm:text-sm flex items-center justify-center gap-2 ${
                                isLight
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                  : 'bg-emerald-500/12 border-emerald-400/30 text-emerald-200'
                              }`}
                            >
                              <Loader2
                                className={`h-4 w-4 animate-spin shrink-0 ${
                                  isLight ? 'text-emerald-600' : 'text-emerald-300'
                                }`}
                              />
                              <span className="truncate">
                                {language === 'pt-BR'
                                  ? 'Aguardando confirmação automática do Pix...'
                                  : 'Esperando confirmación automática de Pix...'}
                              </span>
                            </div>
                          ) : receiptAudit?.verdict === 'rejected' ? (
                            <button
                              type="button"
                              onClick={() => receiptInputRef.current?.click()}
                              className={`flex-1 min-h-[54px] niche-btn-radius border font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                                isLight
                                  ? 'bg-rose-600 hover:bg-rose-500 border-rose-600 text-white'
                                  : 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/40 text-rose-100'
                              }`}
                            >
                              <Upload className="h-4 w-4" />
                              <span>{t.booking.verifyFlow.retryUploadBtn}</span>
                            </button>
                          ) : receiptAudit &&
                            receiptAudit.verdict === 'verified' &&
                            aiAutoApprove ? (
                            <motion.button
                              type="button"
                              disabled={isProcessingPayment || isVerifyingReceipt || isHoldExpired}
                              whileTap={
                                prefersReducedMotion || isProcessingPayment || isHoldExpired
                                  ? undefined
                                  : { scale: nicheMotion.tapScale }
                              }
                              transition={nicheMotion.spring}
                              onClick={handlePayAndLock}
                              className="flex-1 min-h-[54px] niche-btn-radius bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                            >
                              {isProcessingPayment ? (
                                <>
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                  <span>{t.booking.processingPayment}</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-4 w-4" />
                                  <span>
                                    {t.booking.verifyFlow.confirmVerifiedBtn(
                                      formatCurrency(paymentDue.dueNow, language)
                                    )}
                                  </span>
                                </>
                              )}
                            </motion.button>
                          ) : receiptAudit ? (
                            <motion.button
                              type="button"
                              disabled={isProcessingPayment || isVerifyingReceipt || isHoldExpired}
                              whileTap={
                                prefersReducedMotion || isProcessingPayment || isHoldExpired
                                  ? undefined
                                  : { scale: nicheMotion.tapScale }
                              }
                              transition={nicheMotion.spring}
                              onClick={handlePayAndLock}
                              className="flex-1 min-h-[54px] niche-btn-radius bg-amber-400 hover:bg-amber-300 text-[#1A1204] font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                            >
                              {isProcessingPayment ? (
                                <>
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                  <span>{t.booking.processingPayment}</span>
                                </>
                              ) : (
                                <>
                                  <Clock className="h-4 w-4" />
                                  <span>{t.booking.verifyFlow.submitForReviewBtn}</span>
                                </>
                              )}
                            </motion.button>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="flex-1 min-h-[54px] px-3 niche-btn-radius bg-[var(--niche-surface-subtle)] border border-[var(--niche-border)] text-[var(--niche-text-muted)] font-medium text-xs sm:text-sm flex items-center justify-center gap-2 cursor-not-allowed"
                            >
                              {isVerifyingReceipt ? (
                                <>
                                  <Loader2 className="h-4 w-4 animate-spin text-[var(--niche-accent)]" />
                                  <span>{t.booking.verifyFlow.analyzingTitle}</span>
                                </>
                              ) : (
                                <>
                                  <Lock className="h-4 w-4 shrink-0" />
                                  <span className="truncate">
                                    {t.booking.verifyFlow.uploadRequiredHint}
                                  </span>
                                </>
                              )}
                            </button>
                          )}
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
