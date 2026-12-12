import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  ArrowLeft,
  Banknote,
  Bell,
  BellRing,
  Calendar,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Coffee,
  Copy,
  CreditCard,
  Crown,
  Delete,
  ExternalLink,
  Eye,
  ImagePlus,
  Landmark,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  QrCode,
  Scissors,
  Settings,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  Ticket,
  Trash2,
  TrendingUp,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AdminChatTab, type InitialAdminChatTarget } from '../components/AdminChatTab';
import { AdminClientsTab } from '../components/AdminClientsTab';
import { AdminFinanceTab } from '../components/AdminFinanceTab';
import { AdminNotificationsSheet } from '../components/AdminNotificationsSheet';
import { AdminNotificationsTab } from '../components/AdminNotificationsTab';
import { AdminPendingPaymentsBanner } from '../components/AdminPendingPaymentsBanner';
import { AdminProductsTab } from '../components/AdminProductsTab';
import { subscribeBusinessChatThreads } from '../services/chatService';
import { AdminQuickActionSheet, QuickActionMode } from '../components/AdminQuickActionSheet';
import { AdminSettingsTab } from '../components/AdminSettingsTab';
import { AdminTeamTab } from '../components/AdminTeamTab';
import { HybridPaymentConfigCard } from '../components/HybridPaymentConfigCard';
import { OwnerPaymentSetupGuide } from '../components/OwnerPaymentSetupGuide';
import { OwnerSubscriptionBillingCard } from '../components/OwnerSubscriptionBillingCard';
import { ProfessionalPanelView } from '../components/ProfessionalPanelView';
import { StatusLabel } from '../components/StatusLabel';
import { getTrialDaysRemaining } from '../config/pricing';
import { useApp } from '../context/AppContext';
import {
  DAY_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_POLICY_META,
} from '../i18n/translations';
import {
  Appointment,
  BlockedSlot,
  DaySchedule,
  PaymentHold,
  PaymentMethodId,
  PaymentPolicyType,
  ServiceItem,
} from '../types';
import { readAndOptimizeImage } from '../utils/imageUpload';
import {
  buildPublicUrl,
  calculateBusinessPeriodBalance,
  copyToClipboard,
  formatCompact12h,
  formatCurrency,
  formatHoldCountdown,
  formatHumanDate,
  formatPreciseCurrency,
  formatShortDate,
  formatTimeRange,
  getClientNoShowCount,
  getLocalDateISO,
  isHoldActive,
} from '../utils/scheduling';

type PrimaryTab = 'agenda' | 'mensajes' | 'negocio';
type BusinessSection =
  | 'finanzas'
  | 'clientes'
  | 'servicios'
  | 'productos'
  | 'horarios'
  | 'pagos'
  | 'equipo'
  | 'notificaciones'
  | 'suscripcion'
  | 'ajustes';
type DateScope = 'all' | 'today' | 'tomorrow' | 'upcoming';
type StatusGroupFilter = 'all' | 'active' | 'completed' | 'cancelled';

type TimelineEntry =
  | { kind: 'appointment'; sortTime: string; dateISO: string; item: Appointment }
  | { kind: 'hold'; sortTime: string; dateISO: string; item: PaymentHold }
  | { kind: 'block'; sortTime: string; dateISO: string; item: BlockedSlot };

const CANCEL_OPTIONS = [2, 4, 12, 24, 48];
const DURATION_OPTIONS = [15, 30, 45, 60, 90, 120];
const PERCENT_PRESETS = [20, 30, 50, 100];
const PAYMENT_POLICIES: PaymentPolicyType[] = [
  'none',
  'fixed_deposit',
  'percent_deposit',
];
const ALL_PAYMENT_METHODS: PaymentMethodId[] = ['card', 'pix', 'transfer', 'cash'];
const TIME_OPTIONS = Array.from({ length: 33 }, (_, i) => {
  const totalMin = 7 * 60 + i * 30;
  const h = String(Math.floor(totalMin / 60)).padStart(2, '0');
  const m = String(totalMin % 60).padStart(2, '0');
  return `${h}:${m}`;
});

export function AdminPanelScreen() {
  const {
    language,
    t,
    business,
    appointments,
    payouts,
    paymentHolds,
    releasePaymentHold,
    adminUnlocked,
    setAdminUnlocked,
    panelSession,
    setPanelSession,
    updateServices,
    updateHours,
    updateBreaks,
    removeBlockedSlot,
    updatePayment,
    notificationSettings,
    unreadNotificationCount,
    latestLiveAlert,
    dismissLiveAlert,
    updateAppointmentStatus,
    markAppointmentNoShow,
    approvePendingPayment,
    rejectPendingPayment,
    navigate,
    supportSession,
    exitSupportMode,
  } = useApp();

  // PIN gate state
  const [enteredPin, setEnteredPin] = useState('');
  const [pinError, setPinError] = useState(false);

  // Dashboard state (clean 2-mode structure)
  const [primaryTab, setPrimaryTab] = useState<PrimaryTab>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('sub_stripe_status') ? 'negocio' : 'agenda';
  });
  const [businessSection, setBusinessSection] = useState<BusinessSection | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('sub_stripe_status') ? 'suscripcion' : null;
  });
  const [dateScope, setDateScope] = useState<DateScope>('today');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [proFilter, setProFilter] = useState<string>(''); // '' = all professionals
  const [statusFilter, setStatusFilter] = useState<StatusGroupFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [whatsappOpenId, setWhatsappOpenId] = useState<string | null>(null);
  const [receiptPreviewId, setReceiptPreviewId] = useState<string | null>(null);
  const [copiedWaId, setCopiedWaId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [notifsSheetOpen, setNotifsSheetOpen] = useState(false);
  const [holdClockMs, setHoldClockMs] = useState<number>(() => Date.now());

  // Quick Action bottom sheet (Manual Booking / Block Slot)
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);
  const [quickSheetMode, setQuickSheetMode] = useState<QuickActionMode>('manual');
  const [chatTarget, setChatTarget] = useState<InitialAdminChatTarget | null>(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  const publicBookingUrl = useMemo(
    () => buildPublicUrl(`/b/${business.slug}`),
    [business.slug]
  );

  const uniqueClientsCount = useMemo(() => {
    const keys = new Set<string>();
    for (const apt of appointments) {
      const digits = apt.clientWhatsapp.replace(/\D/g, '');
      keys.add(digits.length >= 6 ? digits : `name:${apt.clientName.trim().toLowerCase()}`);
    }
    return keys.size;
  }, [appointments]);

  const chatTrackedTokens = useMemo(
    () => appointments.slice(0, 15).map((a) => a.token),
    [appointments]
  );

  useEffect(() => {
    return subscribeBusinessChatThreads(business.id, chatTrackedTokens, (threads) => {
      const unread = threads.reduce((sum, th) => sum + (th.unreadByOwner ?? 0), 0);
      setUnreadChatCount(unread);
    });
  }, [business.id, chatTrackedTokens.join(',')]);

  // Tick every second only when there are active payment checkout holds
  useEffect(() => {
    if (paymentHolds.length === 0) return;
    setHoldClockMs(Date.now());
    const id = window.setInterval(() => setHoldClockMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [paymentHolds.length]);

  // Auto-dismiss live alert banner after 6 seconds
  useEffect(() => {
    if (!latestLiveAlert) return;
    const timer = window.setTimeout(() => dismissLiveAlert(), 6000);
    return () => window.clearTimeout(timer);
  }, [latestLiveAlert, dismissLiveAlert]);

  // Quick service editor state
  const [newName, setNewName] = useState('');
  const [newDuration, setNewDuration] = useState(45);
  const [newPrice, setNewPrice] = useState(language === 'pt-BR' ? '90' : '45');
  const [newImage, setNewImage] = useState<string | undefined>(undefined);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    durationMin: number;
    price: string;
    image?: string;
  }>({
    name: '',
    durationMin: 45,
    price: '0',
    image: undefined,
  });
  const servicePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const servicePhotoTargetRef = useRef<'new' | 'edit' | string | null>(null);
  const [servicePhotoError, setServicePhotoError] = useState<string | null>(null);

  useEffect(() => {
    setNewPrice((prev) => (prev === '90' || prev === '45' ? (language === 'pt-BR' ? '90' : '45') : prev));
  }, [language]);

  useEffect(() => {
    if (proFilter && !business.professionals.some((p) => p.name === proFilter)) {
      setProFilter('');
    }
  }, [business.professionals, proFilter]);

  const handleDigit = useCallback(
    (digit: string) => {
      if (adminUnlocked) return;
      setPinError(false);
      setEnteredPin((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + digit;
        if (next.length === 4) {
          if (next === business.pin) {
            window.setTimeout(() => {
              setPanelSession({ role: 'owner' });
              setEnteredPin('');
            }, 140);
          } else {
            const matchedPro = business.hasProfessionals
              ? business.professionals.find((p) => p.pin === next)
              : undefined;
            if (matchedPro) {
              window.setTimeout(() => {
                setPanelSession({ role: 'professional', professionalId: matchedPro.id });
                setEnteredPin('');
              }, 140);
            } else {
              setPinError(true);
              window.setTimeout(() => {
                setEnteredPin('');
              }, 420);
            }
          }
        }
        return next;
      });
    },
    [
      adminUnlocked,
      business.pin,
      business.hasProfessionals,
      business.professionals,
      setPanelSession,
    ]
  );

  const handleBackspace = useCallback(() => {
    setPinError(false);
    setEnteredPin((prev) => prev.slice(0, -1));
  }, []);

  const handleClearPin = useCallback(() => {
    setPinError(false);
    setEnteredPin('');
  }, []);

  useEffect(() => {
    if (adminUnlocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Escape') {
        handleClearPin();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [adminUnlocked, handleDigit, handleBackspace, handleClearPin]);

  const todayISO = getLocalDateISO(0);
  const tomorrowISO = getLocalDateISO(1);

  const businessAppointments = useMemo(() => {
    return appointments
      .filter((a) => a.businessSlug === business.slug)
      .sort((a, b) => {
        if (a.dateISO !== b.dateISO) return a.dateISO.localeCompare(b.dateISO);
        return a.time.localeCompare(b.time);
      });
  }, [appointments, business.slug]);

  // Financial KPIs for Today: Today Count, Confirmed Deposits, Balance at Venue, Total Projected
  const todayStats = useMemo(() => {
    const todayValid = businessAppointments.filter(
      (a) => a.dateISO === todayISO && a.status !== 'cancelada' && a.status !== 'no_show'
    );
    const completedToday = todayValid.filter((a) => a.status === 'completada').length;
    const depositsToday = todayValid.reduce(
      (sum, a) => sum + (a.paymentStatus === 'deposit_paid' && a.paidAmount ? a.paidAmount : 0),
      0
    );
    const totalToday = todayValid.reduce((sum, a) => sum + a.price, 0);
    const balanceToday = Math.max(0, totalToday - depositsToday);

    return {
      todayCount: todayValid.length,
      completedToday,
      depositsToday,
      balanceToday,
      totalToday,
    };
  }, [businessAppointments, todayISO]);

  // Date-scope counts for quick pills
  const scopeCounts = useMemo(() => {
    const active = businessAppointments.filter((a) => a.status !== 'cancelada');
    return {
      today: active.filter((a) => a.dateISO === todayISO).length,
      tomorrow: active.filter((a) => a.dateISO === tomorrowISO).length,
      upcoming: active.filter((a) => a.dateISO > tomorrowISO).length,
      all: businessAppointments.length,
    };
  }, [businessAppointments, todayISO, tomorrowISO]);

  // Unified, grouped timeline (appointments + manual blocked slots)
  const groupedTimeline = useMemo(() => {
    const matchesDateScope = (iso: string) => {
      if (dateScope === 'today') return iso === todayISO;
      if (dateScope === 'tomorrow') return iso === tomorrowISO;
      if (dateScope === 'upcoming') return iso > tomorrowISO;
      return true;
    };

    const matchesStatus = (apt: Appointment) => {
      if (statusFilter === 'all') return true;
      if (statusFilter === 'active') {
        return (
          apt.status === 'confirmada' ||
          apt.status === 'reagendada' ||
          apt.status === 'pendiente_pago'
        );
      }
      if (statusFilter === 'completed') return apt.status === 'completada';
      return apt.status === 'cancelada' || apt.status === 'no_show';
    };

    const entries: TimelineEntry[] = [];

    for (const apt of businessAppointments) {
      if (!matchesDateScope(apt.dateISO)) continue;
      if (proFilter && apt.professionalName !== proFilter) continue;
      if (!matchesStatus(apt)) continue;
      entries.push({ kind: 'appointment', sortTime: apt.time, dateISO: apt.dateISO, item: apt });
    }

    if (statusFilter === 'all' || statusFilter === 'active') {
      for (const hold of paymentHolds) {
        if (hold.businessSlug !== business.slug) continue;
        if (!isHoldActive(hold, holdClockMs)) continue;
        if (!matchesDateScope(hold.dateISO)) continue;
        if (proFilter && hold.professionalName && hold.professionalName !== proFilter) continue;
        entries.push({ kind: 'hold', sortTime: hold.time, dateISO: hold.dateISO, item: hold });
      }
      for (const blk of business.blockedSlots ?? []) {
        if (!matchesDateScope(blk.dateISO)) continue;
        if (proFilter && blk.professionalName && blk.professionalName !== proFilter) continue;
        entries.push({ kind: 'block', sortTime: blk.start, dateISO: blk.dateISO, item: blk });
      }
    }

    entries.sort((a, b) => {
      if (a.dateISO !== b.dateISO) return a.dateISO.localeCompare(b.dateISO);
      return a.sortTime.localeCompare(b.sortTime);
    });

    const groups: { dateISO: string; entries: TimelineEntry[] }[] = [];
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
    businessAppointments,
    business.blockedSlots,
    business.slug,
    paymentHolds,
    holdClockMs,
    dateScope,
    proFilter,
    statusFilter,
    todayISO,
    tomorrowISO,
  ]);

  const showSavedToast = (msg: string) => {
    setSavedBanner(msg);
    window.setTimeout(() => setSavedBanner(null), 2600);
  };

  const handleCopyBookingLink = async () => {
    const url = buildPublicUrl(`/b/${business.slug}`);
    await copyToClipboard(url);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2200);
  };

  const handleMarkAttended = (apt: Appointment) => {
    updateAppointmentStatus(apt.token, 'completada');
    showSavedToast(t.admin.toasts.attendedMarked);
  };

  const handleMarkNoShow = (apt: Appointment) => {
    markAppointmentNoShow(apt.token);
    showSavedToast(t.admin.toasts.noShowMarked);
  };

  const handleReleaseBlock = (id: string) => {
    removeBlockedSlot(id);
    showSavedToast(t.admin.toasts.slotReleased);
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

  const formatBookingOrigin = (apt: Appointment, short = false): string => {
    const origin = apt.bookedBy;
    if (origin?.role === 'owner' || (!origin && apt.isManual)) {
      return t.admin.bookedBy.owner;
    }
    if (origin?.role === 'professional') {
      const actor = origin.actorName || apt.professionalName || '';
      return short
        ? t.admin.bookedBy.professionalShort(actor)
        : t.admin.bookedBy.professional(actor);
    }
    return short ? t.admin.bookedBy.clientShort : t.admin.bookedBy.client;
  };

  const handleCopyWhatsappMsg = async (aptId: string, msg: string) => {
    await copyToClipboard(msg);
    setCopiedWaId(aptId);
    window.setTimeout(() => setCopiedWaId(null), 2000);
  };

  const triggerServicePhotoPicker = (target: 'new' | 'edit' | string) => {
    setServicePhotoError(null);
    servicePhotoTargetRef.current = target;
    servicePhotoInputRef.current?.click();
  };

  const handleServicePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const target = servicePhotoTargetRef.current;
    if (!file || !target) return;

    if (!file.type.startsWith('image/')) {
      setServicePhotoError(t.admin.servicePhotoInvalid);
      return;
    }

    setServicePhotoError(null);
    try {
      const optimizedUrl = await readAndOptimizeImage(file, 560, 0.82);
      if (target === 'new') {
        setNewImage(optimizedUrl);
      } else if (target === 'edit') {
        setEditDraft((prev) => ({ ...prev, image: optimizedUrl }));
      } else {
        const next = business.services.map((s) =>
          s.id === target ? { ...s, image: optimizedUrl } : s
        );
        updateServices(next);
        showSavedToast(t.admin.toasts.servicePhotoUpdated);
      }
    } catch {
      setServicePhotoError(t.admin.servicePhotoInvalid);
    }
  };

  const handleRemoveServicePhoto = (id: string) => {
    const next = business.services.map((s) =>
      s.id === id ? { ...s, image: undefined } : s
    );
    updateServices(next);
    showSavedToast(t.admin.toasts.servicePhotoRemoved);
  };

  const handleAddService = () => {
    const trimmed = newName.trim();
    const priceNum = Number(newPrice);
    if (!trimmed || !Number.isFinite(priceNum) || priceNum < 0) return;

    const next: ServiceItem[] = [
      ...business.services,
      {
        id: `srv-${Date.now()}`,
        name: trimmed,
        description:
          language === 'pt-BR'
            ? 'Serviço disponível para agendamento direto.'
            : 'Servicio disponible en reserva directa.',
        durationMin: newDuration,
        price: Math.round(priceNum),
        image: newImage,
      },
    ];
    updateServices(next);
    setNewName('');
    setNewPrice(language === 'pt-BR' ? '90' : '45');
    setNewImage(undefined);
    setServicePhotoError(null);
    showSavedToast(t.admin.toasts.serviceAdded);
  };

  const startEditService = (srv: ServiceItem) => {
    setEditingServiceId(srv.id);
    setServicePhotoError(null);
    setEditDraft({
      name: srv.name,
      durationMin: srv.durationMin,
      price: String(srv.price),
      image: srv.image,
    });
  };

  const saveEditService = (id: string) => {
    const priceNum = Number(editDraft.price);
    if (!editDraft.name.trim() || !Number.isFinite(priceNum)) return;
    const next = business.services.map((s) =>
      s.id === id
        ? {
            ...s,
            name: editDraft.name.trim(),
            durationMin: editDraft.durationMin,
            price: Math.max(0, Math.round(priceNum)),
            image: editDraft.image,
          }
        : s
    );
    updateServices(next);
    setEditingServiceId(null);
    showSavedToast(t.admin.toasts.serviceUpdated);
  };

  const handleDeleteService = (id: string) => {
    if (business.services.length <= 1) {
      showSavedToast(t.admin.toasts.serviceMinOne);
      return;
    }
    updateServices(business.services.filter((s) => s.id !== id));
    showSavedToast(t.admin.toasts.serviceDeleted);
  };

  const handleToggleDay = (key: DaySchedule['key']) => {
    const next = business.hours.map((d) =>
      d.key === key ? { ...d, enabled: !d.enabled } : d
    );
    updateHours(next, business.cancelLimitHours);
    showSavedToast(t.admin.toasts.hoursUpdated);
  };

  const handleUpdateHourField = (
    key: DaySchedule['key'],
    field: 'open' | 'close',
    val: string
  ) => {
    const next = business.hours.map((d) => (d.key === key ? { ...d, [field]: val } : d));
    updateHours(next, business.cancelLimitHours);
    showSavedToast(t.admin.toasts.hoursUpdated);
  };

  const handleUpdateCancelHours = (hrs: number) => {
    updateHours(business.hours, hrs);
    showSavedToast(t.admin.toasts.cancelLimitUpdated(hrs));
  };

  const handleToggleAdminBreak = () => {
    const next = !business.hasBreak;
    const nextBreaks =
      next && business.breaks.length === 0
        ? [
            {
              id: `brk-${Date.now()}`,
              label: t.create.breakDefaultLabel,
              start: '13:00',
              end: '14:00',
            },
          ]
        : business.breaks;
    updateBreaks(next, nextBreaks);
    showSavedToast(t.admin.toasts.breaksUpdated);
  };

  const handleUpdateAdminBreak = (id: string, field: 'label' | 'start' | 'end', val: string) => {
    const nextBreaks = business.breaks.map((b) => (b.id === id ? { ...b, [field]: val } : b));
    updateBreaks(business.hasBreak, nextBreaks);
    showSavedToast(t.admin.toasts.breaksUpdated);
  };

  const handleAddAdminBreak = () => {
    const nextBreaks = [
      ...business.breaks,
      {
        id: `brk-${Date.now()}`,
        label: t.create.breakExtraLabel,
        start: '16:30',
        end: '17:00',
      },
    ];
    updateBreaks(true, nextBreaks);
    showSavedToast(t.admin.toasts.breaksUpdated);
  };

  const handleRemoveAdminBreak = (id: string) => {
    const nextBreaks = business.breaks.filter((b) => b.id !== id);
    updateBreaks(nextBreaks.length > 0, nextBreaks);
    showSavedToast(t.admin.toasts.breaksUpdated);
  };

  const handleUpdatePaymentPolicy = (policy: PaymentPolicyType) => {
    const visibleMethods = business.payment.acceptedMethods.filter(
      (m) => language === 'pt-BR' || m !== 'pix'
    );
    const digital = visibleMethods.filter((m) => m !== 'cash');
    updatePayment({
      ...business.payment,
      policy,
      acceptedMethods:
        policy !== 'none' && digital.length === 0
          ? language === 'pt-BR'
            ? ['card', 'pix']
            : ['card', 'transfer']
          : visibleMethods,
    });
    showSavedToast(t.admin.toasts.paymentsUpdated);
  };

  const handleToggleAdminPaymentMethod = (method: PaymentMethodId) => {
    const exists = business.payment.acceptedMethods.includes(method);
    const nextMethods = exists
      ? business.payment.acceptedMethods.filter((m) => m !== method)
      : [...business.payment.acceptedMethods, method];
    const visibleDigital = nextMethods.filter(
      (m) => m !== 'cash' && (language === 'pt-BR' || m !== 'pix')
    );
    if (business.payment.policy !== 'none' && visibleDigital.length === 0) {
      return;
    }
    updatePayment({ ...business.payment, acceptedMethods: nextMethods });
    showSavedToast(t.admin.toasts.paymentsUpdated);
  };

  const openQuickSheet = (mode: QuickActionMode) => {
    setQuickSheetMode(mode);
    setQuickSheetOpen(true);
  };

  // --- LOCKED VIEW: 4-Digit PIN Keypad (Niche-themed) ---
  if (!adminUnlocked) {
    return (
      <main
        data-niche={business.niche}
        className="niche-canvas niche-admin-dark min-h-dvh px-4 pt-8 pb-28 flex items-center justify-center"
      >
        <div className="w-full max-w-sm">
          <div className="glass-surface rounded-3xl p-6 sm:p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--niche-accent-soft-strong)] border border-[var(--niche-accent-border-subtle)] text-[var(--niche-accent)]">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>

            <p className="mt-4 text-xs font-medium text-[var(--niche-accent)]">{t.admin.title}</p>
            <h1 className="mt-1 niche-display text-2xl font-semibold text-white">
              {business.name}
            </h1>
            <p className="mt-1.5 text-sm text-zinc-400">{t.admin.enterPinSubtitle}</p>

            {/* 4 PIN indicators */}
            <motion.div
              animate={pinError ? { x: [-8, 8, -6, 6, 0] } : { x: 0 }}
              transition={{ duration: 0.3 }}
              className="mt-6 flex items-center justify-center gap-3.5"
              aria-label={`PIN: ${enteredPin.length}/4`}
            >
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < enteredPin.length;
                return (
                  <div
                    key={idx}
                    className={`h-12 w-12 rounded-2xl border flex items-center justify-center transition-all duration-150 ${
                      pinError
                        ? 'border-rose-400/60 bg-rose-500/15'
                        : filled
                          ? 'border-[var(--niche-accent)] bg-[var(--niche-accent-soft-strong)]'
                          : 'border-white/12 bg-black/30'
                    }`}
                  >
                    <span
                      className={`h-3 w-3 rounded-full transition-transform duration-150 ${
                        pinError
                          ? 'bg-rose-300 scale-100'
                          : filled
                            ? 'bg-[var(--niche-accent)] scale-100'
                            : 'bg-zinc-700 scale-50'
                      }`}
                    />
                  </div>
                );
              })}
            </motion.div>

            <div className="min-h-[24px] mt-3 space-y-1">
              {pinError ? (
                <p className="text-xs font-medium text-rose-300">{t.admin.pinWrong}</p>
              ) : (
                <>
                  <p className="text-xs text-zinc-500">
                    {t.admin.pinDemoHint}{' '}
                    <span className="font-mono text-zinc-300 font-medium">{business.pin}</span>
                  </p>
                  {business.hasProfessionals && business.professionals.length > 0 && (
                    <p className="text-[11px] text-zinc-500 leading-relaxed">
                      {business.professionals.map((p, idx) => (
                        <span key={p.id}>
                          {idx > 0 ? ' · ' : ''}
                          {p.name.split(' ')[0]}:{' '}
                          <span className="font-mono text-zinc-300">{p.pin}</span>
                        </span>
                      ))}
                    </p>
                  )}
                </>
              )}
            </div>

            {/* Numeric keypad */}
            <div className="mt-5 grid grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleDigit(digit)}
                  className="min-h-[60px] rounded-2xl bg-white/[0.05] hover:bg-white/[0.11] active:bg-[var(--niche-accent)] active:text-[var(--niche-accent-fg)] border border-white/[0.08] niche-display text-2xl font-semibold text-white tabular-nums transition-all duration-100 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--niche-accent)]"
                >
                  {digit}
                </button>
              ))}

              <button
                type="button"
                onClick={handleClearPin}
                className="min-h-[60px] rounded-2xl bg-white/[0.02] hover:bg-white/[0.07] border border-white/[0.06] text-xs font-medium text-zinc-400 hover:text-white transition-colors active:scale-[0.96]"
              >
                {t.admin.clearPin}
              </button>

              <button
                type="button"
                onClick={() => handleDigit('0')}
                className="min-h-[60px] rounded-2xl bg-white/[0.05] hover:bg-white/[0.11] active:bg-[var(--niche-accent)] active:text-[var(--niche-accent-fg)] border border-white/[0.08] niche-display text-2xl font-semibold text-white tabular-nums transition-all duration-100 active:scale-[0.96]"
              >
                0
              </button>

              <button
                type="button"
                onClick={handleBackspace}
                aria-label={t.admin.backspaceAria}
                className="min-h-[60px] rounded-2xl bg-white/[0.02] hover:bg-white/[0.07] border border-white/[0.06] text-zinc-300 hover:text-white flex items-center justify-center transition-colors active:scale-[0.96]"
              >
                <Delete className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // --- PROFESSIONAL SESSION: Restricted Personal Panel with Live Commission Counter ---
  if (panelSession?.role === 'professional') {
    const activePro = business.professionals.find((p) => p.id === panelSession.professionalId);
    if (activePro) {
      return <ProfessionalPanelView professional={activePro} />;
    }
  }

  const activeFilterCount = (proFilter ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0);
  const enabledDaysCount = business.hours.filter((d) => d.enabled).length;
  const weekFinancePreview = calculateBusinessPeriodBalance(
    business,
    appointments,
    payouts,
    'week',
    todayISO
  );

  const isSupportModeActive = Boolean(
    supportSession?.active && supportSession.businessId === business.id
  );

  // --- UNLOCKED ADMIN DASHBOARD (Clean, Minimal & Mobile-First) ---
  return (
    <main
      data-niche={business.niche}
      className="niche-canvas niche-admin-dark min-h-dvh px-4 pt-5 pb-28 sm:px-6 lg:py-9"
    >
      <div className="mx-auto max-w-4xl space-y-4 sm:space-y-5">
        {isSupportModeActive && (
          <div className="rounded-xl bg-amber-500/15 border border-amber-400/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-amber-200 font-medium">
              <ShieldCheck className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span>
                Modo Soporte activo · <strong className="text-white">{business.name}</strong> (acceso sin PIN)
              </span>
            </div>
            <button
              type="button"
              onClick={exitSupportMode}
              className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
            >
              Volver a /sistema
            </button>
          </div>
        )}

        {/* Minimal Header: Business Title + Quiet Copy Link & 3 Clean Utility Icons */}
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="niche-display text-xl sm:text-2xl font-semibold tracking-tight text-white truncate">
              {business.name}
            </h1>
            <button
              type="button"
              onClick={handleCopyBookingLink}
              className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-[var(--niche-accent)] transition-colors"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                  <span className="text-emerald-300 font-medium">{t.admin.copiedBookingLink}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  <span className="truncate">{t.admin.copyBookingLink}</span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setNotifsSheetOpen(true)}
              aria-label={t.admin.notifications.bellAria}
              title={t.admin.notifications.bellAria}
              className="relative min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-200 flex items-center justify-center transition-colors"
            >
              <Bell
                className={`h-4 w-4 ${
                  notificationSettings.soundEnabled ? 'text-zinc-200' : 'text-zinc-500'
                }`}
              />
              {unreadNotificationCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white font-mono text-[10px] font-bold flex items-center justify-center">
                  {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setAdminUnlocked(false)}
              aria-label={t.admin.lock}
              title={t.admin.lock}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-400 hover:text-white flex items-center justify-center transition-colors"
            >
              <Lock className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Live Incoming Alert Banner */}
        {latestLiveAlert && (
          <div
            role="status"
            className="glass-surface rounded-2xl p-3.5 border-[var(--niche-accent-border)] bg-[var(--niche-accent-soft-strong)] flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <BellRing
                className="h-4 w-4 text-[var(--niche-accent)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">{latestLiveAlert.title}</div>
                <div className="text-xs text-zinc-200 truncate">{latestLiveAlert.body}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissLiveAlert}
              aria-label={t.common.cancel}
              className="p-1 rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Calm Trial / Subscription Status Strip (only when not yet on an active paid plan) */}
        {business.subscriptionStatus !== 'active' &&
          (() => {
            const daysLeft = getTrialDaysRemaining(business.trialEndsAt);
            const isExpired = daysLeft !== null && daysLeft <= 0;
            const isPt = language === 'pt-BR';
            return (
              <div
                className={`glass-surface rounded-2xl px-4 py-3 flex items-center justify-between gap-3 ${
                  isExpired ? 'border-rose-500/35 bg-rose-500/10' : 'border-white/10'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Crown
                    className={`h-4 w-4 shrink-0 ${
                      isExpired ? 'text-rose-400' : 'text-[var(--niche-accent)]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="text-xs text-zinc-200 truncate">
                    {isExpired
                      ? isPt
                        ? 'Seu período grátis terminou. Ative seu plano para continuar recebendo agendamentos.'
                        : 'Tu prueba gratuita terminó. Activa tu plan para seguir recibiendo citas.'
                      : daysLeft !== null
                        ? isPt
                          ? `Teste grátis ativo · Restam ${daysLeft} dia(s)`
                          : `Prueba gratis activa · Quedan ${daysLeft} día(s)`
                        : isPt
                          ? 'Ative seu plano mensal ou anual do Turno'
                          : 'Activa tu plan mensual o anual de Turno'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPrimaryTab('negocio');
                    setBusinessSection('suscripcion');
                  }}
                  className="min-h-[34px] px-3 rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  {isPt ? 'Ativar plano' : 'Activar plan'}
                </button>
              </div>
            );
          })()}

        {/* Calm 3-Tab Navigation: Agenda / Mensajes / Mi Negocio */}
        <nav
          aria-label={t.admin.title}
          className="glass-surface rounded-2xl p-1 grid grid-cols-3 gap-1"
        >
          <button
            type="button"
            onClick={() => setPrimaryTab('agenda')}
            className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer ${
              primaryTab === 'agenda'
                ? 'bg-white/[0.12] text-white font-semibold'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Calendar
              className={`h-4 w-4 shrink-0 ${primaryTab === 'agenda' ? 'text-[var(--niche-accent)]' : ''}`}
              aria-hidden="true"
            />
            <span className="truncate">{t.admin.tabs.agenda}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPrimaryTab('mensajes');
              setBusinessSection(null);
            }}
            className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer ${
              primaryTab === 'mensajes'
                ? 'bg-white/[0.12] text-white font-semibold'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <MessageCircle
              className={`h-4 w-4 shrink-0 ${primaryTab === 'mensajes' ? 'text-[var(--niche-accent)]' : ''}`}
              aria-hidden="true"
            />
            <span className="truncate">{language === 'pt-BR' ? 'Mensagens' : 'Mensajes'}</span>
            {unreadChatCount > 0 && (
              <span className="font-mono text-[11px] font-bold text-[var(--niche-accent)] tabular-nums shrink-0">
                {unreadChatCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setPrimaryTab('negocio');
              setBusinessSection(null);
            }}
            className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer ${
              primaryTab === 'negocio'
                ? 'bg-white/[0.12] text-white font-semibold'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Store
              className={`h-4 w-4 shrink-0 ${primaryTab === 'negocio' ? 'text-[var(--niche-accent)]' : ''}`}
              aria-hidden="true"
            />
            <span className="truncate">{t.admin.tabs.business}</span>
          </button>
        </nav>

        {/* Inline feedback toast */}
        {savedBanner && (
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/25 px-4 py-2.5 text-xs sm:text-sm text-emerald-200 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>{savedBanner}</span>
          </div>
        )}

        {/* ==================== VIEW 1: AGENDA (Calm Daily Focus) ==================== */}
        {primaryTab === 'agenda' && (
          <section className="space-y-4">
            {/* Single Breathable Summary Line + One Primary CTA */}
            <div className="flex items-center justify-between gap-3 px-0.5 pt-1">
              <div className="min-w-0">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="niche-display text-lg sm:text-xl font-semibold text-white tabular-nums">
                    {todayStats.todayCount} {t.admin.kpiToday.toLowerCase()}
                  </span>
                  <span className="text-sm font-medium text-zinc-400 tabular-nums">
                    · {formatCurrency(todayStats.totalToday, language)}
                  </span>
                </div>
                {todayStats.depositsToday > 0 && (
                  <p className="text-xs text-zinc-500 tabular-nums mt-0.5">
                    {t.admin.kpiDeposits}: {formatCurrency(todayStats.depositsToday, language)} ·{' '}
                    {t.admin.kpiBalance}: {formatCurrency(todayStats.balanceToday, language)}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => openQuickSheet('manual')}
                className="min-h-[42px] px-4 rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{t.admin.newActionBtn}</span>
              </button>
            </div>

            {/* Minimal Day Bar: Hoy / Mañana / Todas + Quiet Filter Icon */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'today', label: t.admin.dateScopes.today, count: scopeCounts.today },
                    {
                      id: 'tomorrow',
                      label: t.admin.dateScopes.tomorrow,
                      count: scopeCounts.tomorrow,
                    },
                    { id: 'all', label: t.admin.dateScopes.all, count: scopeCounts.all },
                  ] as const
                ).map((item) => {
                  const active = dateScope === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setDateScope(item.id)}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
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

              <button
                type="button"
                onClick={() => setFiltersOpen((prev) => !prev)}
                aria-expanded={filtersOpen}
                aria-label={t.admin.filtersBtn}
                className={`relative min-h-[36px] min-w-[36px] px-2.5 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                  filtersOpen || activeFilterCount > 0
                    ? 'bg-white/[0.12] border-white/20 text-white'
                    : 'bg-transparent border-white/[0.08] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                {activeFilterCount > 0 && (
                  <span className="font-mono text-[11px] text-[var(--niche-accent)] font-semibold">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>

            {/* Collapsible Filters Drawer (Hidden by default for a clutter-free view) */}
            {filtersOpen && (
              <div className="glass-surface rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-300">{t.admin.filtersBtn}</span>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setProFilter('');
                        setStatusFilter('all');
                      }}
                      className="text-xs text-[var(--niche-accent)] hover:underline"
                    >
                      {t.admin.clearFiltersBtn}
                    </button>
                  )}
                </div>

                {business.hasProfessionals && business.professionals.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setProFilter('')}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                        proFilter === ''
                          ? 'bg-white/[0.14] border-white/25 text-white'
                          : 'bg-black/25 border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {t.admin.allProfessionals}
                    </button>
                    {business.professionals.map((pro) => {
                      const active = proFilter === pro.name;
                      return (
                        <button
                          key={pro.id}
                          type="button"
                          onClick={() => setProFilter(pro.name)}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-[var(--niche-accent-soft-strong)] border-[var(--niche-accent-border)] text-white'
                              : 'bg-black/25 border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {pro.name}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: t.admin.filters.all },
                      { id: 'active', label: t.admin.filters.active },
                      { id: 'completed', label: t.admin.filters.completed },
                      { id: 'cancelled', label: t.admin.filters.cancelled },
                    ] as const
                  ).map((f) => {
                    const active = statusFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setStatusFilter(f.id)}
                        className={`min-h-[34px] px-3 rounded-lg text-xs transition-colors ${
                          active
                            ? 'bg-white text-[#090A0F] font-semibold'
                            : 'bg-black/25 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Pending AI / Manual Payment Reviews Queue */}
            <AdminPendingPaymentsBanner onSaved={showSavedToast} />

            {/* Grouped Agenda Timeline */}
            {groupedTimeline.length === 0 ? (
              <div className="glass-surface rounded-3xl p-8 text-center">
                <p className="text-sm text-zinc-300">{t.admin.noAppointments}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {groupedTimeline.map((group) => (
                  <div key={group.dateISO} className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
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
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <Lock
                                      className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span className="text-sm font-medium text-zinc-200 truncate">
                                      {blk.reason}
                                    </span>
                                  </div>
                                  {blk.professionalName && (
                                    <div className="text-[11px] text-zinc-500">
                                      {blk.professionalName}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleReleaseBlock(blk.id)}
                                className="min-h-[36px] px-3 rounded-xl bg-white/[0.05] hover:bg-rose-500/15 hover:text-rose-200 border border-white/10 text-xs font-medium text-zinc-300 transition-colors whitespace-nowrap shrink-0"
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

                              <button
                                type="button"
                                onClick={() => {
                                  releasePaymentHold(hold.id);
                                  showSavedToast(t.admin.shield.holdReleasedToast);
                                }}
                                className="min-h-[34px] px-3 rounded-xl bg-white/[0.06] hover:bg-rose-500/15 hover:text-rose-200 border border-white/10 text-xs font-medium text-zinc-300 transition-colors shrink-0"
                              >
                                {t.admin.shield.releaseHoldBtn}
                              </button>
                            </div>
                          );
                        }

                        const apt = entry.item;
                        const isExpanded = expandedId === apt.id;
                        const isWaOpen = whatsappOpenId === apt.id;
                        const isClosedState =
                          apt.status === 'cancelada' || apt.status === 'no_show';
                        const reminder = isWaOpen ? buildWhatsappReminder(apt) : null;
                        const priorNoShows = getClientNoShowCount(
                          businessAppointments,
                          apt.clientWhatsapp,
                          apt.id
                        );

                        return (
                          <div key={apt.id} className="transition-colors hover:bg-white/[0.02]">
                            {/* Whisper-Clean Collapsed Row */}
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
                                  <div className="text-xs text-zinc-400 truncate mt-0.5">
                                    {apt.serviceName}
                                    {apt.professionalName ? ` · ${apt.professionalName}` : ''}
                                  </div>
                                  <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                                    {t.admin.bookedBy.prefix}{' '}
                                    <span className="text-zinc-300">
                                      {formatBookingOrigin(apt, true)}
                                    </span>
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

                            {/* Clean Expanded Details & Focused Actions */}
                            {isExpanded && (
                              <div className="px-4 pb-4 pt-3 space-y-3 border-t border-white/[0.06] bg-black/25">
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400 tabular-nums">
                                  <span className="font-mono text-zinc-200">
                                    {formatTimeRange(apt.time, apt.endTime)}
                                  </span>
                                  <span>·</span>
                                  <span className="font-semibold text-white">
                                    {formatCurrency(apt.price, language)}
                                  </span>
                                  <span>·</span>
                                  <span className="font-mono text-zinc-300">
                                    {apt.clientWhatsapp}
                                  </span>
                                  <span>·</span>
                                  <span>
                                    {t.admin.bookedBy.prefix}{' '}
                                    <span className="text-zinc-200 font-medium">
                                      {formatBookingOrigin(apt, false)}
                                    </span>
                                  </span>
                                  {apt.paymentStatus === 'deposit_paid' && apt.paidAmount && (
                                    <span className="text-emerald-300 font-medium">
                                      ·{' '}
                                      {t.admin.paidDepositTag(
                                        formatCurrency(apt.paidAmount, language)
                                      )}
                                    </span>
                                  )}
                                  {apt.paymentStatus === 'pending_review' && apt.paidAmount && (
                                    <span className="text-amber-300 font-medium">
                                      ·{' '}
                                      {apt.receiptVerification
                                        ? t.admin.paymentVerify.aiReviewTag(
                                            apt.receiptVerification.confidence
                                          )
                                        : t.booking.confirmed.pendingBadge(
                                            formatCurrency(apt.paidAmount, language),
                                            apt.paymentMethod
                                              ? PAYMENT_METHOD_LABELS[language][apt.paymentMethod]
                                              : ''
                                          )}
                                    </span>
                                  )}
                                </div>

                                {/* Reserved Products to Prepare for Pickup */}
                                {apt.reservedProducts && apt.reservedProducts.length > 0 && (
                                  <div className="rounded-2xl bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] px-3.5 py-2.5 space-y-1.5">
                                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--niche-accent)]">
                                      <span className="inline-flex items-center gap-1.5">
                                        <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                                        <span>
                                          {language === 'pt-BR'
                                            ? 'Produtos reservados para retirar na visita'
                                            : 'Productos apartados para recoger en la cita'}
                                        </span>
                                      </span>
                                      <span className="font-mono tabular-nums">
                                        {formatCurrency(
                                          apt.productsTotal ??
                                            apt.reservedProducts.reduce(
                                              (s, p) => s + p.price * p.quantity,
                                              0
                                            ),
                                          language
                                        )}
                                      </span>
                                    </div>
                                    <div className="space-y-1">
                                      {apt.reservedProducts.map((rp) => (
                                        <div
                                          key={rp.productId}
                                          className="flex items-center justify-between gap-2 text-xs text-zinc-200 tabular-nums"
                                        >
                                          <span className="truncate">
                                            {rp.quantity}× {rp.name}
                                          </span>
                                          <span className="font-mono text-zinc-300 shrink-0">
                                            {formatCurrency(rp.price * rp.quantity, language)}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* AI Receipt Audit Badge & Preview */}
                                {(apt.receiptVerification || apt.receiptImage) && (
                                  <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-3 space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      {apt.receiptVerification && (
                                        <span
                                          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                                            apt.receiptVerification.verdict === 'verified'
                                              ? 'text-emerald-300'
                                              : 'text-amber-300'
                                          }`}
                                        >
                                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                          <span>
                                            {apt.receiptVerification.verdict === 'verified'
                                              ? t.admin.paymentVerify.aiVerifiedTag(
                                                  apt.receiptVerification.confidence
                                                )
                                              : t.admin.paymentVerify.aiReviewTag(
                                                  apt.receiptVerification.confidence
                                                )}
                                          </span>
                                        </span>
                                      )}
                                      {apt.receiptImage && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setReceiptPreviewId(
                                              receiptPreviewId === apt.id ? null : apt.id
                                            )
                                          }
                                          className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-300 hover:text-white transition-colors"
                                        >
                                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                          <span>
                                            {receiptPreviewId === apt.id
                                              ? t.admin.paymentVerify.hideReceiptBtn
                                              : t.admin.paymentVerify.viewReceiptBtn}
                                          </span>
                                        </button>
                                      )}
                                    </div>
                                    {apt.receiptVerification?.reason && (
                                      <p className="text-[11px] text-zinc-400 leading-relaxed">
                                        {apt.receiptVerification.reason}
                                      </p>
                                    )}
                                    {receiptPreviewId === apt.id && apt.receiptImage && (
                                      <div className="overflow-hidden rounded-xl border border-white/10 bg-black/50">
                                        <img
                                          src={apt.receiptImage}
                                          alt={apt.clientName}
                                          className="max-h-72 w-full object-contain"
                                        />
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* Primary 2 Actions */}
                                <div className="flex items-center gap-2">
                                  {apt.status === 'pendiente_pago' ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          approvePendingPayment(apt.token);
                                          showSavedToast(t.admin.toasts.paymentApproved);
                                        }}
                                        className="flex-1 min-h-[38px] px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-xs font-semibold text-emerald-100 flex items-center justify-center gap-1.5 transition-colors"
                                      >
                                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                                        <span>{t.admin.paymentVerify.approveBtn}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          rejectPendingPayment(apt.token);
                                          showSavedToast(t.admin.toasts.paymentRejected);
                                        }}
                                        className="min-h-[38px] px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-xs font-medium text-rose-200 flex items-center justify-center gap-1.5 transition-colors"
                                      >
                                        <X className="h-3.5 w-3.5" />
                                        <span>{t.admin.paymentVerify.rejectBtn}</span>
                                      </button>
                                    </>
                                  ) : apt.status !== 'completada' && apt.status !== 'cancelada' ? (
                                    <button
                                      type="button"
                                      onClick={() => handleMarkAttended(apt)}
                                      className="flex-1 min-h-[38px] px-3 rounded-xl bg-white/[0.09] hover:bg-white/[0.14] border border-white/12 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors"
                                    >
                                      <CheckCheck className="h-3.5 w-3.5 text-emerald-300" />
                                      <span>{t.admin.attendedAction}</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateAppointmentStatus(apt.token, 'confirmada')
                                      }
                                      className="flex-1 min-h-[38px] px-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-zinc-200"
                                    >
                                      {t.admin.confirmAction}
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => setWhatsappOpenId(isWaOpen ? null : apt.id)}
                                    className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                                      isWaOpen
                                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-100'
                                        : 'bg-white/[0.05] hover:bg-white/[0.09] border-white/10 text-zinc-200'
                                    }`}
                                  >
                                    <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                                    <span>{t.admin.whatsappBtn}</span>
                                  </button>
                                </div>

                                {/* Subtle Secondary Links Row */}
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
                                        onClick={() =>
                                          updateAppointmentStatus(apt.token, 'cancelada')
                                        }
                                        className="text-zinc-400 hover:text-rose-300 transition-colors"
                                      >
                                        {t.admin.cancelAction}
                                      </button>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => navigate({ screen: 'magic', token: apt.token })}
                                    className="text-zinc-400 hover:text-white inline-flex items-center gap-1 transition-colors"
                                  >
                                    <Ticket className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                                    <span>{t.admin.viewMagicLink}</span>
                                  </button>
                                </div>

                                {/* Inline WhatsApp Reminder Drawer */}
                                {isWaOpen && reminder && (
                                  <div className="rounded-2xl bg-black/40 border border-emerald-400/20 p-3.5 space-y-2.5">
                                    <p className="text-xs text-zinc-200 leading-relaxed">
                                      {reminder.message}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCopyWhatsappMsg(apt.id, reminder.message)
                                        }
                                        className="min-h-[36px] px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 text-xs font-medium inline-flex items-center gap-1.5"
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
                                        className="min-h-[36px] px-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] text-zinc-100 text-xs font-medium inline-flex items-center gap-1.5"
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
          </section>
        )}

        {/* ==================== VIEW 1B: MENSAJES INTERNOS (CLIENTES + SOPORTE) ==================== */}
        {primaryTab === 'mensajes' && (
          <AdminChatTab
            initialTarget={chatTarget}
            onUnreadChange={setUnreadChatCount}
          />
        )}

        {/* ==================== VIEW 2: MI NEGOCIO (Organized Settings Menu) ==================== */}
        {primaryTab === 'negocio' && businessSection === null && (
          <section className="space-y-4">
            {/* Compact Public Page Share Strip */}
            <div className="glass-surface rounded-2xl p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-medium text-zinc-400">{t.admin.bookingLinkLabel}</div>
                <div className="text-xs font-mono text-zinc-200 truncate mt-0.5">
                  {publicBookingUrl}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyBookingLink}
                  className="min-h-[38px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-xs font-medium text-white inline-flex items-center gap-1.5 transition-colors"
                >
                  {copiedLink ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedLink ? t.admin.copiedShort : t.admin.copyLinkShort}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate({ screen: 'booking', slug: business.slug })}
                  aria-label={t.admin.viewPublic}
                  title={t.admin.viewPublic}
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 flex items-center justify-center transition-colors"
                >
                  <ExternalLink className="h-4 w-4 text-[var(--niche-accent)]" />
                </button>
              </div>
            </div>

            <div className="glass-surface rounded-3xl divide-y divide-white/[0.07] overflow-hidden">
              {(
                [
                  {
                    id: 'finanzas' as const,
                    Icon: TrendingUp,
                    title: t.admin.businessMenu.financeTitle,
                    subtitle: t.admin.businessMenu.financeSub(
                      formatPreciseCurrency(weekFinancePreview.ownerNetEarnings, language),
                      formatPreciseCurrency(weekFinancePreview.totalGross, language)
                    ),
                  },
                  {
                    id: 'clientes' as const,
                    Icon: UserRound,
                    title: language === 'pt-BR' ? 'Diretório de Clientes' : 'Directorio de Clientes',
                    subtitle:
                      language === 'pt-BR'
                        ? `${uniqueClientsCount} cliente(s) · Histórico de visitas e WhatsApp pronto`
                        : `${uniqueClientsCount} cliente(s) · Historial de visitas y mensajes WhatsApp`,
                  },
                  {
                    id: 'servicios' as const,
                    Icon: Scissors,
                    title: t.admin.tabs.services,
                    subtitle: t.admin.businessMenu.servicesSub(business.services.length),
                  },
                  {
                    id: 'productos' as const,
                    Icon: ShoppingBag,
                    title: language === 'pt-BR' ? 'Produtos e Estoque' : 'Productos y Stock',
                    subtitle: (() => {
                      const list = business.products ?? [];
                      const activeCount = list.filter((p) => p.active).length;
                      const lowCount = list.filter((p) => p.active && p.stock <= 3).length;
                      if (!business.hasProducts) {
                        return language === 'pt-BR'
                          ? `${list.length} produto(s) · Vitrine pausada (toque para ativar)`
                          : `${list.length} producto(s) · Catálogo pausado (toca para activar)`;
                      }
                      if (lowCount > 0) {
                        return language === 'pt-BR'
                          ? `${activeCount} ativo(s) · ${lowCount} com estoque baixo`
                          : `${activeCount} activo(s) · ${lowCount} con stock bajo`;
                      }
                      return language === 'pt-BR'
                        ? `${activeCount} ativo(s) · Enquadramento automático 4:3`
                        : `${activeCount} activo(s) · Auto-encuadre estudio 4:3`;
                    })(),
                  },
                  {
                    id: 'horarios' as const,
                    Icon: Clock,
                    title: t.admin.tabs.hours,
                    subtitle: t.admin.businessMenu.hoursSub(
                      enabledDaysCount,
                      business.cancelLimitHours,
                      business.hasBreak && business.breaks.length > 0
                    ),
                  },
                  {
                    id: 'pagos' as const,
                    Icon: CreditCard,
                    title: t.admin.tabs.payments,
                    subtitle: t.admin.businessMenu.paymentsSub(
                      PAYMENT_POLICY_META[language][business.payment.policy].short
                    ),
                  },
                  {
                    id: 'equipo' as const,
                    Icon: Users,
                    title: t.admin.businessMenu.teamTitle,
                    subtitle: t.admin.businessMenu.teamSub(
                      business.hasProfessionals ? business.professionals.length : 0
                    ),
                  },
                  {
                    id: 'notificaciones' as const,
                    Icon: BellRing,
                    title: t.admin.businessMenu.notificationsTitle,
                    subtitle: notificationSettings.soundEnabled
                      ? t.admin.businessMenu.notificationsSubActive(
                          t.admin.notifications.tones[notificationSettings.tone].label,
                          notificationSettings.vibrateEnabled
                        )
                      : t.admin.businessMenu.notificationsSubMuted,
                  },
                  {
                    id: 'suscripcion' as const,
                    Icon: Crown,
                    title: language === 'pt-BR' ? 'Meu Plano e Assinatura' : 'Mi Plan y Suscripción',
                    subtitle: (() => {
                      const isPt = language === 'pt-BR';
                      if (business.subscriptionStatus === 'active') {
                        const dateStr = business.subscriptionPaidUntil
                          ? new Date(business.subscriptionPaidUntil).toLocaleDateString(
                              isPt ? 'pt-BR' : 'es-ES',
                              { day: '2-digit', month: 'short', year: 'numeric' }
                            )
                          : null;
                        return dateStr
                          ? isPt
                            ? `Plano ativo · Vigente até ${dateStr}`
                            : `Plan activo · Vigente hasta ${dateStr}`
                          : isPt
                            ? 'Plano ativo'
                            : 'Plan activo';
                      }
                      const days = getTrialDaysRemaining(business.trialEndsAt);
                      if (days !== null && days > 0) {
                        return isPt
                          ? `Teste grátis: ${days} dia(s) restante(s) · Pagar com cartão ou Pix`
                          : `Prueba gratis: ${days} día(s) restante(s) · Pagar con tarjeta o transferencia`;
                      }
                      return isPt
                        ? 'Escolha seu plano mensal ou anual para manter sua agenda ativa'
                        : 'Elige tu plan mensual o anual para mantener tu agenda activa';
                    })(),
                  },
                  {
                    id: 'ajustes' as const,
                    Icon: Settings,
                    title: t.admin.businessMenu.settingsTitle,
                    subtitle: t.admin.businessMenu.settingsSub,
                  },
                ] as const
              ).map(({ id, Icon, title, subtitle }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setBusinessSection(id)}
                  className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-11 w-11 rounded-2xl bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] text-[var(--niche-accent)] flex items-center justify-center shrink-0">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-semibold text-white">{title}</div>
                      <div className="mt-0.5 text-xs text-zinc-400 truncate">{subtitle}</div>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 text-zinc-500 shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Drill-down Back Header when editing a specific business section */}
        {primaryTab === 'negocio' && businessSection !== null && (
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setBusinessSection(null)}
              className="min-h-[40px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="h-4 w-4 text-[var(--niche-accent)]" aria-hidden="true" />
              <span>{t.admin.backToBusiness}</span>
            </button>
          </div>
        )}

        {/* SECTION: SERVICES QUICK EDITOR */}
        {primaryTab === 'negocio' && businessSection === 'servicios' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <input
              ref={servicePhotoInputRef}
              type="file"
              accept="image/*"
              onChange={handleServicePhotoFileChange}
              className="hidden"
            />

            <div className="lg:col-span-7 space-y-3">
              {servicePhotoError && (
                <div
                  role="alert"
                  className="rounded-2xl bg-rose-500/12 border border-rose-400/25 px-4 py-3 text-xs text-rose-200"
                >
                  {servicePhotoError}
                </div>
              )}

              <div className="glass-surface rounded-3xl divide-y divide-white/[0.08]">
                {business.services.map((srv) => {
                  const isEditing = editingServiceId === srv.id;
                  return (
                    <div key={srv.id} className="p-4 sm:p-5">
                      {isEditing ? (
                        <div className="space-y-3.5">
                          {/* Service profile photo editor */}
                          <div className="flex items-center gap-3.5 rounded-2xl bg-black/30 border border-white/[0.08] p-3">
                            <button
                              type="button"
                              onClick={() => triggerServicePhotoPicker('edit')}
                              aria-label={
                                editDraft.image
                                  ? t.admin.servicePhotoChangeBtn
                                  : t.admin.servicePhotoUploadBtn
                              }
                              className="relative h-16 w-16 rounded-2xl overflow-hidden shrink-0 border border-white/15 bg-white/[0.04] hover:border-[var(--niche-accent-border)] flex items-center justify-center group transition-colors"
                            >
                              {editDraft.image ? (
                                <>
                                  <img
                                    src={editDraft.image}
                                    alt={editDraft.name || srv.name}
                                    className="h-full w-full object-cover"
                                  />
                                  <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                    <Camera className="h-4 w-4 text-white" aria-hidden="true" />
                                  </span>
                                </>
                              ) : (
                                <ImagePlus
                                  className="h-5 w-5 text-[var(--niche-accent)]"
                                  aria-hidden="true"
                                />
                              )}
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-medium text-white">
                                {t.admin.servicePhotoLabel}
                              </div>
                              <p className="mt-0.5 text-[11px] text-zinc-400 leading-snug">
                                {t.admin.servicePhotoHint}
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => triggerServicePhotoPicker('edit')}
                                  className="min-h-[36px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white inline-flex items-center gap-1.5 transition-colors"
                                >
                                  <Camera className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                                  <span>
                                    {editDraft.image
                                      ? t.admin.servicePhotoChangeBtn
                                      : t.admin.servicePhotoUploadBtn}
                                  </span>
                                </button>
                                {editDraft.image && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditDraft((prev) => ({ ...prev, image: undefined }))
                                    }
                                    className="min-h-[36px] px-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-xs font-medium text-rose-200 transition-colors"
                                  >
                                    {t.admin.servicePhotoRemoveBtn}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          <input
                            type="text"
                            value={editDraft.name}
                            onChange={(e) =>
                              setEditDraft((prev) => ({ ...prev, name: e.target.value }))
                            }
                            className="w-full min-h-[44px] rounded-xl bg-black/40 border border-white/15 px-3.5 text-sm text-white focus:outline-none focus:border-[var(--niche-accent)]"
                          />
                          <div className="grid grid-cols-2 gap-3">
                            <select
                              value={editDraft.durationMin}
                              onChange={(e) =>
                                setEditDraft((prev) => ({
                                  ...prev,
                                  durationMin: Number(e.target.value),
                                }))
                              }
                              className="min-h-[44px] rounded-xl bg-black/40 border border-white/15 px-3 font-mono text-sm text-white"
                            >
                              {DURATION_OPTIONS.map((m) => (
                                <option key={m} value={m} className="bg-[#11131B]">
                                  {m} {t.common.min}
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              inputMode="numeric"
                              value={editDraft.price}
                              onChange={(e) =>
                                setEditDraft((prev) => ({ ...prev, price: e.target.value }))
                              }
                              className="min-h-[44px] rounded-xl bg-black/40 border border-white/15 px-3.5 font-mono text-sm text-white"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => saveEditService(srv.id)}
                              className="min-h-[42px] px-4 rounded-xl bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] text-xs font-semibold"
                            >
                              {t.common.save}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingServiceId(null)}
                              className="min-h-[42px] px-4 rounded-xl bg-white/[0.06] text-zinc-300 text-xs font-medium"
                            >
                              {t.common.cancel}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => triggerServicePhotoPicker(srv.id)}
                              title={
                                srv.image
                                  ? t.admin.servicePhotoChangeBtn
                                  : t.admin.servicePhotoUploadBtn
                              }
                              aria-label={`${
                                srv.image
                                  ? t.admin.servicePhotoChangeBtn
                                  : t.admin.servicePhotoUploadBtn
                              }: ${srv.name}`}
                              className={`relative h-14 w-14 rounded-2xl overflow-hidden shrink-0 flex items-center justify-center group transition-colors ${
                                srv.image
                                  ? 'border border-white/15 bg-black/40'
                                  : 'border border-dashed border-white/20 bg-white/[0.03] hover:border-[var(--niche-accent-border)] hover:bg-[var(--niche-accent-soft)]'
                              }`}
                            >
                              {srv.image ? (
                                <>
                                  <img
                                    src={srv.image}
                                    alt={srv.name}
                                    className="h-full w-full object-cover"
                                  />
                                  <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                    <Camera className="h-4 w-4 text-white" aria-hidden="true" />
                                  </span>
                                </>
                              ) : (
                                <ImagePlus
                                  className="h-5 w-5 text-[var(--niche-accent)]"
                                  aria-hidden="true"
                                />
                              )}
                            </button>

                            <div className="min-w-0">
                              <div className="text-sm sm:text-base font-semibold text-white truncate">
                                {srv.name}
                              </div>
                              <div className="mt-1 flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                                <span>
                                  {srv.durationMin} {t.common.min}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="text-[var(--niche-accent)] font-medium">
                                  {formatCurrency(srv.price, language)}
                                </span>
                              </div>
                              <div className="mt-1.5 flex items-center gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => triggerServicePhotoPicker(srv.id)}
                                  className="text-[11px] font-medium text-[var(--niche-accent)] hover:underline inline-flex items-center gap-1"
                                >
                                  <Camera className="h-3 w-3" aria-hidden="true" />
                                  <span>
                                    {srv.image
                                      ? t.admin.servicePhotoChangeBtn
                                      : t.admin.servicePhotoUploadBtn}
                                  </span>
                                </button>
                                {srv.image && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveServicePhoto(srv.id)}
                                    className="text-[11px] text-zinc-400 hover:text-rose-300 transition-colors"
                                  >
                                    {t.admin.servicePhotoRemoveBtn}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditService(srv)}
                              className="min-h-[42px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-zinc-200"
                            >
                              {t.common.edit}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteService(srv.id)}
                              aria-label={`Eliminar ${srv.name}`}
                              className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-rose-300 hover:bg-rose-500/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 glass-surface rounded-3xl p-5 space-y-4">
              <h2 className="niche-display text-lg font-semibold text-white">
                {t.admin.newServiceTitle}
              </h2>

              {/* Optional profile photo for new service */}
              <div className="flex items-center gap-3.5 rounded-2xl bg-black/30 border border-white/[0.08] p-3">
                <button
                  type="button"
                  onClick={() => triggerServicePhotoPicker('new')}
                  aria-label={
                    newImage ? t.admin.servicePhotoChangeBtn : t.admin.servicePhotoUploadBtn
                  }
                  className={`relative h-14 w-14 rounded-2xl overflow-hidden shrink-0 flex items-center justify-center group transition-colors ${
                    newImage
                      ? 'border border-white/15 bg-black/40'
                      : 'border border-dashed border-white/20 bg-white/[0.03] hover:border-[var(--niche-accent-border)]'
                  }`}
                >
                  {newImage ? (
                    <>
                      <img src={newImage} alt="" className="h-full w-full object-cover" />
                      <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <Camera className="h-4 w-4 text-white" aria-hidden="true" />
                      </span>
                    </>
                  ) : (
                    <ImagePlus
                      className="h-5 w-5 text-[var(--niche-accent)]"
                      aria-hidden="true"
                    />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-white">
                    {t.admin.servicePhotoLabel}
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-400 leading-snug">
                    {t.admin.servicePhotoHint}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => triggerServicePhotoPicker('new')}
                      className="min-h-[34px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Camera className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                      <span>
                        {newImage
                          ? t.admin.servicePhotoChangeBtn
                          : t.admin.servicePhotoUploadBtn}
                      </span>
                    </button>
                    {newImage && (
                      <button
                        type="button"
                        onClick={() => setNewImage(undefined)}
                        className="min-h-[34px] px-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-xs font-medium text-rose-200 transition-colors"
                      >
                        {t.admin.servicePhotoRemoveBtn}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t.admin.newServicePlaceholder}
                className="w-full min-h-[48px] rounded-xl bg-black/35 border border-white/12 px-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent)]"
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    {t.create.durationLabel}
                  </label>
                  <div className="relative">
                    <Clock className="h-4 w-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={newDuration}
                      onChange={(e) => setNewDuration(Number(e.target.value))}
                      className="w-full min-h-[46px] rounded-xl bg-black/35 border border-white/12 pl-9 pr-3 font-mono text-sm text-white"
                    >
                      {DURATION_OPTIONS.map((m) => (
                        <option key={m} value={m} className="bg-[#11131B]">
                          {m} {t.common.min}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    {t.create.priceLabel} ({language === 'pt-BR' ? 'R$' : '$'})
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl bg-black/35 border border-white/12 px-3.5 font-mono text-sm text-white"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={handleAddService}
                className="w-full min-h-[50px] rounded-2xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" />
                <span>{t.admin.addServiceBtn}</span>
              </button>
            </div>
          </section>
        )}

        {/* SECTION: HOURS & BREAKS QUICK EDITOR */}
        {primaryTab === 'negocio' && businessSection === 'horarios' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-8 glass-surface rounded-3xl p-5 divide-y divide-white/[0.07]">
              {business.hours.map((day) => {
                const dayLabel = DAY_LABELS[language][day.key].full;
                return (
                  <div
                    key={day.key}
                    className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleDay(day.key)}
                      className="min-h-[44px] flex items-center gap-3 text-left"
                    >
                      <span
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                          day.enabled ? 'bg-[var(--niche-accent)]' : 'bg-white/15'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                            day.enabled
                              ? 'translate-x-6 bg-[var(--niche-accent-fg)]'
                              : 'translate-x-1 bg-zinc-300'
                          }`}
                        />
                      </span>
                      <span
                        className={`text-sm font-medium ${
                          day.enabled ? 'text-white' : 'text-zinc-500'
                        }`}
                      >
                        {dayLabel}
                      </span>
                    </button>

                    {day.enabled ? (
                      <div className="flex items-center gap-2 pl-14 sm:pl-0">
                        <select
                          value={day.open}
                          onChange={(e) => handleUpdateHourField(day.key, 'open', e.target.value)}
                          className="min-h-[42px] rounded-xl bg-black/40 border border-white/12 px-3 font-mono text-sm text-white"
                        >
                          {TIME_OPTIONS.map((opt) => (
                            <option key={opt} value={opt} className="bg-[#11131B]">
                              {opt}
                            </option>
                          ))}
                        </select>
                        <span className="text-xs text-zinc-500">{t.common.to}</span>
                        <select
                          value={day.close}
                          onChange={(e) => handleUpdateHourField(day.key, 'close', e.target.value)}
                          className="min-h-[42px] rounded-xl bg-black/40 border border-white/12 px-3 font-mono text-sm text-white"
                        >
                          {TIME_OPTIONS.map((opt) => (
                            <option key={opt} value={opt} className="bg-[#11131B]">
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <span className="text-xs text-zinc-500 pl-14 sm:pl-0">
                        {t.common.closed}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-4 space-y-4">
              <div className="glass-surface rounded-3xl p-5 space-y-4">
                <div>
                  <h2 className="niche-display text-lg font-semibold text-white">
                    {t.admin.cancelPolicyTitle}
                  </h2>
                  <p className="mt-1 text-xs text-zinc-400 leading-relaxed">
                    {t.admin.cancelPolicyDesc}
                  </p>
                </div>
                <div className="grid grid-cols-5 lg:grid-cols-3 gap-2">
                  {CANCEL_OPTIONS.map((hrs) => {
                    const active = business.cancelLimitHours === hrs;
                    return (
                      <button
                        key={hrs}
                        type="button"
                        onClick={() => handleUpdateCancelHours(hrs)}
                        className={`min-h-[46px] rounded-xl font-mono text-sm font-medium transition-colors ${
                          active
                            ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold'
                            : 'bg-white/[0.04] border border-white/10 text-zinc-300 hover:bg-white/[0.08]'
                        }`}
                      >
                        {hrs}h
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="glass-surface rounded-3xl p-5 space-y-4">
                <button
                  type="button"
                  role="switch"
                  aria-checked={business.hasBreak}
                  onClick={handleToggleAdminBreak}
                  className="w-full flex items-start justify-between gap-3 text-left"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Coffee
                        className="h-4 w-4 text-[var(--niche-accent)]"
                        aria-hidden="true"
                      />
                      <h2 className="niche-display text-base font-semibold text-white">
                        {t.admin.breaksCardTitle}
                      </h2>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400 leading-relaxed">
                      {t.admin.breaksCardDesc}
                    </p>
                  </div>
                  <span
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors mt-0.5 ${
                      business.hasBreak ? 'bg-[var(--niche-accent)]' : 'bg-white/15'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                        business.hasBreak
                          ? 'translate-x-6 bg-[var(--niche-accent-fg)]'
                          : 'translate-x-1 bg-zinc-300'
                      }`}
                    />
                  </span>
                </button>

                {business.hasBreak && (
                  <div className="space-y-3">
                    {business.breaks.map((brk) => (
                      <div
                        key={brk.id}
                        className="rounded-2xl bg-black/30 border border-white/[0.08] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={brk.label}
                            onChange={(e) =>
                              handleUpdateAdminBreak(brk.id, 'label', e.target.value)
                            }
                            placeholder={t.create.breakLabelPlaceholder}
                            className="flex-1 min-w-0 min-h-[40px] rounded-xl bg-black/45 border border-white/12 px-3 text-xs text-white focus:outline-none focus:border-[var(--niche-accent)]"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveAdminBreak(brk.id)}
                            aria-label={`Eliminar ${brk.label}`}
                            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-rose-300 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            value={brk.start}
                            onChange={(e) =>
                              handleUpdateAdminBreak(brk.id, 'start', e.target.value)
                            }
                            className="flex-1 min-h-[40px] rounded-xl bg-black/45 border border-white/12 px-2.5 font-mono text-xs text-white"
                          >
                            {TIME_OPTIONS.map((opt) => (
                              <option key={opt} value={opt} className="bg-[#11131B]">
                                {opt}
                              </option>
                            ))}
                          </select>
                          <span className="text-xs text-zinc-500">{t.common.to}</span>
                          <select
                            value={brk.end}
                            onChange={(e) =>
                              handleUpdateAdminBreak(brk.id, 'end', e.target.value)
                            }
                            className="flex-1 min-h-[40px] rounded-xl bg-black/45 border border-white/12 px-2.5 font-mono text-xs text-white"
                          >
                            {TIME_OPTIONS.map((opt) => (
                              <option key={opt} value={opt} className="bg-[#11131B]">
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={handleAddAdminBreak}
                      className="w-full min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-xs font-medium text-zinc-200 flex items-center justify-center gap-1.5"
                    >
                      <Plus className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                      <span>{t.create.addAnotherBreak}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* SECTION: PAYMENTS POLICY QUICK EDITOR */}
        {primaryTab === 'negocio' && businessSection === 'pagos' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-12">
              <OwnerPaymentSetupGuide language={language} payment={business.payment} />
            </div>

            <div className="lg:col-span-7 glass-surface rounded-3xl p-5 space-y-3">
              <h2 className="niche-display text-lg font-semibold text-white">
                {t.create.paymentPolicyHeading}
              </h2>
              {PAYMENT_POLICIES.map((pol) => {
                const active = business.payment.policy === pol;
                const meta = PAYMENT_POLICY_META[language][pol];
                return (
                  <button
                    key={pol}
                    type="button"
                    onClick={() => handleUpdatePaymentPolicy(pol)}
                    className={`w-full text-left rounded-2xl p-4 transition-all border ${
                      active
                        ? 'bg-[var(--niche-accent-soft)] border-[var(--niche-accent-border)]'
                        : 'bg-black/25 border-white/[0.08] hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-white">{meta.title}</div>
                        <p className="mt-1 text-xs text-zinc-400">{meta.desc}</p>
                      </div>
                      <span
                        className={`mt-0.5 h-5 w-5 rounded-full border flex items-center justify-center shrink-0 ${
                          active
                            ? 'border-[var(--niche-accent)] bg-[var(--niche-accent)] text-[var(--niche-accent-fg)]'
                            : 'border-white/25'
                        }`}
                      >
                        {active && <Check className="h-3.5 w-3.5" />}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-5 space-y-4">
              {business.payment.policy === 'fixed_deposit' && (
                <div className="glass-surface rounded-3xl p-5 space-y-3">
                  <label className="block text-sm font-medium text-white">
                    {t.create.fixedDepositLabel} ({language === 'pt-BR' ? 'R$' : '$'})
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={business.payment.fixedAmount}
                    onChange={(e) => {
                      updatePayment({
                        ...business.payment,
                        fixedAmount: Math.max(0, Number(e.target.value) || 0),
                      });
                      showSavedToast(t.admin.toasts.paymentsUpdated);
                    }}
                    className="w-full min-h-[48px] rounded-xl bg-black/40 border border-white/12 px-4 font-mono text-base text-white"
                  />
                </div>
              )}

              {business.payment.policy === 'percent_deposit' && (
                <div className="glass-surface rounded-3xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-white">
                      {t.create.percentDepositLabel}
                    </span>
                    <span className="font-mono text-sm font-semibold text-[var(--niche-accent)]">
                      {business.payment.percentAmount}%
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {PERCENT_PRESETS.map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => {
                          updatePayment({ ...business.payment, percentAmount: pct });
                          showSavedToast(t.admin.toasts.paymentsUpdated);
                        }}
                        className={`min-h-[46px] rounded-xl font-mono text-sm font-medium ${
                          business.payment.percentAmount === pct
                            ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold'
                            : 'bg-white/[0.05] border border-white/10 text-zinc-300'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="glass-surface rounded-3xl p-5 space-y-3">
                <h3 className="niche-display text-base font-semibold text-white">
                  {t.create.paymentMethodsHeading}
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {ALL_PAYMENT_METHODS.filter(
                    (method) => language === 'pt-BR' || method !== 'pix'
                  ).map((method) => {
                    const active = business.payment.acceptedMethods.includes(method);
                    const disabled = business.payment.policy !== 'none' && method === 'cash';
                    return (
                      <button
                        key={method}
                        type="button"
                        disabled={disabled}
                        onClick={() => handleToggleAdminPaymentMethod(method)}
                        className={`min-h-[46px] px-3 rounded-xl text-xs font-medium flex items-center justify-between gap-2 border ${
                          disabled
                            ? 'bg-white/[0.015] border-white/[0.05] text-zinc-600 cursor-not-allowed'
                            : active
                              ? 'bg-[var(--niche-accent-soft-strong)] border-[var(--niche-accent-border)] text-white'
                              : 'bg-white/[0.04] border-white/10 text-zinc-300'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 truncate">
                          {method === 'card' && <CreditCard className="h-3.5 w-3.5 shrink-0" />}
                          {method === 'pix' && <QrCode className="h-3.5 w-3.5 shrink-0" />}
                          {method === 'transfer' && <Landmark className="h-3.5 w-3.5 shrink-0" />}
                          {method === 'cash' && <Banknote className="h-3.5 w-3.5 shrink-0" />}
                          <span className="truncate">
                            {PAYMENT_METHOD_LABELS[language][method]}
                          </span>
                        </span>
                        {active && !disabled && (
                          <Check className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {business.payment.policy !== 'none' && (
              <div className="lg:col-span-12">
                <HybridPaymentConfigCard
                  accentVariant="niche"
                  verificationMode={business.payment.verificationMode ?? 'hybrid'}
                  aiAutoApprove={business.payment.aiAutoApprove ?? true}
                  bankDetails={
                    business.payment.bankDetails ?? {
                      bankName: '',
                      accountHolder: business.name,
                      accountIdentifier: '',
                      instructions: '',
                    }
                  }
                  onModeChange={(mode) => {
                    updatePayment({
                      ...business.payment,
                      verificationMode: mode,
                    });
                    showSavedToast(t.admin.toasts.paymentsUpdated);
                  }}
                  onAiAutoApproveChange={(auto) => {
                    updatePayment({
                      ...business.payment,
                      aiAutoApprove: auto,
                    });
                    showSavedToast(t.admin.toasts.paymentsUpdated);
                  }}
                  onBankDetailsChange={(details) => {
                    updatePayment({
                      ...business.payment,
                      bankDetails: details,
                    });
                  }}
                  onSaveAccounts={() => {
                    const current = business.payment.bankDetails;
                    if (current) {
                      updatePayment({
                        ...business.payment,
                        bankDetails: {
                          ...current,
                          bankName: current.bankName.trim(),
                          accountHolder: current.accountHolder.trim(),
                          accountIdentifier: current.accountIdentifier.trim(),
                          instructions: current.instructions?.trim() || '',
                          stripePaymentLink: current.stripePaymentLink?.trim() || '',
                          stripeConnectAccountId: current.stripeConnectAccountId?.trim() || '',
                        },
                      });
                    }
                    showSavedToast(t.admin.toasts.paymentsUpdated);
                  }}
                />
              </div>
            )}
          </section>
        )}

        {/* SECTION: BUSINESS FINANCES, INTERACTIVE CHARTS & PAYROLL */}
        {primaryTab === 'negocio' && businessSection === 'finanzas' && (
          <AdminFinanceTab onSaved={showSavedToast} />
        )}

        {/* SECTION: CLIENT DIRECTORY (CRM, VISIT HISTORY & PRESET WHATSAPP MESSAGES) */}
        {primaryTab === 'negocio' && businessSection === 'clientes' && (
          <AdminClientsTab
            onSaved={showSavedToast}
            onOpenClientChat={(target) => {
              setChatTarget({ mode: 'client', ...target });
              setPrimaryTab('mensajes');
              setBusinessSection(null);
            }}
          />
        )}

        {/* SECTION: RETAIL PRODUCTS & INVENTORY STOCK */}
        {primaryTab === 'negocio' && businessSection === 'productos' && (
          <AdminProductsTab onSaved={showSavedToast} />
        )}

        {/* SECTION: TEAM, COMMISSIONS & PERSONAL PINS */}
        {primaryTab === 'negocio' && businessSection === 'equipo' && (
          <AdminTeamTab onSaved={showSavedToast} />
        )}

        {/* SECTION: NOTIFICATIONS & SOUND SETTINGS */}
        {primaryTab === 'negocio' && businessSection === 'notificaciones' && (
          <AdminNotificationsTab onSaved={showSavedToast} />
        )}

        {/* SECTION: PLATFORM SUBSCRIPTION & MEMBERSHIP BILLING */}
        {primaryTab === 'negocio' && businessSection === 'suscripcion' && (
          <OwnerSubscriptionBillingCard onSuccessToast={showSavedToast} />
        )}

        {/* SECTION: NICHE APPEARANCE & BOSS PIN SETTINGS */}
        {primaryTab === 'negocio' && businessSection === 'ajustes' && (
          <AdminSettingsTab onSaved={showSavedToast} />
        )}
      </div>

      {/* Bottom Sheet for Manual Booking & Quick Time Blocker */}
      <AdminQuickActionSheet
        open={quickSheetOpen}
        initialMode={quickSheetMode}
        onClose={() => setQuickSheetOpen(false)}
        onSuccess={showSavedToast}
      />

      {/* Notifications Center Drawer */}
      <AdminNotificationsSheet
        open={notifsSheetOpen}
        onClose={() => setNotifsSheetOpen(false)}
        onOpenSettings={() => {
          setPrimaryTab('negocio');
          setBusinessSection('notificaciones');
        }}
      />
    </main>
  );
}
