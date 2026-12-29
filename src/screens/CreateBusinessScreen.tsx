import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Check,
  Clock,
  Coffee,
  Copy,
  CreditCard,
  ExternalLink,
  Globe,
  KeyRound,
  Landmark,
  LocateFixed,
  Pencil,
  Plus,
  QrCode,
  ShieldAlert,
  Store,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getNicheConfig, getPresetServicesForNiche, NICHE_LIST } from '../config/niches';
import {
  BILLING_PLANS,
  calculatePlanPricing,
  formatPlanMoney,
  TRIAL_DAYS,
} from '../config/pricing';
import {
  ALL_TIMEZONE_OPTIONS,
  detectBrowserTimezone,
  getDefaultTimezoneForCountryCode,
  getDefaultTimezoneForLanguage,
  getTimezoneCurrentTimeLabel,
  getTimezoneOffsetLabel,
  getTimezoneOptionLabel,
  TIMEZONE_GROUPS,
} from '../config/timezones';
import { DEFAULT_HOURS, useApp } from '../context/AppContext';
import { usePreviewMorph, useViewTransition } from '../hooks/useTurnoMotion';
import {
  COUNTRY_CODES,
  DAY_LABELS,
  getDefaultCountryCodeForLanguage,
  PAYMENT_METHOD_LABELS,
  PAYMENT_POLICY_META,
} from '../i18n/translations';
import { HybridPaymentConfigCard } from '../components/HybridPaymentConfigCard';
import { NicheGlyphIcon } from '../components/NicheAtmosphereEffects';
import { LandingShowcaseScreen } from './LandingShowcaseScreen';
import {
  AppLanguage,
  BillingCycleId,
  BusinessConfig,
  BusinessInvite,
  BusinessNiche,
  DaySchedule,
  PaymentBankDetails,
  PaymentMethodId,
  PaymentPolicyType,
  PaymentVerificationMode,
  ProfessionalItem,
  ScheduleBreak,
  ServiceItem,
} from '../types';
import {
  buildPublicUrl,
  copyToClipboard,
  formatCurrency,
  generateUniqueProfessionalPin,
  getLocalDateISO,
  slugifyBusinessName,
  timeToMinutes,
} from '../utils/scheduling';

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

function PaymentMethodIcon({ method }: { method: PaymentMethodId }) {
  switch (method) {
    case 'card':
      return <CreditCard className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'pix':
      return <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'transfer':
      return <Landmark className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'cash':
      return <Banknote className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
}

export function CreateBusinessScreen({
  inviteToken,
  initialPlan,
  skipIntro,
}: {
  inviteToken?: string;
  initialPlan?: BillingCycleId;
  skipIntro?: boolean;
}) {
  const {
    language,
    setLanguage,
    t,
    saveBusinessConfig,
    navigate,
    systemToken,
    selfServiceSignup,
    platformBilling,
    validateInviteToken,
  } = useApp();

  const customMonthlyBase =
    language === 'pt-BR' ? platformBilling.monthlyPriceBrl : platformBilling.monthlyPriceUsd;

  const [inviteCheckStatus, setInviteCheckStatus] = useState<
    'checking' | 'valid' | 'admin_bypass' | 'not_found' | 'used' | 'revoked' | 'expired'
  >(() => (systemToken && !inviteToken ? 'admin_bypass' : 'checking'));
  const [inviteProspectName, setInviteProspectName] = useState<string | null>(null);
  const [inviteRecord, setInviteRecord] = useState<BusinessInvite | null>(null);
  const [selectedBillingCycle, setSelectedBillingCycle] = useState<BillingCycleId>(
    initialPlan ?? 'annual'
  );
  const [enteredWizard, setEnteredWizard] = useState<boolean>(
    () => Boolean(skipIntro) || !inviteToken
  );

  useEffect(() => {
    if (initialPlan) {
      setSelectedBillingCycle(initialPlan);
    }
  }, [initialPlan]);

  // Order: 1 = Business, 2 = Services, 3 = Hours, 4 = Payments
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const wizardStepRef = useRef<HTMLElement | null>(null);
  const previewCardRef = useRef<HTMLDivElement | null>(null);
  const errorBannerRef = useRef<HTMLDivElement | null>(null);
  useViewTransition(wizardStepRef, step, { scrollTop: true, staggerChildren: true, slideX: 16 });
  const [selectedNiche, setSelectedNiche] = useState<BusinessNiche>('barberia');
  usePreviewMorph(previewCardRef, `${selectedNiche}`);
  const [servicesCustomized, setServicesCustomized] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState(() => getNicheConfig('barberia').category[language]);
  const [address, setAddress] = useState('');
  const [countryCode, setCountryCode] = useState(() => getDefaultCountryCodeForLanguage(language));
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [timezone, setTimezone] = useState(() => getDefaultTimezoneForLanguage(language));
  const [timezoneManuallySet, setTimezoneManuallySet] = useState(false);
  const [clockNowMs, setClockNowMs] = useState(() => Date.now());
  const [pin, setPin] = useState('');
  const [cancelLimitHours, setCancelLimitHours] = useState(4);

  // Professionals state
  const [hasProfessionals, setHasProfessionals] = useState(false);
  const [professionals, setProfessionals] = useState<ProfessionalItem[]>([]);
  const [newProName, setNewProName] = useState('');

  // Services & Hours state (4 services auto-populated from chosen niche)
  const [services, setServices] = useState<ServiceItem[]>(() =>
    getPresetServicesForNiche('barberia', language)
  );
  const [hours, setHours] = useState<DaySchedule[]>(() => DEFAULT_HOURS.map((d) => ({ ...d })));
  const [hasBreak, setHasBreak] = useState(false);
  const [breaks, setBreaks] = useState<ScheduleBreak[]>([
    {
      id: 'brk-1',
      label: language === 'pt-BR' ? 'Almoço' : 'Almuerzo',
      start: '13:00',
      end: '14:00',
    },
  ]);

  // Step 4: Payments state
  const [paymentPolicy, setPaymentPolicy] = useState<PaymentPolicyType>('none');
  const [fixedAmount, setFixedAmount] = useState(language === 'pt-BR' ? '40' : '20');
  const [percentAmount, setPercentAmount] = useState(30);
  const [acceptedMethods, setAcceptedMethods] = useState<PaymentMethodId[]>(() =>
    language === 'pt-BR' ? ['pix', 'card', 'transfer'] : ['card', 'transfer']
  );
  const [verificationMode, setVerificationMode] = useState<PaymentVerificationMode>('hybrid');
  const [aiAutoApprove, setAiAutoApprove] = useState(true);
  const [bankDetails, setBankDetails] = useState<PaymentBankDetails>(() =>
    language === 'pt-BR'
      ? {
          bankName: 'Pix / Nubank',
          accountHolder: '',
          accountIdentifier: '',
          instructions: '',
        }
      : {
          bankName: 'Zelle / Transferencia Bancaria',
          accountHolder: '',
          accountIdentifier: '',
          instructions: '',
        }
  );

  // New service mini-form & inline service editor
  const [newSrvName, setNewSrvName] = useState('');
  const [newSrvDuration, setNewSrvDuration] = useState(45);
  const [newSrvPrice, setNewSrvPrice] = useState(language === 'pt-BR' ? '90' : '45');
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [editSrvName, setEditSrvName] = useState('');
  const [editSrvDuration, setEditSrvDuration] = useState(45);
  const [editSrvPrice, setEditSrvPrice] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewImgFailed, setPreviewImgFailed] = useState(false);

  const focusFieldById = (id: string) => {
    window.requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (el) {
        el.focus({ preventScroll: true });
      }
    });
  };

  useEffect(() => {
    if (!errorMsg) return;
    window.requestAnimationFrame(() => {
      errorBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, [errorMsg]);

  // Success state
  const [createdBusiness, setCreatedBusiness] = useState<BusinessConfig | null>(null);
  const [copiedKey, setCopiedKey] = useState<'admin' | 'client' | null>(null);

  const activeNiche = getNicheConfig(selectedNiche);
  const previewSlug = slugifyBusinessName(
    name || (language === 'pt-BR' ? 'meu-negocio' : 'mi-negocio')
  );

  const handleSelectNiche = (nicheId: BusinessNiche) => {
    const cfg = getNicheConfig(nicheId);
    setSelectedNiche(nicheId);
    setCategory(cfg.category[language]);
    setServices(getPresetServicesForNiche(nicheId, language));
    setServicesCustomized(false);
    setPreviewImgFailed(false);
    setErrorMsg(null);
  };

  useEffect(() => {
    const id = window.setInterval(() => setClockNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!inviteToken) {
      setInviteCheckStatus(systemToken ? 'admin_bypass' : 'not_found');
      setInviteProspectName(null);
      setInviteRecord(null);
      return;
    }
    setInviteCheckStatus('checking');
    validateInviteToken(inviteToken).then((res) => {
      if (cancelled) return;
      setInviteCheckStatus(res.status);
      setInviteRecord(res.invite ?? null);
      if (res.status === 'valid' && res.invite) {
        setInviteProspectName(res.invite.prospectName);
        if (res.invite.language !== language) {
          setLanguage(res.invite.language);
        }
        setName((prev) => (prev.trim() ? prev : res.invite!.prospectName));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [inviteToken, systemToken, validateInviteToken]);

  useEffect(() => {
    setCountryCode(getDefaultCountryCodeForLanguage(language));
    if (!timezoneManuallySet) {
      setTimezone(getDefaultTimezoneForLanguage(language));
    }
    setFixedAmount((prev) => (prev === '40' || prev === '20' ? (language === 'pt-BR' ? '40' : '20') : prev));
    setAcceptedMethods((prev) => {
      if (language !== 'pt-BR') {
        const withoutPix = prev.filter((m) => m !== 'pix');
        return withoutPix.length > 0 ? withoutPix : ['card', 'transfer'];
      }
      return prev;
    });
    setNewSrvPrice((prev) => (prev === '90' || prev === '45' ? (language === 'pt-BR' ? '90' : '45') : prev));
    if (!servicesCustomized) {
      setServices(getPresetServicesForNiche(selectedNiche, language));
    }
  }, [language, selectedNiche, servicesCustomized, timezoneManuallySet]);

  const handleLanguageSwitch = (nextLang: AppLanguage) => {
    setLanguage(nextLang);
    setCountryCode(getDefaultCountryCodeForLanguage(nextLang));
    if (!timezoneManuallySet) {
      setTimezone(getDefaultTimezoneForLanguage(nextLang));
    }
    const cfg = getNicheConfig(selectedNiche);
    if (category === cfg.category.es || category === cfg.category['pt-BR']) {
      setCategory(cfg.category[nextLang]);
    }
    if (!servicesCustomized) {
      setServices(getPresetServicesForNiche(selectedNiche, nextLang));
    }
    setErrorMsg(null);
  };

  const handleCountryCodeChange = (nextCode: string) => {
    setCountryCode(nextCode);
    if (!timezoneManuallySet) {
      setTimezone(getDefaultTimezoneForCountryCode(nextCode, language));
    }
  };

  const handleDetectTimezone = () => {
    const detected = detectBrowserTimezone(language);
    setTimezone(detected);
    setTimezoneManuallySet(true);
    setClockNowMs(Date.now());
  };

  const timezoneMeta = getTimezoneOptionLabel(timezone, language);
  const timezoneLiveClock = getTimezoneCurrentTimeLabel(timezone, language, clockNowMs);
  const timezoneUtcOffset = getTimezoneOffsetLabel(timezone, clockNowMs);
  const isCustomDetectedTimezone = !ALL_TIMEZONE_OPTIONS.some((z) => z.iana === timezone);

  const addProfessional = () => {
    const clean = newProName.trim();
    if (!clean) return;
    if (professionals.some((p) => p.name.trim().toLowerCase() === clean.toLowerCase())) {
      setErrorMsg(
        language === 'pt-BR'
          ? 'Já existe um profissional com esse nome. Diferencie com sobrenome (ex.: Carlos Silva).'
          : 'Ya existe un profesional con ese nombre. Diferéncialo con apellido (ej.: Carlos Silva).'
      );
      return;
    }
    setProfessionals((prev) => [
      ...prev,
      {
        id: `pro-${Date.now()}`,
        name: clean,
        pin: generateUniqueProfessionalPin(pin || '1234', prev),
        commissionPercent: 40,
        addedAt: getLocalDateISO(0, timezone),
      },
    ]);
    setNewProName('');
    setErrorMsg(null);
  };

  const removeProfessional = (id: string) => {
    setProfessionals((prev) => prev.filter((p) => p.id !== id));
  };

  const handleStep1Next = () => {
    if (name.trim().length < 2) {
      setErrorMsg(t.create.errors.nameRequired);
      focusFieldById('biz-name');
      return;
    }
    if (whatsappNumber.replace(/\D/g, '').length < 8) {
      setErrorMsg(t.create.errors.whatsappRequired);
      focusFieldById('biz-wa');
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setErrorMsg(t.create.errors.pinRequired);
      focusFieldById('biz-pin');
      return;
    }
    if (hasProfessionals) {
      const pending = newProName.trim();
      if (professionals.length === 0 && !pending) {
        setErrorMsg(t.create.errors.professionalRequired);
        return;
      }
      if (pending) {
        if (professionals.some((p) => p.name.trim().toLowerCase() === pending.toLowerCase())) {
          setErrorMsg(
            language === 'pt-BR'
              ? 'Já existe um profissional com esse nome. Diferencie com sobrenome.'
              : 'Ya existe un profesional con ese nombre. Diferéncialo con apellido.'
          );
          return;
        }
        setProfessionals((prev) => [
          ...prev,
          {
            id: `pro-${Date.now()}`,
            name: pending,
            pin: generateUniqueProfessionalPin(pin || '1234', prev),
            commissionPercent: 40,
            addedAt: getLocalDateISO(0, timezone),
          },
        ]);
        setNewProName('');
      }
    }
    setErrorMsg(null);
    setStep(2);
  };

  const handleStep2Next = () => {
    if (services.length === 0) {
      setErrorMsg(t.create.errors.servicesEmpty);
      return;
    }
    setErrorMsg(null);
    setStep(3);
  };

  const handleStep3Next = () => {
    const anyEnabled = hours.some((d) => d.enabled);
    if (!anyEnabled) {
      setErrorMsg(t.create.errors.hoursEmpty);
      return;
    }
    const invalidDay = hours.find(
      (d) => d.enabled && timeToMinutes(d.close) <= timeToMinutes(d.open)
    );
    if (invalidDay) {
      const dayLabel = DAY_LABELS[language][invalidDay.key].full;
      setErrorMsg(t.create.errors.hoursInvalidRange(dayLabel));
      return;
    }
    if (hasBreak && breaks.some((b) => timeToMinutes(b.end) <= timeToMinutes(b.start))) {
      setErrorMsg(t.create.errors.breakInvalidRange);
      return;
    }
    setErrorMsg(null);
    setStep(4);
  };

  const toggleDay = (key: DaySchedule['key']) => {
    setHours((prev) => prev.map((d) => (d.key === key ? { ...d, enabled: !d.enabled } : d)));
  };

  const updateDayTime = (key: DaySchedule['key'], field: 'open' | 'close', value: string) => {
    setHours((prev) => prev.map((d) => (d.key === key ? { ...d, [field]: value } : d)));
  };

  const applySchedulePreset = (preset: 'mon-sat' | 'mon-fri') => {
    setHours((prev) =>
      prev.map((d) => {
        if (preset === 'mon-sat') {
          const isSun = d.key === 'dom';
          return {
            ...d,
            enabled: !isSun,
            open: '09:30',
            close: '20:00',
          };
        }
        const isWeekend = d.key === 'sab' || d.key === 'dom';
        return {
          ...d,
          enabled: !isWeekend,
          open: '09:00',
          close: '19:00',
        };
      })
    );
    setErrorMsg(null);
  };

  const activeSchedulePreset: 'mon-sat' | 'mon-fri' | null = (() => {
    const isMonSat = hours.every((d) =>
      d.key === 'dom' ? !d.enabled : d.enabled && d.open === '09:30' && d.close === '20:00'
    );
    if (isMonSat) return 'mon-sat';
    const isMonFri = hours.every((d) =>
      d.key === 'sab' || d.key === 'dom'
        ? !d.enabled
        : d.enabled && d.open === '09:00' && d.close === '19:00'
    );
    if (isMonFri) return 'mon-fri';
    return null;
  })();

  const addService = () => {
    const cleanName = newSrvName.trim();
    const parsedPrice = Number(newSrvPrice);
    if (!cleanName) {
      setErrorMsg(t.create.errors.serviceNameRequired);
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setErrorMsg(t.create.errors.priceInvalid);
      return;
    }
    setServices((prev) => [
      ...prev,
      {
        id: `srv-${Date.now()}`,
        name: cleanName,
        description:
          language === 'pt-BR'
            ? 'Atendimento personalizado no estúdio.'
            : 'Servicio personalizado en estudio.',
        durationMin: newSrvDuration,
        price: Math.round(parsedPrice),
      },
    ]);
    setServicesCustomized(true);
    setNewSrvName('');
    setNewSrvPrice(language === 'pt-BR' ? '90' : '45');
    setErrorMsg(null);
  };

  const removeService = (id: string) => {
    setServices((prev) => prev.filter((s) => s.id !== id));
    if (editingServiceId === id) {
      setEditingServiceId(null);
    }
    setServicesCustomized(true);
  };

  const startEditService = (srv: ServiceItem) => {
    setEditingServiceId(srv.id);
    setEditSrvName(srv.name);
    setEditSrvDuration(srv.durationMin);
    setEditSrvPrice(String(srv.price));
    setErrorMsg(null);
  };

  const cancelEditService = () => {
    setEditingServiceId(null);
    setErrorMsg(null);
  };

  const saveEditService = (id: string) => {
    const cleanName = editSrvName.trim();
    const parsedPrice = Number(editSrvPrice);
    if (!cleanName) {
      setErrorMsg(t.create.errors.serviceNameRequired);
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setErrorMsg(t.create.errors.priceInvalid);
      return;
    }
    setServices((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              name: cleanName,
              durationMin: editSrvDuration,
              price: Math.round(parsedPrice),
            }
          : s
      )
    );
    setServicesCustomized(true);
    setEditingServiceId(null);
    setErrorMsg(null);
  };

  const toggleHasBreak = () => {
    setHasBreak((prev) => {
      const next = !prev;
      if (next && breaks.length === 0) {
        setBreaks([
          {
            id: `brk-${Date.now()}`,
            label: t.create.breakDefaultLabel,
            start: '13:00',
            end: '14:00',
          },
        ]);
      }
      return next;
    });
    setErrorMsg(null);
  };

  const addAnotherBreak = () => {
    setBreaks((prev) => [
      ...prev,
      {
        id: `brk-${Date.now()}`,
        label: t.create.breakExtraLabel,
        start: '16:30',
        end: '17:00',
      },
    ]);
  };

  const updateBreakField = (id: string, field: 'label' | 'start' | 'end', value: string) => {
    setBreaks((prev) => prev.map((b) => (b.id === id ? { ...b, [field]: value } : b)));
  };

  const removeBreak = (id: string) => {
    setBreaks((prev) => {
      const next = prev.filter((b) => b.id !== id);
      if (next.length === 0) setHasBreak(false);
      return next;
    });
  };

  const togglePaymentMethod = (method: PaymentMethodId) => {
    setAcceptedMethods((prev) =>
      prev.includes(method) ? prev.filter((m) => m !== method) : [...prev, method]
    );
    setErrorMsg(null);
  };

  const handleFinish = () => {
    const parsedFixed = Number(fixedAmount);
    const sanitizedMethods = acceptedMethods.filter((m) => language === 'pt-BR' || m !== 'pix');
    const digitalMethods = sanitizedMethods.filter((m) => m !== 'cash');

    if (paymentPolicy === 'fixed_deposit' && (!Number.isFinite(parsedFixed) || parsedFixed <= 0)) {
      setErrorMsg(t.create.errors.paymentAmountInvalid);
      focusFieldById('fixed-deposit');
      return;
    }
    if (paymentPolicy === 'percent_deposit' && (percentAmount <= 0 || percentAmount > 100)) {
      setErrorMsg(t.create.errors.paymentAmountInvalid);
      return;
    }
    if (paymentPolicy !== 'none' && digitalMethods.length === 0) {
      setErrorMsg(t.create.errors.paymentMethodRequired);
      return;
    }
    if (
      paymentPolicy !== 'none' &&
      (digitalMethods.includes('pix') || digitalMethods.includes('transfer')) &&
      verificationMode !== 'gateway_auto' &&
      !bankDetails.accountIdentifier.trim()
    ) {
      setErrorMsg(
        language === 'pt-BR'
          ? 'Informe sua Chave Pix ou conta bancária para receber os sinais.'
          : 'Ingresa tu cuenta bancaria o identificador para recibir los anticipos.'
      );
      return;
    }

    const sanitizedBreaks = hasBreak
      ? breaks.map((b) => ({
          ...b,
          label: b.label.trim() || t.create.breakDefaultLabel,
        }))
      : [];

    const slug = slugifyBusinessName(name);
    const cleanNumber = whatsappNumber.trim();
    const fullWhatsapp = `${countryCode} ${cleanNumber}`.trim();
    const activePros = hasProfessionals ? professionals : [];

    const config: BusinessConfig = {
      id: `biz-${Date.now()}`,
      slug,
      niche: selectedNiche,
      name: name.trim(),
      category: category.trim() || activeNiche.category[language],
      address:
        address.trim() ||
        (language === 'pt-BR'
          ? 'Centro · Atendimento com hora marcada'
          : 'Centro · Atención con cita previa'),
      whatsappCountryCode: countryCode,
      whatsappNumber: cleanNumber,
      whatsapp: fullWhatsapp,
      timezone,
      pin,
      cancelLimitHours,
      hasProfessionals: activePros.length > 0,
      professionals: activePros,
      hasBreak: hasBreak && sanitizedBreaks.length > 0,
      breaks: sanitizedBreaks,
      blockedSlots: [],
      payment: {
        policy: paymentPolicy,
        fixedAmount: Math.max(0, Math.round(parsedFixed || 0)),
        percentAmount,
        verificationMode,
        aiAutoApprove,
        bankDetails: {
          bankName: bankDetails.bankName.trim(),
          accountHolder: bankDetails.accountHolder.trim() || name.trim(),
          accountIdentifier: bankDetails.accountIdentifier.trim(),
          instructions: bankDetails.instructions?.trim() || undefined,
        },
        acceptedMethods:
          sanitizedMethods.length > 0
            ? sanitizedMethods
            : language === 'pt-BR'
              ? ['pix', 'card', 'cash']
              : ['card', 'transfer', 'cash'],
      },
      coverImage: activeNiche.coverImage,
      detailImage: activeNiche.detailImage,
      hours,
      services,
    };
    const saved = saveBusinessConfig(config, inviteToken, selectedBillingCycle);
    setCreatedBusiness(saved);
    setErrorMsg(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCopy = async (kind: 'admin' | 'client', url: string) => {
    await copyToClipboard(url);
    setCopiedKey(kind);
    window.setTimeout(() => setCopiedKey(null), 2200);
  };

  const fillDemoQuickly = () => {
    const cfg = getNicheConfig(selectedNiche);
    setName(cfg.sampleName[language]);
    setCategory(cfg.category[language]);
    setAddress(cfg.sampleAddress[language]);
    setCountryCode(getDefaultCountryCodeForLanguage(language));
    setTimezone(getDefaultTimezoneForLanguage(language));
    setTimezoneManuallySet(false);
    setWhatsappNumber(language === 'pt-BR' ? '11 98420-3319' : '(305) 555-0192');
    setPin('2468');
    setCancelLimitHours(4);
    setHasProfessionals(true);
    const demoPros: ProfessionalItem[] = [];
    cfg.sampleProfessionals[language].forEach((proName, idx) => {
      demoPros.push({
        id: `pro-demo-${idx + 1}`,
        name: proName,
        pin: generateUniqueProfessionalPin('2468', demoPros),
        commissionPercent: 40,
        addedAt: getLocalDateISO(0, getDefaultTimezoneForLanguage(language)),
      });
    });
    setProfessionals(demoPros);
    setHasBreak(true);
    setBreaks([
      {
        id: 'brk-demo-1',
        label: language === 'pt-BR' ? 'Almoço' : 'Almuerzo',
        start: '13:00',
        end: '14:00',
      },
    ]);
    if (language === 'pt-BR') {
      setPaymentPolicy('percent_deposit');
      setPercentAmount(30);
      setAcceptedMethods(['pix', 'card', 'transfer']);
      setVerificationMode('hybrid');
      setAiAutoApprove(true);
      setBankDetails({
        bankName: 'Pix',
        accountHolder: '',
        accountIdentifier: '',
        instructions: '',
      });
    } else {
      setPaymentPolicy('fixed_deposit');
      setFixedAmount('20');
      setAcceptedMethods(['card', 'transfer']);
      setVerificationMode('hybrid');
      setAiAutoApprove(true);
      setBankDetails({
        bankName: 'Transferencia bancaria',
        accountHolder: '',
        accountIdentifier: '',
        instructions: '',
      });
    }
    setServices(getPresetServicesForNiche(selectedNiche, language));
    setServicesCustomized(false);
    setErrorMsg(null);
  };

  // Show the commercial landing showcase before the wizard unless the user clicked straight in or self-service is active with skipIntro
  const canOpenWizard =
    inviteCheckStatus === 'valid' ||
    inviteCheckStatus === 'admin_bypass' ||
    selfServiceSignup;
  if (!createdBusiness && (!canOpenWizard || !enteredWizard)) {
    return (
      <LandingShowcaseScreen
        inviteToken={inviteToken}
        inviteStatus={inviteCheckStatus}
        inviteRecord={inviteRecord}
        onProceedToWizard={(chosenPlan) => {
          setSelectedBillingCycle(chosenPlan);
          setEnteredWizard(true);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    );
  }

  if (createdBusiness) {
    const adminUrl = buildPublicUrl(`/admin/${createdBusiness.slug}`);
    const clientUrl = buildPublicUrl(`/b/${createdBusiness.slug}`);

    return (
      <main className="min-h-dvh px-4 pt-6 pb-28 sm:px-6 lg:pt-12">
        <div className="mx-auto max-w-2xl">
          <div className="glass-surface rounded-3xl p-6 sm:p-8">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E5B96F]/15 text-[#E5B96F] border border-[#E5B96F]/25">
                <Check className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#E5B96F]">{t.create.success.kicker}</p>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                  {t.create.success.title(createdBusiness.name)}
                </h1>
              </div>
            </div>

            <p className="mt-4 text-sm text-zinc-300 leading-relaxed">
              {t.create.success.summary(createdBusiness.pin, createdBusiness.cancelLimitHours)}
            </p>

            {/* Active 7-day trial & chosen post-trial plan confirmation */}
            {(() => {
              const savedPricing = calculatePlanPricing(
                createdBusiness.billingCycle ?? selectedBillingCycle,
                language,
                customMonthlyBase
              );
              const isPt = language === 'pt-BR';
              return (
                <div className="mt-5 rounded-2xl bg-emerald-500/[0.08] border border-emerald-500/25 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <p className="text-emerald-300 font-semibold">
                      {isPt
                        ? `Prova grátis de ${TRIAL_DAYS} dias iniciada hoje (R$ 0)`
                        : `Prueba gratis de ${TRIAL_DAYS} días iniciada hoy ($0)`}
                    </p>
                    <p className="text-zinc-300">
                      {isPt
                        ? `Plano escolhido após a prova: ${savedPricing.plan.label[language]}`
                        : `Plan elegido al terminar la prueba: ${savedPricing.plan.label[language]}`}
                    </p>
                  </div>
                  <div className="font-mono text-left sm:text-right tabular-nums shrink-0">
                    <p className="text-sm font-semibold text-white">
                      {formatPlanMoney(savedPricing.effectiveMonthly, language)}/{isPt ? 'mês' : 'mes'}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {savedPricing.plan.discountPercent > 0
                        ? isPt
                          ? `Total ${formatPlanMoney(savedPricing.periodTotal, language)} (-${savedPricing.plan.discountPercent}%)`
                          : `Total ${formatPlanMoney(savedPricing.periodTotal, language)} (-${savedPricing.plan.discountPercent}%)`
                        : isPt
                          ? 'Cobrança mensal sem fidelidade'
                          : 'Cobro mensual sin permanencia'}
                    </p>
                  </div>
                </div>
              );
            })()}

            <div className="mt-7 space-y-4">
              <div className="rounded-2xl bg-white/[0.04] border border-white/[0.09] p-4 sm:p-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <KeyRound className="h-4 w-4 text-[#E5B96F] shrink-0" aria-hidden="true" />
                    <span className="text-sm font-semibold text-white">
                      {t.create.success.adminTitle}
                    </span>
                  </div>
                  <span className="text-xs text-zinc-400 whitespace-nowrap">
                    {t.create.success.adminHint}
                  </span>
                </div>
                <p className="mt-2 font-mono text-xs text-zinc-300 break-all bg-black/30 rounded-xl px-3 py-2.5 border border-white/[0.06]">
                  {adminUrl}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleCopy('admin', adminUrl)}
                    className="min-h-[46px] rounded-xl bg-white/[0.08] hover:bg-white/[0.12] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                  >
                    {copiedKey === 'admin' ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-300" />
                        <span>{t.common.copied}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>{t.common.copyLink}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ screen: 'admin', slug: createdBusiness.slug })}
                    className="min-h-[46px] rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-zinc-100 text-sm font-medium flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                  >
                    <span>{t.create.success.openAdmin}</span>
                    <ExternalLink className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-[#E5B96F]/[0.07] border border-[#E5B96F]/25 p-4 sm:p-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Store className="h-4 w-4 text-[#E5B96F] shrink-0" aria-hidden="true" />
                    <span className="text-sm font-semibold text-white">
                      {t.create.success.clientTitle}
                    </span>
                  </div>
                  <span className="text-xs text-[#E5B96F] whitespace-nowrap">
                    {t.create.success.clientHint}
                  </span>
                </div>
                <p className="mt-2 font-mono text-xs text-zinc-200 break-all bg-black/30 rounded-xl px-3 py-2.5 border border-white/[0.08]">
                  {clientUrl}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleCopy('client', clientUrl)}
                    className="min-h-[46px] rounded-xl bg-[#E5B96F] hover:bg-[#efc67f] text-[#090A0F] text-sm font-semibold flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                  >
                    {copiedKey === 'client' ? (
                      <>
                        <Check className="h-4 w-4" />
                        <span>{t.create.success.copiedBang}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>{t.common.copyLink}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ screen: 'booking', slug: createdBusiness.slug })}
                    className="min-h-[46px] rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                  >
                    <span>{t.create.success.openBooking}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
              <span>
                {t.create.success.footerMeta(
                  createdBusiness.services.length,
                  createdBusiness.hours.filter((h) => h.enabled).length,
                  createdBusiness.professionals.length
                )}{' '}
                · {PAYMENT_POLICY_META[language][createdBusiness.payment.policy].short}
              </span>
              <button
                type="button"
                onClick={() => {
                  setCreatedBusiness(null);
                  setStep(1);
                }}
                className="text-zinc-200 hover:text-white underline underline-offset-4 py-1"
              >
                {t.create.success.createAnother}
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-dvh px-4 pt-5 pb-28 sm:px-6 lg:py-10">
      <div className="mx-auto max-w-5xl">
        <div className="mb-4 rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-300">
          <span>
            {inviteProspectName ? (
              <>
                Invitación verificada para <strong className="text-white">{inviteProspectName}</strong> · Enlace de 1 solo uso
              </>
            ) : inviteCheckStatus === 'admin_bypass' ? (
              <>
                Alta directa desde <strong className="text-[#E5B96F]">/sistema</strong> (modo administrador)
              </>
            ) : language === 'pt-BR' ? (
              <>
                Prova grátis de <strong className="text-[#E5B96F]">14 dias</strong> ativa · Configure seu negócio em 4 passos
              </>
            ) : (
              <>
                Prueba gratis de <strong className="text-[#E5B96F]">14 días</strong> activa · Configura tu negocio en 4 pasos
              </>
            )}
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate({ screen: 'landing' })}
              className="text-zinc-400 hover:text-white underline underline-offset-2 cursor-pointer"
            >
              {language === 'pt-BR' ? 'Voltar ao início' : 'Volver a portada'}
            </button>
            {systemToken && (
              <button
                type="button"
                onClick={() => navigate({ screen: 'sistema' })}
                className="text-[#E5B96F] hover:text-white font-medium cursor-pointer"
              >
                Volver a /sistema
              </button>
            )}
          </div>
        </div>

        {/* Top bar with bilingual switcher */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-6">
          <span className="font-display text-lg font-bold tracking-tight text-white">
            {t.common.brand}
          </span>

          <div className="flex items-center gap-2 sm:gap-3">
            <div
              role="group"
              aria-label={t.create.languageLabel}
              className="glass-surface rounded-xl p-1 flex items-center gap-1"
            >
              <Globe
                className="h-3.5 w-3.5 text-zinc-400 ml-2 mr-0.5 shrink-0 hidden sm:block"
                aria-hidden="true"
              />
              <button
                type="button"
                onClick={() => handleLanguageSwitch('es')}
                className={`min-h-[36px] px-2.5 sm:px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  language === 'es'
                    ? 'bg-[#E5B96F] text-[#090A0F] font-semibold'
                    : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                Español
              </button>
              <button
                type="button"
                onClick={() => handleLanguageSwitch('pt-BR')}
                className={`min-h-[36px] px-2.5 sm:px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  language === 'pt-BR'
                    ? 'bg-[#E5B96F] text-[#090A0F] font-semibold'
                    : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                Português (BR)
              </button>
            </div>

            <button
              type="button"
              onClick={fillDemoQuickly}
              className="min-h-[44px] px-3 rounded-xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] text-xs text-zinc-200 font-medium transition-colors whitespace-nowrap shrink-0"
            >
              {t.create.fillExample}
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left column: Context & live summary */}
          <section className="lg:col-span-5 lg:sticky lg:top-8 space-y-5">
            <div>
              <p className="text-xs font-medium text-[#E5B96F]">{t.create.stepOf(step)}</p>
              <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                {t.create.stepTitles[step]}
              </h1>
              <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                {t.create.stepDescriptions[step]}
              </p>
            </div>

            {/* 4-Step progress bar: 1 Negocio -> 2 Servicios -> 3 Horarios -> 4 Pagos */}
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
              {([1, 2, 3, 4] as const).map((num) => {
                const isCurrent = step === num;
                const isDone = step > num;
                return (
                  <button
                    key={num}
                    type="button"
                    aria-current={isCurrent ? 'step' : undefined}
                    onClick={() => {
                      if (num < step) {
                        setErrorMsg(null);
                        setStep(num);
                      }
                    }}
                    disabled={num > step}
                    className={`min-h-[46px] rounded-xl px-2.5 text-left transition-colors border ${
                      isCurrent
                        ? 'bg-[#E5B96F]/15 border-[#E5B96F] text-white ring-1 ring-[#E5B96F]/40'
                        : isDone
                          ? 'bg-emerald-500/[0.08] border-emerald-400/25 text-zinc-200 hover:bg-emerald-500/[0.14]'
                          : 'bg-white/[0.02] border-white/[0.06] text-zinc-500 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`font-mono text-[10px] ${
                          isCurrent ? 'text-[#E5B96F] font-semibold' : 'opacity-80'
                        }`}
                      >
                        0{num}
                      </span>
                      {isDone && <Check className="h-3 w-3 text-emerald-400" />}
                    </div>
                    <div className="text-[11px] font-medium mt-0.5 truncate">
                      {t.create.stepLabels[num]}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Live preview card (desktop) authentically showing Light/Dark niche theme, typography, corners & copy */}
            <div
              ref={previewCardRef}
              data-niche={selectedNiche}
              className="wow-media-frame hidden lg:block niche-canvas niche-card-radius border border-[var(--niche-border)] overflow-hidden shadow-[0_22px_54px_-26px_rgba(0,0,0,0.75)]"
            >
              <div className="relative h-32 w-full overflow-hidden bg-[var(--niche-surface)]">
                {!previewImgFailed ? (
                  <img
                    src={activeNiche.coverImage}
                    alt={activeNiche.label[language]}
                    referrerPolicy="no-referrer"
                    onError={() => setPreviewImgFailed(true)}
                    className={`h-full w-full object-cover object-center ${
                      activeNiche.themeMode === 'light' ? 'opacity-95' : 'opacity-80'
                    }`}
                  />
                ) : (
                  <div className="h-full w-full bg-[var(--niche-accent-soft)]" />
                )}
                {activeNiche.themeMode === 'dark' ? (
                  <>
                    <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/35 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 px-4 pb-3">
                      <div className="text-[11px] font-medium text-[var(--niche-accent)] truncate">
                        {category.trim() || activeNiche.category[language]}
                      </div>
                      <div className="niche-display text-lg font-semibold text-white truncate">
                        {name.trim() || activeNiche.sampleName[language]}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[var(--niche-bg)] to-transparent" />
                )}
              </div>

              <div className="p-4 space-y-3">
                {activeNiche.themeMode === 'light' && (
                  <div className="space-y-0.5">
                    <div className="text-[11px] font-semibold text-[var(--niche-accent)] truncate">
                      {category.trim() || activeNiche.category[language]}
                    </div>
                    <div className="niche-display text-xl font-semibold text-[var(--niche-text)] truncate leading-tight">
                      {name.trim() || activeNiche.sampleName[language]}
                    </div>
                  </div>
                )}

                <p className="text-xs text-[var(--niche-text-muted)] leading-relaxed line-clamp-2">
                  {activeNiche.copy[language].heroTagline}
                </p>

                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-[var(--niche-accent)] font-medium truncate">
                    /b/{previewSlug}
                  </span>
                  <span className="text-[var(--niche-text-muted)] whitespace-nowrap">
                    {activeNiche.styleSummary[language]}
                  </span>
                </div>

                {/* Mini preview action bar demonstrating button radius & accent */}
                <div className="pt-2.5 border-t border-[var(--niche-border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--niche-text-muted)] tabular-nums">
                  <span>
                    {t.create.previewServicesCount(services.length)}
                    {hasProfessionals && professionals.length > 0
                      ? ` · ${t.create.previewTeamCount(professionals.length)}`
                      : ''}
                  </span>
                  <span className="font-medium text-[var(--niche-text)]">
                    {PAYMENT_POLICY_META[language][paymentPolicy].short}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--niche-text-muted)]">
                  <span className="truncate">{timezoneMeta.shortLabel}</span>
                  <span className="font-mono text-[var(--niche-text)] tabular-nums shrink-0">
                    {timezoneLiveClock}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Right column: Interactive Wizard Card */}
          <section
            ref={wizardStepRef}
            className="lg:col-span-7 glass-surface rounded-2xl p-5 sm:p-7"
          >
            {errorMsg && (
              <div
                ref={errorBannerRef}
                role="alert"
                className="mb-5 rounded-xl bg-rose-500/10 border border-rose-400/25 px-4 py-3 text-sm text-rose-200"
              >
                {errorMsg}
              </div>
            )}

            {/* STEP 1: NICHE + BUSINESS INFO */}
            {step === 1 && (
              <div className="space-y-5">
                {/* Business Niche Selector (BEFORE Business Name) */}
                <div className="space-y-2.5">
                  <span className="block text-sm font-medium text-zinc-200">
                    {t.create.nicheLabel}
                  </span>

                  <div className="grid grid-cols-2 gap-2.5">
                    {NICHE_LIST.map((nicheId) => {
                      const cfg = getNicheConfig(nicheId);
                      const isActive = selectedNiche === nicheId;
                      return (
                        <button
                          key={nicheId}
                          type="button"
                          data-niche={nicheId}
                          aria-pressed={isActive}
                          onClick={() => handleSelectNiche(nicheId)}
                          className={`niche-canvas niche-admin-dark min-h-[60px] rounded-2xl px-3 py-2.5 text-left transition-all duration-150 active:scale-[0.98] border flex items-center gap-2.5 ${
                            isActive
                              ? 'border-[var(--niche-accent-border)] bg-[var(--niche-accent-soft)] text-white shadow-[0_6px_18px_var(--niche-accent-shadow)]'
                              : 'border-white/[0.09] bg-black/30 text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                          }`}
                        >
                          <span
                            className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
                              isActive
                                ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] border-[var(--niche-accent)]'
                                : 'bg-white/[0.05] text-[var(--niche-accent)] border-white/10'
                            }`}
                          >
                            <NicheGlyphIcon niche={nicheId} className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="niche-display text-xs sm:text-sm font-semibold leading-tight truncate">
                              {cfg.label[language]}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-zinc-400 truncate">
                              <span
                                aria-hidden="true"
                                className="inline-block w-2 h-2 rounded-full border border-white/30 shrink-0"
                                style={{ backgroundColor: cfg.bgHex }}
                              />
                              <span className="truncate">{cfg.styleSummary[language]}</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor="biz-name" className="block text-sm font-medium text-zinc-200 mb-2">
                    {t.create.businessNameLabel}
                  </label>
                  <input
                    id="biz-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={activeNiche.sampleName[language]}
                    className="w-full min-h-[52px] rounded-2xl bg-black/35 border border-white/12 px-4 text-base text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#E5B96F] focus:ring-1 focus:ring-[#E5B96F]"
                  />
                  <p className="mt-1.5 text-xs text-zinc-400 font-mono truncate">
                    {t.create.slugPreview(previewSlug)}
                  </p>
                </div>

                <div>
                  <label htmlFor="biz-wa" className="block text-sm font-medium text-zinc-200 mb-2">
                    {t.create.whatsappLabel}
                  </label>
                  <div className="flex items-stretch gap-2">
                    <select
                      aria-label={t.create.whatsappCountryAria}
                      value={countryCode}
                      onChange={(e) => handleCountryCodeChange(e.target.value)}
                      className="h-[52px] py-0 w-[118px] sm:w-[136px] shrink-0 rounded-2xl bg-black/40 border border-white/12 px-3 font-mono text-sm text-white focus:outline-none focus:border-[#E5B96F] focus:ring-1 focus:ring-[#E5B96F]"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={`${c.iso}-${c.code}`} value={c.code} className="bg-[#11131B]">
                          {c.iso} {c.code}
                        </option>
                      ))}
                    </select>
                    <input
                      id="biz-wa"
                      type="tel"
                      inputMode="tel"
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder={t.create.whatsappNumberPlaceholder}
                      className="flex-1 min-w-0 min-h-[52px] rounded-2xl bg-black/35 border border-white/12 px-4 text-base text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#E5B96F] focus:ring-1 focus:ring-[#E5B96F]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label
                      htmlFor="biz-tz"
                      className="text-sm font-medium text-zinc-200 flex items-center gap-1.5"
                    >
                      <Globe className="h-3.5 w-3.5 text-[#E5B96F] shrink-0" aria-hidden="true" />
                      <span>{t.create.timezoneLabel}</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleDetectTimezone}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#E5B96F] hover:text-[#f3ce8e] py-1 px-1.5 rounded-lg transition-colors active:scale-[0.97]"
                    >
                      <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.create.timezoneDetectBtn}</span>
                    </button>
                  </div>
                  <select
                    id="biz-tz"
                    value={timezone}
                    onChange={(e) => {
                      setTimezone(e.target.value);
                      setTimezoneManuallySet(true);
                    }}
                    className="w-full h-[52px] py-0 rounded-2xl bg-black/40 border border-white/12 px-4 text-sm text-white focus:outline-none focus:border-[#E5B96F] focus:ring-1 focus:ring-[#E5B96F]"
                  >
                    {isCustomDetectedTimezone && (
                      <option value={timezone} className="bg-[#11131B]">
                        {timezoneMeta.region} ({timezoneUtcOffset})
                      </option>
                    )}
                    {TIMEZONE_GROUPS.map((group) => (
                      <optgroup
                        key={group.id}
                        label={language === 'pt-BR' ? group.labelPt : group.labelEs}
                        className="bg-[#11131B] text-zinc-300"
                      >
                        {group.zones.map((z) => (
                          <option key={z.iana} value={z.iana} className="bg-[#11131B] text-white">
                            {language === 'pt-BR' ? z.regionPt : z.regionEs} (
                            {getTimezoneOffsetLabel(z.iana, clockNowMs)})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  {timezoneLiveClock && (
                    <p className="mt-1.5 text-xs text-zinc-400 tabular-nums flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-[#E5B96F] shrink-0" aria-hidden="true" />
                      <span>
                        {t.create.timezoneCurrentTime(timezoneLiveClock, timezoneUtcOffset)}
                      </span>
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="biz-pin" className="block text-sm font-medium text-zinc-200 mb-2">
                      {t.create.pinLabel}
                    </label>
                    <input
                      id="biz-pin"
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="1234"
                      className="w-full min-h-[52px] rounded-2xl bg-black/35 border border-white/12 px-4 font-mono text-lg tracking-[0.4em] text-white placeholder:text-zinc-600 placeholder:tracking-normal focus:outline-none focus:border-[#E5B96F] focus:ring-1 focus:ring-[#E5B96F]"
                    />
                  </div>

                  <div>
                    <label htmlFor="biz-addr" className="block text-sm font-medium text-zinc-200 mb-2">
                      {t.create.addressLabel}
                    </label>
                    <input
                      id="biz-addr"
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder={t.create.addressPlaceholder}
                      className="w-full min-h-[52px] rounded-2xl bg-black/35 border border-white/12 px-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#E5B96F]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-sm font-medium text-zinc-200">
                      {t.create.cancelLimitLabel}
                    </span>
                    <span className="font-mono text-xs text-[#E5B96F] tabular-nums">
                      {t.common.beforeHours(cancelLimitHours)}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {CANCEL_OPTIONS.map((hrs) => {
                      const active = cancelLimitHours === hrs;
                      return (
                        <button
                          key={hrs}
                          type="button"
                          onClick={() => setCancelLimitHours(hrs)}
                          className={`min-h-[46px] rounded-xl font-mono text-sm font-medium transition-all active:scale-[0.97] ${
                            active
                              ? 'bg-[#E5B96F] text-[#090A0F] font-semibold'
                              : 'bg-white/[0.04] border border-white/10 text-zinc-300 hover:bg-white/[0.08]'
                          }`}
                        >
                          {hrs}h
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-4 border-t border-white/[0.08] space-y-4">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hasProfessionals}
                    onClick={() => {
                      setHasProfessionals((prev) => !prev);
                      setErrorMsg(null);
                    }}
                    className="w-full min-h-[52px] flex items-center justify-between gap-4 text-left"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <Users className="h-5 w-5 text-[#E5B96F] shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <div className="text-sm font-medium text-white">
                          {t.create.professionalsToggleTitle}
                        </div>
                        <div className="text-xs text-zinc-400 mt-0.5">
                          {t.create.professionalsToggleHint}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        hasProfessionals ? 'bg-[#E5B96F]' : 'bg-white/15'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                          hasProfessionals
                            ? 'translate-x-6 bg-[#090A0F]'
                            : 'translate-x-1 bg-zinc-300'
                        }`}
                      />
                    </span>
                  </button>

                  {hasProfessionals && (
                    <div className="space-y-3">
                      <div className="flex items-stretch gap-2">
                        <input
                          type="text"
                          value={newProName}
                          onChange={(e) => setNewProName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addProfessional();
                            }
                          }}
                          placeholder={t.create.professionalNamePlaceholder}
                          className="flex-1 min-w-0 min-h-[48px] rounded-xl bg-black/40 border border-white/12 px-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#E5B96F]"
                        />
                        <button
                          type="button"
                          onClick={addProfessional}
                          className="min-h-[48px] px-4 rounded-xl bg-white/[0.09] hover:bg-white/[0.15] border border-white/12 text-sm font-medium text-white flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98]"
                        >
                          <UserPlus className="h-4 w-4 text-[#E5B96F]" />
                          <span>{t.create.addProfessionalBtn}</span>
                        </button>
                      </div>

                      {professionals.length === 0 ? (
                        <p className="text-xs text-zinc-400">{t.create.professionalsEmpty}</p>
                      ) : (
                        <div className="divide-y divide-white/[0.07] rounded-2xl bg-black/25 border border-white/[0.08] px-3.5">
                          {professionals.map((pro, idx) => (
                            <div
                              key={pro.id}
                              className="py-2.5 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="font-mono text-xs text-zinc-500 tabular-nums">
                                  0{idx + 1}
                                </span>
                                <span className="text-sm font-medium text-white truncate">
                                  {pro.name}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeProfessional(pro.id)}
                                aria-label={`${language === 'pt-BR' ? 'Excluir' : 'Eliminar'} ${pro.name}`}
                                className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-rose-300 hover:bg-rose-500/10"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleStep1Next}
                    className="w-full min-h-[54px] rounded-2xl bg-[#E5B96F] hover:bg-[#efc67f] text-[#090A0F] font-semibold text-base flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                  >
                    <span>{t.create.continueToServices}</span>
                    <ArrowRight className="h-5 w-5" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: SERVICES */}
            {step === 2 && (
              <div className="space-y-6">
                {/* Niche preset confirmation strip */}
                <div
                  data-niche={selectedNiche}
                  className="niche-canvas niche-admin-dark rounded-2xl px-4 py-3 border border-[var(--niche-accent-border-subtle)] bg-[var(--niche-accent-soft)] flex items-center gap-3"
                >
                  <span className="h-8 w-8 rounded-xl bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] flex items-center justify-center shrink-0">
                    <NicheGlyphIcon niche={selectedNiche} className="h-4 w-4" />
                  </span>
                  <p className="text-xs text-zinc-200 leading-relaxed">
                    {t.create.nichePresetLoaded(activeNiche.label[language])}
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-zinc-200">
                      {t.create.servicesCountLabel(services.length)}
                    </span>
                    <span className="text-xs text-zinc-400">{t.create.durationPriceLabel}</span>
                  </div>

                  {services.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/15 p-6 text-center text-sm text-zinc-400">
                      {t.create.noServicesYet}
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.08] rounded-2xl bg-black/25 border border-white/[0.08] px-4">
                      {services.map((srv) => {
                        const isEditing = editingServiceId === srv.id;
                        if (isEditing) {
                          return (
                            <div key={srv.id} className="py-3.5 space-y-2.5">
                              <input
                                type="text"
                                value={editSrvName}
                                onChange={(e) => setEditSrvName(e.target.value)}
                                aria-label={t.create.serviceNamePlaceholder}
                                className="w-full h-[44px] rounded-xl bg-black/45 border border-[#E5B96F]/50 px-3.5 text-sm text-white focus:outline-none focus:border-[#E5B96F]"
                              />
                              <div className="grid grid-cols-2 gap-2.5">
                                <select
                                  value={editSrvDuration}
                                  onChange={(e) => setEditSrvDuration(Number(e.target.value))}
                                  aria-label={t.create.durationLabel}
                                  className="w-full h-[44px] py-0 rounded-xl bg-black/45 border border-white/12 px-3 text-sm font-mono text-white focus:outline-none focus:border-[#E5B96F]"
                                >
                                  {DURATION_OPTIONS.map((min) => (
                                    <option key={min} value={min} className="bg-[#11131B]">
                                      {min} {t.common.min}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  min={0}
                                  value={editSrvPrice}
                                  onChange={(e) => setEditSrvPrice(e.target.value)}
                                  aria-label={t.create.priceLabel}
                                  className="w-full h-[44px] rounded-xl bg-black/45 border border-white/12 px-3.5 text-sm font-mono text-white focus:outline-none focus:border-[#E5B96F]"
                                />
                              </div>
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={cancelEditService}
                                  className="h-[36px] px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-zinc-300"
                                >
                                  {language === 'pt-BR' ? 'Cancelar' : 'Cancelar'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => saveEditService(srv.id)}
                                  className="h-[36px] px-3.5 rounded-lg bg-[#E5B96F] hover:bg-[#efc67f] text-xs font-semibold text-[#090A0F] inline-flex items-center gap-1.5"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>{language === 'pt-BR' ? 'Salvar' : 'Guardar'}</span>
                                </button>
                              </div>
                            </div>
                          );
                        }
                        return (
                          <div
                            key={srv.id}
                            className="py-3.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-white truncate">
                                {srv.name}
                              </div>
                              <div className="mt-0.5 flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                                <span>
                                  {srv.durationMin} {t.common.min}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#E5B96F] font-medium">
                                  {formatCurrency(srv.price, language)}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditService(srv)}
                                aria-label={`${language === 'pt-BR' ? 'Editar' : 'Editar'} ${srv.name}`}
                                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-[#E5B96F] hover:bg-[#E5B96F]/10 transition-colors"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeService(srv.id)}
                                aria-label={`${language === 'pt-BR' ? 'Excluir' : 'Eliminar'} ${srv.name}`}
                                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-white/[0.08] space-y-3.5">
                  <div className="flex items-center gap-2 text-sm font-medium text-white">
                    <NicheGlyphIcon niche={selectedNiche} className="h-4 w-4 text-[#E5B96F]" />
                    <span>{t.create.addServiceTitle}</span>
                  </div>

                  <input
                    type="text"
                    value={newSrvName}
                    onChange={(e) => setNewSrvName(e.target.value)}
                    placeholder={t.create.serviceNamePlaceholder}
                    className="w-full min-h-[48px] rounded-xl bg-black/35 border border-white/12 px-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#E5B96F]"
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1.5">
                        {t.create.durationLabel}
                      </label>
                      <div className="relative">
                        <Clock className="h-4 w-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                          value={newSrvDuration}
                          onChange={(e) => setNewSrvDuration(Number(e.target.value))}
                          className="w-full h-[48px] py-0 rounded-xl bg-black/35 border border-white/12 pl-10 pr-3 text-sm text-white font-mono focus:outline-none focus:border-[#E5B96F]"
                        >
                          {DURATION_OPTIONS.map((min) => (
                            <option key={min} value={min} className="bg-[#11131B]">
                              {min} {t.common.min}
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
                        min={0}
                        value={newSrvPrice}
                        onChange={(e) => setNewSrvPrice(e.target.value)}
                        placeholder={language === 'pt-BR' ? '90' : '45'}
                        className="w-full min-h-[48px] rounded-xl bg-black/35 border border-white/12 px-4 text-sm font-mono text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#E5B96F]"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={addService}
                    className="w-full min-h-[46px] rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-sm font-medium text-white flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{t.create.addToListBtn}</span>
                  </button>
                </div>

                <div className="pt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setStep(1);
                    }}
                    className="min-h-[54px] px-5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-zinc-200 font-medium flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>{t.common.back}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStep2Next}
                    className="flex-1 min-h-[54px] rounded-2xl bg-[#E5B96F] hover:bg-[#efc67f] text-[#090A0F] font-semibold text-base flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                  >
                    <span>{t.create.continueToHours}</span>
                    <ArrowRight className="h-5 w-5" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: BUSINESS HOURS & BREAKS */}
            {step === 3 && (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                  <span className="flex items-center gap-1.5 min-w-0 truncate">
                    <Globe className="h-3.5 w-3.5 text-[#E5B96F] shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {t.create.timezoneStep3Note(timezoneMeta.shortLabel)}
                    </span>
                  </span>
                  {timezoneLiveClock && (
                    <span className="font-mono text-zinc-300 tabular-nums shrink-0">
                      {timezoneLiveClock}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                  <span className="text-xs text-zinc-400">{t.create.quickTemplates}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => applySchedulePreset('mon-sat')}
                      className={`min-h-[40px] px-3.5 rounded-xl border text-xs inline-flex items-center gap-1.5 whitespace-nowrap transition-all active:scale-[0.97] ${
                        activeSchedulePreset === 'mon-sat'
                          ? 'bg-[#E5B96F] border-[#E5B96F] text-[#090A0F] font-semibold'
                          : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-zinc-200'
                      }`}
                    >
                      {activeSchedulePreset === 'mon-sat' && (
                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{t.create.presetMonSat}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applySchedulePreset('mon-fri')}
                      className={`min-h-[40px] px-3.5 rounded-xl border text-xs inline-flex items-center gap-1.5 whitespace-nowrap transition-all active:scale-[0.97] ${
                        activeSchedulePreset === 'mon-fri'
                          ? 'bg-[#E5B96F] border-[#E5B96F] text-[#090A0F] font-semibold'
                          : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-zinc-200'
                      }`}
                    >
                      {activeSchedulePreset === 'mon-fri' && (
                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{t.create.presetMonFri}</span>
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-white/[0.07]">
                  {hours.map((day) => {
                    const dayLabel = DAY_LABELS[language][day.key].full;
                    return (
                      <div
                        key={day.key}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => toggleDay(day.key)}
                          className="min-h-[44px] flex items-center gap-3 text-left"
                        >
                          <span
                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                              day.enabled ? 'bg-[#E5B96F]' : 'bg-white/15'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                                day.enabled
                                  ? 'translate-x-6 bg-[#090A0F]'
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
                          <div className="flex flex-col items-start sm:items-end gap-1 pl-14 sm:pl-0">
                            <div className="flex items-center gap-2">
                              <select
                                aria-label={`${dayLabel} open`}
                                value={day.open}
                                onChange={(e) => updateDayTime(day.key, 'open', e.target.value)}
                                className={`h-[42px] py-0 rounded-xl bg-black/40 border px-3 font-mono text-sm text-white focus:outline-none focus:border-[#E5B96F] ${
                                  timeToMinutes(day.close) <= timeToMinutes(day.open)
                                    ? 'border-rose-400/60'
                                    : 'border-white/12'
                                }`}
                              >
                                {TIME_OPTIONS.map((opt) => (
                                  <option key={opt} value={opt} className="bg-[#11131B]">
                                    {opt}
                                  </option>
                                ))}
                              </select>
                              <span className="text-zinc-500 text-xs">{t.common.to}</span>
                              <select
                                aria-label={`${dayLabel} close`}
                                value={day.close}
                                onChange={(e) => updateDayTime(day.key, 'close', e.target.value)}
                                className={`h-[42px] py-0 rounded-xl bg-black/40 border px-3 font-mono text-sm text-white focus:outline-none focus:border-[#E5B96F] ${
                                  timeToMinutes(day.close) <= timeToMinutes(day.open)
                                    ? 'border-rose-400/60'
                                    : 'border-white/12'
                                }`}
                              >
                                {TIME_OPTIONS.map((opt) => (
                                  <option key={opt} value={opt} className="bg-[#11131B]">
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            </div>
                            {timeToMinutes(day.close) <= timeToMinutes(day.open) && (
                              <span className="text-[11px] text-rose-300">
                                {language === 'pt-BR'
                                  ? 'Fechamento deve ser após a abertura'
                                  : 'El cierre debe ser posterior a la apertura'}
                              </span>
                            )}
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

                {/* Lunch / custom breaks blocker */}
                <div className="pt-5 border-t border-white/[0.08] space-y-4">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hasBreak}
                    onClick={toggleHasBreak}
                    className="w-full min-h-[52px] flex items-center justify-between gap-4 text-left"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <Coffee className="h-5 w-5 text-[#E5B96F] shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <div className="text-sm font-medium text-white">
                          {t.create.breakToggleTitle}
                        </div>
                        <div className="text-xs text-zinc-400 mt-0.5">
                          {t.create.breakToggleHint}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        hasBreak ? 'bg-[#E5B96F]' : 'bg-white/15'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                          hasBreak ? 'translate-x-6 bg-[#090A0F]' : 'translate-x-1 bg-zinc-300'
                        }`}
                      />
                    </span>
                  </button>

                  {hasBreak && (
                    <div className="space-y-3">
                      {breaks.map((brk) => (
                        <div
                          key={brk.id}
                          className="rounded-2xl bg-black/30 border border-white/[0.08] p-4 space-y-3"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={brk.label}
                              onChange={(e) => updateBreakField(brk.id, 'label', e.target.value)}
                              placeholder={t.create.breakLabelPlaceholder}
                              className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-black/45 border border-white/12 px-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#E5B96F]"
                            />
                            <button
                              type="button"
                              onClick={() => removeBreak(brk.id)}
                              aria-label={`${language === 'pt-BR' ? 'Excluir' : 'Eliminar'} ${brk.label}`}
                              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-rose-300 hover:bg-rose-500/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {t.create.breakPresetLabels.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => updateBreakField(brk.id, 'label', preset)}
                                className={`min-h-[32px] px-2.5 rounded-lg text-xs transition-colors border ${
                                  brk.label === preset
                                    ? 'bg-[#E5B96F]/15 border-[#E5B96F]/45 text-[#E5B96F] font-medium'
                                    : 'bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                                }`}
                              >
                                {preset}
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center gap-2">
                            <select
                              aria-label={`${brk.label} start`}
                              value={brk.start}
                              onChange={(e) => updateBreakField(brk.id, 'start', e.target.value)}
                              className="flex-1 h-[44px] py-0 rounded-xl bg-black/45 border border-white/12 px-3 font-mono text-sm text-white focus:outline-none focus:border-[#E5B96F]"
                            >
                              {TIME_OPTIONS.map((opt) => (
                                <option key={opt} value={opt} className="bg-[#11131B]">
                                  {opt}
                                </option>
                              ))}
                            </select>
                            <span className="text-xs text-zinc-500">{t.common.to}</span>
                            <select
                              aria-label={`${brk.label} end`}
                              value={brk.end}
                              onChange={(e) => updateBreakField(brk.id, 'end', e.target.value)}
                              className="flex-1 h-[44px] py-0 rounded-xl bg-black/45 border border-white/12 px-3 font-mono text-sm text-white focus:outline-none focus:border-[#E5B96F]"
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
                        onClick={addAnotherBreak}
                        className="w-full min-h-[44px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs sm:text-sm font-medium text-zinc-200 flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                      >
                        <Plus className="h-4 w-4 text-[#E5B96F]" />
                        <span>{t.create.addAnotherBreak}</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="pt-3 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setStep(2);
                    }}
                    className="min-h-[54px] px-5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-zinc-200 font-medium flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>{t.common.back}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStep3Next}
                    className="flex-1 min-h-[54px] rounded-2xl bg-[#E5B96F] hover:bg-[#efc67f] text-[#090A0F] font-semibold text-base flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                  >
                    <span>{t.create.continueToPayments}</span>
                    <ArrowRight className="h-5 w-5" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4: PAYMENTS & PROTECTION */}
            {step === 4 && (
              <div className="space-y-6">
                <div className="space-y-3">
                  <span className="block text-sm font-medium text-zinc-200">
                    {t.create.paymentPolicyHeading}
                  </span>

                  <div className="space-y-2.5">
                    {PAYMENT_POLICIES.map((pol) => {
                      const active = paymentPolicy === pol;
                      const meta = PAYMENT_POLICY_META[language][pol];
                      return (
                        <button
                          key={pol}
                          type="button"
                          onClick={() => {
                            setPaymentPolicy(pol);
                            setErrorMsg(null);
                          }}
                          className={`w-full text-left rounded-2xl p-4 transition-all border ${
                            active
                              ? 'bg-[#E5B96F]/[0.10] border-[#E5B96F]/55'
                              : 'bg-black/25 border-white/[0.08] hover:bg-white/[0.05]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-sm sm:text-base font-semibold text-white">
                                {meta.title}
                              </div>
                              <p className="mt-1 text-xs text-zinc-400 leading-relaxed">
                                {meta.desc}
                              </p>
                            </div>
                            <span
                              className={`mt-0.5 h-5 w-5 rounded-full border flex items-center justify-center shrink-0 ${
                                active
                                  ? 'border-[#E5B96F] bg-[#E5B96F] text-[#090A0F]'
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
                </div>

                {/* Policy-specific amount input */}
                {paymentPolicy === 'fixed_deposit' && (
                  <div className="rounded-2xl bg-black/30 border border-white/[0.08] p-4 space-y-2.5">
                    <label
                      htmlFor="fixed-deposit"
                      className="block text-xs font-medium text-zinc-300"
                    >
                      {t.create.fixedDepositLabel} ({language === 'pt-BR' ? 'R$' : '$'})
                    </label>
                    <input
                      id="fixed-deposit"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      value={fixedAmount}
                      onChange={(e) => setFixedAmount(e.target.value)}
                      className="w-full min-h-[50px] rounded-xl bg-black/45 border border-white/12 px-4 font-mono text-base text-white focus:outline-none focus:border-[#E5B96F]"
                    />
                  </div>
                )}

                {paymentPolicy === 'percent_deposit' && (
                  <div className="rounded-2xl bg-black/30 border border-white/[0.08] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-zinc-300">
                        {t.create.percentDepositLabel}
                      </span>
                      <span className="font-mono text-sm font-semibold text-[#E5B96F] tabular-nums">
                        {percentAmount}%
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {PERCENT_PRESETS.map((pct) => {
                        const active = percentAmount === pct;
                        return (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setPercentAmount(pct)}
                            className={`min-h-[46px] rounded-xl font-mono text-sm font-medium transition-colors ${
                              active
                                ? 'bg-[#E5B96F] text-[#090A0F] font-semibold'
                                : 'bg-white/[0.05] border border-white/10 text-zinc-300 hover:bg-white/[0.1]'
                            }`}
                          >
                            {pct}%
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {paymentPolicy !== 'none' && (
                  <div className="pt-4 border-t border-white/[0.08]">
                    <HybridPaymentConfigCard
                      accentVariant="gold"
                      verificationMode={verificationMode}
                      aiAutoApprove={aiAutoApprove}
                      bankDetails={bankDetails}
                      onModeChange={(mode) => {
                        setVerificationMode(mode);
                        if (mode === 'gateway_auto' && !acceptedMethods.includes('card')) {
                          setAcceptedMethods((prev) => ['card', ...prev]);
                        }
                        if (
                          mode === 'ai_receipt' &&
                          !acceptedMethods.includes('transfer') &&
                          !acceptedMethods.includes('pix')
                        ) {
                          setAcceptedMethods((prev) =>
                            language === 'pt-BR' ? ['pix', 'transfer', ...prev] : ['transfer', ...prev]
                          );
                        }
                      }}
                      onAiAutoApproveChange={setAiAutoApprove}
                      onBankDetailsChange={setBankDetails}
                    />
                  </div>
                )}

                {/* Accepted Payment Methods */}
                <div className="pt-4 border-t border-white/[0.08] space-y-3">
                  <div>
                    <div className="text-sm font-medium text-zinc-200">
                      {t.create.paymentMethodsHeading}
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">{t.create.paymentMethodsHint}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {ALL_PAYMENT_METHODS.filter(
                      (method) => language === 'pt-BR' || method !== 'pix'
                    ).map((method) => {
                      const active = acceptedMethods.includes(method);
                      const disabledForPrepay = paymentPolicy !== 'none' && method === 'cash';
                      return (
                        <button
                          key={method}
                          type="button"
                          disabled={disabledForPrepay}
                          onClick={() => togglePaymentMethod(method)}
                          className={`min-h-[48px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-xs sm:text-sm font-medium transition-all border ${
                            disabledForPrepay
                              ? 'bg-white/[0.015] border-white/[0.05] text-zinc-600 cursor-not-allowed'
                              : active
                                ? 'bg-[#E5B96F]/14 border-[#E5B96F]/50 text-white'
                                : 'bg-white/[0.04] border-white/10 text-zinc-300 hover:bg-white/[0.08]'
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <PaymentMethodIcon method={method} />
                            <span className="truncate">
                              {PAYMENT_METHOD_LABELS[language][method]}
                            </span>
                          </span>
                          {active && !disabledForPrepay && (
                            <Check className="h-4 w-4 text-[#E5B96F] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {paymentPolicy !== 'none' && (
                  <div className="rounded-2xl bg-[#E5B96F]/[0.07] border border-[#E5B96F]/25 p-4 flex items-start gap-3">
                    <ShieldAlert
                      className="h-4 w-4 text-[#E5B96F] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <p className="text-xs text-zinc-200 leading-relaxed">
                      {t.create.payFirstNotice}
                    </p>
                  </div>
                )}

                {/* Post-Trial Membership Plan Selector (Explicitly asked before finishing) */}
                {(() => {
                  const isPt = language === 'pt-BR';
                  const chosenPricing = calculatePlanPricing(
                    selectedBillingCycle,
                    language,
                    customMonthlyBase
                  );
                  return (
                    <div className="pt-5 border-t border-white/[0.08] space-y-3.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-white">
                            {isPt
                              ? `Qual plano você vai usar após os ${TRIAL_DAYS} dias grátis?`
                              : `¿Qué plan usarás después de tus ${TRIAL_DAYS} días gratis?`}
                          </div>
                          <p className="text-xs text-zinc-400 mt-0.5">
                            {isPt
                              ? `Hoje você paga ${formatPlanMoney(0, language)} sem cartão. Escolha a duração para travar seu desconto (pode mudar depois).`
                              : `Hoy pagas ${formatPlanMoney(0, language)} sin tarjeta. Elige tu ciclo para asegurar el descuento (puedes cambiarlo después).`}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-semibold text-emerald-300 tabular-nums shrink-0">
                          {isPt ? `${TRIAL_DAYS} dias grátis` : `${TRIAL_DAYS} días gratis`}
                        </span>
                      </div>

                      <div
                        role="radiogroup"
                        aria-label={
                          isPt
                            ? 'Plano após a prova grátis de 14 dias'
                            : 'Plan después de los 14 días gratis'
                        }
                        className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                      >
                        {BILLING_PLANS.map((plan) => {
                          const calc = calculatePlanPricing(plan.id, language, customMonthlyBase);
                          const active = selectedBillingCycle === plan.id;
                          return (
                            <button
                              key={plan.id}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => setSelectedBillingCycle(plan.id)}
                              className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
                                active
                                  ? 'bg-[#E5B96F]/14 border-[#E5B96F]/65 shadow-[0_10px_28px_-16px_rgba(229,185,111,0.55)]'
                                  : 'bg-black/30 border-white/10 hover:border-white/25'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-white">
                                  {plan.label[language]}
                                </span>
                                {plan.discountPercent > 0 ? (
                                  <span className="font-mono text-[11px] font-semibold text-[#E5B96F] tabular-nums">
                                    -{plan.discountPercent}%
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-zinc-500">Base</span>
                                )}
                              </div>

                              <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                                <span className="text-lg font-bold text-white">
                                  {formatPlanMoney(calc.effectiveMonthly, language)}
                                </span>
                                <span className="text-[11px] text-zinc-400">
                                  /{isPt ? 'mês' : 'mes'}
                                </span>
                                {plan.discountPercent > 0 && (
                                  <span className="text-[11px] text-zinc-500 line-through ml-1">
                                    {formatPlanMoney(calc.baseMonthly, language)}
                                  </span>
                                )}
                              </div>

                              <p className="text-[11px] text-zinc-400 font-mono tabular-nums">
                                {calc.totalSavings > 0
                                  ? isPt
                                    ? `Total ${formatPlanMoney(calc.periodTotal, language)} · Economia ${formatPlanMoney(calc.totalSavings, language)}`
                                    : `Total ${formatPlanMoney(calc.periodTotal, language)} · Ahorras ${formatPlanMoney(calc.totalSavings, language)}`
                                  : isPt
                                    ? 'Cobrança mensal · Sem fidelidade'
                                    : 'Cobro mensual · Sin permanencia'}
                              </p>
                            </button>
                          );
                        })}
                      </div>

                      <div className="rounded-xl bg-black/35 border border-white/[0.08] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                        <span className="text-zinc-300">
                          {isPt ? 'Hoje:' : 'Hoy:'}{' '}
                          <strong className="text-emerald-300">
                            {formatPlanMoney(0, language)}
                          </strong>{' '}
                          ({TRIAL_DAYS}d)
                        </span>
                        <span className="text-zinc-400">
                          {isPt ? 'Depois:' : 'Después:'}{' '}
                          <strong className="text-white">
                            {chosenPricing.plan.label[language]} ·{' '}
                            {formatPlanMoney(chosenPricing.effectiveMonthly, language)}/
                            {isPt ? 'mês' : 'mes'}
                          </strong>
                        </span>
                      </div>
                    </div>
                  );
                })()}

                <div className="pt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setStep(3);
                    }}
                    className="min-h-[54px] px-5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-zinc-200 font-medium flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>{t.common.back}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleFinish}
                    className="flex-1 min-h-[54px] rounded-2xl bg-[#E5B96F] hover:bg-[#efc67f] text-[#090A0F] font-semibold text-base flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                  >
                    <span>{t.create.finishBtn}</span>
                    <Check className="h-5 w-5" />
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
