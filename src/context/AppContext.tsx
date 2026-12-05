import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { getNicheConfig } from '../config/niches';
import { getTranslations } from '../i18n/translations';
import {
  AdminNotification,
  AdminNotificationType,
  AppLanguage,
  AppRoute,
  Appointment,
  AppointmentPaymentStatus,
  AppointmentStatus,
  BlockedSlot,
  BookingConflictReason,
  BookingOrigin,
  BusinessConfig,
  BusinessNiche,
  DaySchedule,
  NotificationSettings,
  PanelSession,
  PaymentConfig,
  PaymentHold,
  PaymentMethodId,
  ProfessionalItem,
  ProfessionalPayout,
  ScheduleBreak,
  ServiceItem,
} from '../types';
import { triggerOwnerAlert } from '../utils/notificationSound';
import {
  addMinutesToTime,
  DEFAULT_PAYMENT_HOLD_MINUTES,
  formatShortDate,
  formatTimeRange,
  generateMagicToken,
  getLocalDateISO,
  isHoldActive,
  validateBookingSlot,
} from '../utils/scheduling';

export const DEFAULT_COVER_IMAGE = '/src/assets/images/studio_hero_backdrop_1796450378454.jpg';
export const DEFAULT_DETAIL_IMAGE = '/src/assets/images/studio_detail_texture_1796450379326.jpg';

export const DEFAULT_HOURS: DaySchedule[] = [
  { key: 'lun', jsDay: 1, enabled: true, open: '09:00', close: '20:00' },
  { key: 'mar', jsDay: 2, enabled: true, open: '09:00', close: '20:00' },
  { key: 'mie', jsDay: 3, enabled: true, open: '09:00', close: '20:00' },
  { key: 'jue', jsDay: 4, enabled: true, open: '09:00', close: '20:00' },
  { key: 'vie', jsDay: 5, enabled: true, open: '09:00', close: '20:30' },
  { key: 'sab', jsDay: 6, enabled: true, open: '10:00', close: '18:00' },
  { key: 'dom', jsDay: 0, enabled: false, open: '10:00', close: '15:00' },
];

export const DEFAULT_PAYMENT: PaymentConfig = {
  policy: 'percent_deposit',
  fixedAmount: 20,
  percentAmount: 30,
  noShowFeeAmount: 25,
  acceptedMethods: ['card', 'pix', 'transfer'],
};

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  soundEnabled: true,
  vibrateEnabled: true,
  browserPushEnabled: false,
  notifyNewBooking: true,
  notifyReschedule: true,
  notifyCancellation: true,
  tone: 'chime',
};

const INITIAL_BUSINESS: BusinessConfig = {
  id: 'biz-demo',
  slug: 'negocio-demo',
  niche: 'barberia',
  name: 'Atelier Brava',
  category: 'Barbería & Cuidado Personal',
  address: 'Av. Álvaro Obregón 142, Roma Norte',
  whatsappCountryCode: '+1',
  whatsappNumber: '(305) 555-0148',
  whatsapp: '+1 305 555 0148',
  timezone: 'America/New_York',
  pin: '1234',
  cancelLimitHours: 4,
  hasProfessionals: true,
  professionals: [
    {
      id: 'pro-1',
      name: 'Mateo Ríos',
      pin: '2222',
      commissionPercent: 40,
      addedAt: getLocalDateISO(-44),
    },
    {
      id: 'pro-2',
      name: 'Camila Duarte',
      pin: '3333',
      commissionPercent: 45,
      addedAt: getLocalDateISO(-17),
    },
  ],
  hasBreak: true,
  breaks: [{ id: 'brk-default', label: 'Almuerzo', start: '14:00', end: '15:00' }],
  blockedSlots: [],
  payment: DEFAULT_PAYMENT,
  notifications: DEFAULT_NOTIFICATION_SETTINGS,
  coverImage: DEFAULT_COVER_IMAGE,
  detailImage: DEFAULT_DETAIL_IMAGE,
  hours: DEFAULT_HOURS,
  services: [
    {
      id: 'srv-1',
      name: 'Corte de Autor',
      description: 'Diagnóstico capilar, corte a tijera y máquina, lavado relajante y peinado.',
      durationMin: 60,
      price: 45,
    },
    {
      id: 'srv-2',
      name: 'Barba & Toalla Caliente',
      description: 'Perfilado a navaja, aromaterapia con toallas calientes y bálsamo hidratante.',
      durationMin: 30,
      price: 30,
    },
    {
      id: 'srv-3',
      name: 'Ritual Corte + Barba',
      description: 'Servicio integral de corte personalizado, diseño de barba y exfoliación suave.',
      durationMin: 90,
      price: 70,
    },
    {
      id: 'srv-4',
      name: 'Limpieza Facial Express',
      description: 'Vapor ozono, mascarilla purificante de carbón y masaje craneal.',
      durationMin: 30,
      price: 40,
    },
  ],
};

function createInitialAppointments(): Appointment[] {
  const today = getLocalDateISO(0);
  const tomorrow = getLocalDateISO(1);
  const inTwoDays = getLocalDateISO(2);
  const oneDayAgo = getLocalDateISO(-1);
  const threeDaysAgo = getLocalDateISO(-3);
  const nineDaysAgo = getLocalDateISO(-9);

  return [
    {
      id: 'apt-today-done-1',
      token: 'cita-done-1',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-1',
      serviceIds: ['srv-1'],
      serviceName: 'Corte de Autor',
      serviceNames: ['Corte de Autor'],
      durationMin: 60,
      price: 45,
      dateISO: today,
      time: '09:00',
      endTime: '10:00',
      clientName: 'Andrés Morales',
      clientWhatsapp: '+1 305 555 0112',
      professionalName: 'Mateo Ríos',
      bookedBy: { role: 'client' },
      paymentStatus: 'deposit_paid',
      paidAmount: 14,
      paymentMethod: 'card',
      status: 'completada',
      createdAt: new Date(Date.now() - 1000 * 60 * 240).toISOString(),
    },
    {
      id: 'apt-today-done-2',
      token: 'cita-done-2',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-2',
      serviceIds: ['srv-2'],
      serviceName: 'Barba & Toalla Caliente',
      serviceNames: ['Barba & Toalla Caliente'],
      durationMin: 30,
      price: 30,
      dateISO: today,
      time: '09:30',
      endTime: '10:00',
      clientName: 'Carlos Vega',
      clientWhatsapp: '+1 305 555 0184',
      professionalName: 'Camila Duarte',
      bookedBy: { role: 'professional', actorName: 'Camila Duarte' },
      paymentStatus: 'deposit_paid',
      paidAmount: 9,
      paymentMethod: 'card',
      status: 'completada',
      createdAt: new Date(Date.now() - 1000 * 60 * 210).toISOString(),
    },
    {
      id: 'apt-demo-main',
      token: 'token-demo',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-1',
      serviceIds: ['srv-1', 'srv-2'],
      serviceName: 'Corte de Autor + Barba & Toalla Caliente',
      serviceNames: ['Corte de Autor', 'Barba & Toalla Caliente'],
      durationMin: 90,
      price: 75,
      dateISO: tomorrow,
      time: '11:30',
      endTime: '13:00',
      clientName: 'Mateo Valdivia',
      clientWhatsapp: '+1 305 555 0131',
      professionalName: 'Mateo Ríos',
      bookedBy: { role: 'client' },
      paymentStatus: 'deposit_paid',
      paidAmount: 23,
      paymentMethod: 'card',
      status: 'confirmada',
      createdAt: new Date(Date.now() - 1000 * 60 * 90).toISOString(),
    },
    {
      id: 'apt-2',
      token: 'cita-9x4k2m',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-1',
      serviceIds: ['srv-1'],
      serviceName: 'Corte de Autor',
      serviceNames: ['Corte de Autor'],
      durationMin: 60,
      price: 45,
      dateISO: today,
      time: '10:30',
      endTime: '11:30',
      clientName: 'Sebastián Paredes',
      clientWhatsapp: '+1 305 555 0144',
      professionalName: 'Mateo Ríos',
      bookedBy: { role: 'professional', actorName: 'Mateo Ríos' },
      paymentStatus: 'deposit_paid',
      paidAmount: 14,
      paymentMethod: 'pix',
      status: 'confirmada',
      createdAt: new Date(Date.now() - 1000 * 60 * 320).toISOString(),
    },
    {
      id: 'apt-3',
      token: 'cita-3p8w7q',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-2',
      serviceIds: ['srv-2'],
      serviceName: 'Barba & Toalla Caliente',
      serviceNames: ['Barba & Toalla Caliente'],
      durationMin: 30,
      price: 30,
      dateISO: today,
      time: '13:00',
      endTime: '13:30',
      clientName: 'Diego Alcántara',
      clientWhatsapp: '+1 305 555 0162',
      professionalName: 'Camila Duarte',
      bookedBy: { role: 'owner' },
      paymentStatus: 'deposit_paid',
      paidAmount: 9,
      paymentMethod: 'card',
      status: 'reagendada',
      createdAt: new Date(Date.now() - 1000 * 60 * 500).toISOString(),
      previousDateISO: today,
      previousTime: '11:00',
    },
    {
      id: 'apt-4',
      token: 'cita-7n2v5r',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-1',
      serviceIds: ['srv-1'],
      serviceName: 'Corte de Autor',
      serviceNames: ['Corte de Autor'],
      durationMin: 60,
      price: 45,
      dateISO: today,
      time: '16:30',
      endTime: '17:30',
      clientName: 'Emiliano Cruz',
      clientWhatsapp: '+1 305 555 0177',
      professionalName: 'Camila Duarte',
      bookedBy: { role: 'client' },
      paymentStatus: 'no_show_authorized',
      paidAmount: 25,
      paymentMethod: 'card',
      status: 'confirmada',
      createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
    },
    {
      id: 'apt-5',
      token: 'cita-4m6t8z',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-4',
      serviceIds: ['srv-4'],
      serviceName: 'Limpieza Facial Express',
      serviceNames: ['Limpieza Facial Express'],
      durationMin: 30,
      price: 40,
      dateISO: today,
      time: '18:00',
      endTime: '18:30',
      clientName: 'Lucas Mendoza',
      clientWhatsapp: '+1 305 555 0195',
      professionalName: 'Mateo Ríos',
      bookedBy: { role: 'client' },
      paymentStatus: 'none',
      status: 'cancelada',
      createdAt: new Date(Date.now() - 1000 * 60 * 720).toISOString(),
    },
    {
      id: 'apt-6',
      token: 'cita-5h9b2d',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-3',
      serviceIds: ['srv-3'],
      serviceName: 'Ritual Corte + Barba',
      serviceNames: ['Ritual Corte + Barba'],
      durationMin: 90,
      price: 70,
      dateISO: inTwoDays,
      time: '15:00',
      endTime: '16:30',
      clientName: 'Nicolás Herrera',
      clientWhatsapp: '+1 305 555 0153',
      professionalName: 'Camila Duarte',
      bookedBy: { role: 'client' },
      paymentStatus: 'deposit_paid',
      paidAmount: 21,
      paymentMethod: 'transfer',
      status: 'confirmada',
      createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
    },
    {
      id: 'apt-hist-week-1',
      token: 'cita-hw1a',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-3',
      serviceIds: ['srv-3'],
      serviceName: 'Ritual Corte + Barba',
      serviceNames: ['Ritual Corte + Barba'],
      durationMin: 90,
      price: 70,
      dateISO: oneDayAgo,
      time: '11:00',
      endTime: '12:30',
      clientName: 'Javier Ortega',
      clientWhatsapp: '+1 305 555 0121',
      professionalName: 'Mateo Ríos',
      bookedBy: { role: 'client' },
      paymentStatus: 'deposit_paid',
      paidAmount: 21,
      paymentMethod: 'card',
      status: 'completada',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 28).toISOString(),
    },
    {
      id: 'apt-hist-week-2',
      token: 'cita-hw2b',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-1',
      serviceIds: ['srv-1'],
      serviceName: 'Corte de Autor',
      serviceNames: ['Corte de Autor'],
      durationMin: 60,
      price: 45,
      dateISO: oneDayAgo,
      time: '16:00',
      endTime: '17:00',
      clientName: 'Rodrigo Castillo',
      clientWhatsapp: '+1 305 555 0166',
      professionalName: 'Camila Duarte',
      bookedBy: { role: 'client' },
      paymentStatus: 'deposit_paid',
      paidAmount: 14,
      paymentMethod: 'card',
      status: 'completada',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
    },
    {
      id: 'apt-hist-biw-1',
      token: 'cita-hb1c',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-3',
      serviceIds: ['srv-3'],
      serviceName: 'Ritual Corte + Barba',
      serviceNames: ['Ritual Corte + Barba'],
      durationMin: 90,
      price: 70,
      dateISO: threeDaysAgo,
      time: '10:00',
      endTime: '11:30',
      clientName: 'Fernando Salas',
      clientWhatsapp: '+1 305 555 0171',
      professionalName: 'Mateo Ríos',
      bookedBy: { role: 'owner' },
      paymentStatus: 'deposit_paid',
      paidAmount: 21,
      paymentMethod: 'transfer',
      status: 'completada',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 75).toISOString(),
    },
    {
      id: 'apt-hist-biw-2',
      token: 'cita-hb2d',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-4',
      serviceIds: ['srv-4'],
      serviceName: 'Limpieza Facial Express',
      serviceNames: ['Limpieza Facial Express'],
      durationMin: 30,
      price: 40,
      dateISO: threeDaysAgo,
      time: '12:30',
      endTime: '13:00',
      clientName: 'Gabriel Núñez',
      clientWhatsapp: '+1 305 555 0188',
      professionalName: 'Camila Duarte',
      bookedBy: { role: 'professional', actorName: 'Camila Duarte' },
      paymentStatus: 'deposit_paid',
      paidAmount: 12,
      paymentMethod: 'pix',
      status: 'completada',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 74).toISOString(),
    },
    {
      id: 'apt-hist-mon-1',
      token: 'cita-hm1e',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-3',
      serviceIds: ['srv-3'],
      serviceName: 'Ritual Corte + Barba',
      serviceNames: ['Ritual Corte + Barba'],
      durationMin: 90,
      price: 70,
      dateISO: nineDaysAgo,
      time: '15:00',
      endTime: '16:30',
      clientName: 'Alejandro Silva',
      clientWhatsapp: '+1 305 555 0199',
      professionalName: 'Mateo Ríos',
      bookedBy: { role: 'client' },
      paymentStatus: 'deposit_paid',
      paidAmount: 21,
      paymentMethod: 'card',
      status: 'completada',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 216).toISOString(),
    },
    {
      id: 'apt-hist-mon-2',
      token: 'cita-hm2f',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-1',
      serviceIds: ['srv-1'],
      serviceName: 'Corte de Autor',
      serviceNames: ['Corte de Autor'],
      durationMin: 60,
      price: 45,
      dateISO: nineDaysAgo,
      time: '17:00',
      endTime: '18:00',
      clientName: 'Esteban Ríos',
      clientWhatsapp: '+1 305 555 0140',
      professionalName: 'Camila Duarte',
      bookedBy: { role: 'client' },
      paymentStatus: 'deposit_paid',
      paidAmount: 14,
      paymentMethod: 'card',
      status: 'completada',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 214).toISOString(),
    },
  ];
}

function parseLocationToRoute(pathname: string, search: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  if (clean === '/crear') {
    return { screen: 'crear' };
  }
  if (clean === '/admin') {
    return { screen: 'admin' };
  }
  if (clean.startsWith('/b/')) {
    const slug = decodeURIComponent(clean.slice(3)) || 'negocio-demo';
    const rescheduleToken = params.get('reagendar') || undefined;
    return { screen: 'booking', slug, rescheduleToken };
  }
  if (clean.startsWith('/cita/')) {
    const token = decodeURIComponent(clean.slice(6)) || 'token-demo';
    return { screen: 'magic', token };
  }
  return { screen: 'booking', slug: 'negocio-demo' };
}

function routeToUrl(route: AppRoute): string {
  switch (route.screen) {
    case 'crear':
      return '/crear';
    case 'admin':
      return '/admin';
    case 'booking':
      return route.rescheduleToken
        ? `/b/${encodeURIComponent(route.slug)}?reagendar=${encodeURIComponent(route.rescheduleToken)}`
        : `/b/${encodeURIComponent(route.slug)}`;
    case 'magic':
      return `/cita/${encodeURIComponent(route.token)}`;
  }
}

interface AppointmentMutationInput {
  services: ServiceItem[];
  dateISO: string;
  time: string;
  clientName: string;
  clientWhatsapp: string;
  professionalName?: string;
  paymentStatus?: AppointmentPaymentStatus;
  paidAmount?: number;
  paymentMethod?: PaymentMethodId;
  isManual?: boolean;
  bookedBy?: BookingOrigin;
  ignoreHoldId?: string;
}

interface CreatePaymentHoldInput {
  services: ServiceItem[];
  dateISO: string;
  time: string;
  clientName: string;
  clientWhatsapp: string;
  professionalName?: string;
  dueNow: number;
  holdMinutes?: number;
}

interface SlotCheckInput {
  dateISO: string;
  time: string;
  durationMin: number;
  professionalName?: string;
  clientWhatsapp?: string;
  ignoreToken?: string;
  ignoreHoldId?: string;
  isManual?: boolean;
}

interface BusinessProfileUpdate {
  name?: string;
  category?: string;
  address?: string;
  timezone?: string;
  pin?: string;
  niche?: BusinessNiche;
  coverImage?: string;
  detailImage?: string;
}

interface AppContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  t: ReturnType<typeof getTranslations>;
  route: AppRoute;
  currentPath: string;
  navigate: (nextRoute: AppRoute) => void;
  business: BusinessConfig;
  appointments: Appointment[];
  paymentHolds: PaymentHold[];
  payouts: ProfessionalPayout[];
  adminUnlocked: boolean;
  setAdminUnlocked: (val: boolean) => void;
  panelSession: PanelSession | null;
  setPanelSession: (session: PanelSession | null) => void;
  lastMagicToken: string;
  saveBusinessConfig: (config: BusinessConfig) => void;
  updateServices: (services: ServiceItem[]) => void;
  updateHours: (hours: DaySchedule[], cancelLimitHours: number) => void;
  updateBreaks: (hasBreak: boolean, breaks: ScheduleBreak[]) => void;
  addBlockedSlot: (slot: Omit<BlockedSlot, 'id'>) => void;
  removeBlockedSlot: (id: string) => void;
  updatePayment: (payment: PaymentConfig) => void;
  updateNotificationSettings: (settings: NotificationSettings) => void;
  notificationSettings: NotificationSettings;
  notifications: AdminNotification[];
  unreadNotificationCount: number;
  latestLiveAlert: AdminNotification | null;
  dismissLiveAlert: () => void;
  markAllNotificationsRead: () => void;
  clearNotifications: () => void;
  sendTestNotification: () => void;
  updateTeam: (hasProfessionals: boolean, professionals: ProfessionalItem[]) => void;
  recordProfessionalPayout: (input: Omit<ProfessionalPayout, 'id' | 'paidAt'>) => ProfessionalPayout;
  undoProfessionalPayouts: (payoutIds: string[]) => void;
  updateBusinessProfile: (patch: BusinessProfileUpdate) => void;
  validateSlotAvailability: (
    input: SlotCheckInput
  ) => { ok: true } | { ok: false; reason: BookingConflictReason };
  createPaymentHold: (
    input: CreatePaymentHoldInput
  ) => { ok: true; hold: PaymentHold } | { ok: false; reason: BookingConflictReason };
  releasePaymentHold: (holdId: string) => void;
  createAppointment: (input: AppointmentMutationInput) => Appointment;
  rescheduleAppointment: (token: string, input: AppointmentMutationInput) => Appointment | null;
  updateAppointmentStatus: (token: string, status: AppointmentStatus) => void;
  markAppointmentNoShow: (token: string) => void;
  getAppointmentByToken: (token: string) => Appointment | undefined;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>('es');
  const [route, setRoute] = useState<AppRoute>(() =>
    parseLocationToRoute(window.location.pathname, window.location.search)
  );
  const [business, setBusiness] = useState<BusinessConfig>(INITIAL_BUSINESS);
  const [appointments, setAppointments] = useState<Appointment[]>(() => createInitialAppointments());
  const [paymentHolds, setPaymentHolds] = useState<PaymentHold[]>([]);
  const [payouts, setPayouts] = useState<ProfessionalPayout[]>([]);
  const [panelSession, setPanelSession] = useState<PanelSession | null>(null);
  const adminUnlocked = panelSession !== null;
  const setAdminUnlocked = (val: boolean) => {
    setPanelSession(val ? { role: 'owner' } : null);
  };

  // Automatically release expired payment checkout holds every 5 seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setPaymentHolds((prev) => {
        const active = prev.filter((h) => isHoldActive(h, now));
        return active.length === prev.length ? prev : active;
      });
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);
  const [lastMagicToken, setLastMagicToken] = useState('token-demo');
  const [notifications, setNotifications] = useState<AdminNotification[]>(() => [
    {
      id: 'notif-seed-1',
      type: 'new_booking',
      title: '¡Nueva cita recibida!',
      body: 'Mateo Valdivia · Corte de Autor + Barba · 11:30am - 1:00pm',
      appointmentToken: 'token-demo',
      createdAt: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
      read: false,
    },
    {
      id: 'notif-seed-2',
      type: 'rescheduled',
      title: 'Cita reagendada',
      body: 'Diego Alcántara movió su cita a 1:00pm - 1:30pm',
      appointmentToken: 'cita-3p8w7q',
      createdAt: new Date(Date.now() - 1000 * 60 * 65).toISOString(),
      read: true,
    },
  ]);
  const [latestLiveAlert, setLatestLiveAlert] = useState<AdminNotification | null>(null);

  const notificationSettings = useMemo<NotificationSettings>(
    () => business.notifications ?? DEFAULT_NOTIFICATION_SETTINGS,
    [business.notifications]
  );

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const setLanguage = (nextLang: AppLanguage) => {
    if (nextLang === language) return;
    setLanguageState(nextLang);

    // Sync demo business & appointment figures cleanly between USD ($) and BRL (R$)
    if (business.id === 'biz-demo') {
      const nicheCfg = getNicheConfig(business.niche);
      const priceById: Record<string, number> = {};
      const updatedServices = business.services.map((srv) => {
        const preset = nicheCfg.presetServices.find((p) => p.key === srv.id);
        const nextPrice = preset ? preset.price[nextLang] : srv.price;
        priceById[srv.id] = nextPrice;
        return { ...srv, price: nextPrice };
      });

      setBusiness((currBiz) => {
        if (currBiz.id !== 'biz-demo') return currBiz;
        return {
          ...currBiz,
          timezone: nextLang === 'pt-BR' ? 'America/Sao_Paulo' : 'America/New_York',
          services: updatedServices,
          payment: {
            ...currBiz.payment,
            fixedAmount: nextLang === 'pt-BR' ? 40 : 20,
            noShowFeeAmount: nextLang === 'pt-BR' ? 50 : 25,
          },
        };
      });

      setAppointments((currApts) =>
        currApts.map((apt) => {
          if (apt.businessSlug !== business.slug) return apt;
          const matchedSum = apt.serviceIds.reduce((sum, sid) => sum + (priceById[sid] ?? 0), 0);
          if (matchedSum <= 0) return apt;
          let nextPaid = apt.paidAmount;
          if (apt.paymentStatus === 'deposit_paid') {
            nextPaid = Math.round((matchedSum * business.payment.percentAmount) / 100);
          } else if (apt.paymentStatus === 'no_show_authorized') {
            nextPaid = nextLang === 'pt-BR' ? 50 : 25;
          }
          return { ...apt, price: matchedSum, paidAmount: nextPaid };
        })
      );
    }
  };

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseLocationToRoute(window.location.pathname, window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextRoute: AppRoute) => {
    const targetUrl = routeToUrl(nextRoute);
    try {
      window.history.pushState({}, '', targetUrl);
    } catch {
      // Ignore history pushState restriction in sandboxed environments
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const saveBusinessConfig = (config: BusinessConfig) => {
    setBusiness(config);
    setAdminUnlocked(false);
    setAppointments((prev) =>
      prev.map((apt) => ({
        ...apt,
        businessSlug: config.slug,
        professionalName: config.hasProfessionals
          ? config.professionals[0]?.name
          : undefined,
      }))
    );
  };

  const updateServices = (services: ServiceItem[]) => {
    setBusiness((prev) => ({ ...prev, services }));
  };

  const updateHours = (hours: DaySchedule[], cancelLimitHours: number) => {
    setBusiness((prev) => ({ ...prev, hours, cancelLimitHours }));
  };

  const updateBreaks = (hasBreak: boolean, breaks: ScheduleBreak[]) => {
    setBusiness((prev) => ({ ...prev, hasBreak, breaks }));
  };

  const addBlockedSlot = (slot: Omit<BlockedSlot, 'id'>) => {
    const created: BlockedSlot = { ...slot, id: `blk-${Date.now()}` };
    setBusiness((prev) => ({
      ...prev,
      blockedSlots: [...(prev.blockedSlots ?? []), created],
    }));
  };

  const removeBlockedSlot = (id: string) => {
    setBusiness((prev) => ({
      ...prev,
      blockedSlots: (prev.blockedSlots ?? []).filter((b) => b.id !== id),
    }));
  };

  const updatePayment = (payment: PaymentConfig) => {
    setBusiness((prev) => ({ ...prev, payment }));
  };

  const updateNotificationSettings = (settings: NotificationSettings) => {
    setBusiness((prev) => ({ ...prev, notifications: settings }));
  };

  const pushOwnerNotification = (
    type: AdminNotificationType,
    title: string,
    body: string,
    appointmentToken?: string,
    forceSound = false
  ) => {
    const cfg = business.notifications ?? DEFAULT_NOTIFICATION_SETTINGS;
    const isEnabledForEvent =
      forceSound ||
      (type === 'new_booking' && cfg.notifyNewBooking) ||
      (type === 'rescheduled' && cfg.notifyReschedule) ||
      (type === 'cancelled' && cfg.notifyCancellation);

    if (!isEnabledForEvent) return;

    const notif: AdminNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      title,
      body,
      appointmentToken,
      createdAt: new Date().toISOString(),
      read: false,
    };

    setNotifications((prev) => [notif, ...prev].slice(0, 30));
    setLatestLiveAlert(notif);
    triggerOwnerAlert(cfg, type, title, body);
  };

  const dismissLiveAlert = () => {
    setLatestLiveAlert(null);
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const clearNotifications = () => {
    setNotifications([]);
    setLatestLiveAlert(null);
  };

  const sendTestNotification = () => {
    const dict = getTranslations(language);
    pushOwnerNotification(
      'new_booking',
      dict.admin.notifications.testAlertTitle,
      dict.admin.notifications.testAlertBody,
      lastMagicToken,
      true
    );
  };

  const updateTeam = (hasProfessionals: boolean, professionals: ProfessionalItem[]) => {
    setBusiness((prev) => ({
      ...prev,
      hasProfessionals: hasProfessionals && professionals.length > 0,
      professionals,
    }));
    setPanelSession((curr) => {
      if (curr?.role === 'professional' && !professionals.some((p) => p.id === curr.professionalId)) {
        return null;
      }
      return curr;
    });
  };

  const recordProfessionalPayout: AppContextValue['recordProfessionalPayout'] = (input) => {
    const created: ProfessionalPayout = {
      ...input,
      id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      paidAt: new Date().toISOString(),
    };
    setPayouts((prev) => [created, ...prev]);
    return created;
  };

  const undoProfessionalPayouts = (payoutIds: string[]) => {
    const removeSet = new Set(payoutIds);
    setPayouts((prev) => prev.filter((p) => !removeSet.has(p.id)));
  };

  const updateBusinessProfile = (patch: BusinessProfileUpdate) => {
    setBusiness((prev) => {
      const nextNiche = patch.niche ?? prev.niche;
      const nicheChanged = patch.niche !== undefined && patch.niche !== prev.niche;
      const nicheCfg = getNicheConfig(nextNiche);
      return {
        ...prev,
        niche: nextNiche,
        name: patch.name !== undefined ? patch.name : prev.name,
        category:
          patch.category !== undefined
            ? patch.category
            : nicheChanged
              ? nicheCfg.category[language]
              : prev.category,
        address: patch.address !== undefined ? patch.address : prev.address,
        timezone: patch.timezone !== undefined ? patch.timezone : prev.timezone,
        pin: patch.pin !== undefined ? patch.pin : prev.pin,
        coverImage:
          patch.coverImage !== undefined
            ? patch.coverImage
            : nicheChanged
              ? nicheCfg.coverImage
              : prev.coverImage,
        detailImage:
          patch.detailImage !== undefined
            ? patch.detailImage
            : nicheChanged
              ? nicheCfg.detailImage
              : prev.detailImage,
      };
    });
  };

  const validateSlotAvailability: AppContextValue['validateSlotAvailability'] = (input) => {
    return validateBookingSlot({
      business,
      appointments,
      paymentHolds,
      ...input,
    });
  };

  const createPaymentHold: AppContextValue['createPaymentHold'] = ({
    services,
    dateISO,
    time,
    clientName,
    clientWhatsapp,
    professionalName,
    dueNow,
    holdMinutes = DEFAULT_PAYMENT_HOLD_MINUTES,
  }) => {
    const totalDuration = services.reduce((sum, s) => sum + s.durationMin, 0);
    const totalPrice = services.reduce((sum, s) => sum + s.price, 0);
    const nowMs = Date.now();

    const check = validateBookingSlot({
      business,
      appointments,
      paymentHolds,
      dateISO,
      time,
      durationMin: totalDuration,
      professionalName,
      clientWhatsapp,
      isManual: false,
      nowMs,
    });

    if (!check.ok) {
      return check;
    }

    const hold: PaymentHold = {
      id: `hold-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
      businessSlug: business.slug,
      dateISO,
      time,
      endTime: addMinutesToTime(time, totalDuration),
      durationMin: totalDuration,
      professionalName,
      clientName: clientName.trim(),
      clientWhatsapp: clientWhatsapp.trim(),
      serviceName: services.map((s) => s.name).join(' + '),
      price: totalPrice,
      dueNow,
      createdAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + holdMinutes * 60 * 1000).toISOString(),
    };

    setPaymentHolds((prev) => [...prev.filter((h) => isHoldActive(h, nowMs)), hold]);
    return { ok: true, hold };
  };

  const releasePaymentHold = (holdId: string) => {
    setPaymentHolds((prev) => prev.filter((h) => h.id !== holdId));
  };

  const createAppointment: AppContextValue['createAppointment'] = ({
    services,
    dateISO,
    time,
    clientName,
    clientWhatsapp,
    professionalName,
    paymentStatus = 'none',
    paidAmount,
    paymentMethod,
    isManual = false,
    bookedBy,
    ignoreHoldId,
  }) => {
    const token = generateMagicToken();
    const totalDuration = services.reduce((sum, s) => sum + s.durationMin, 0);
    const totalPrice = services.reduce((sum, s) => sum + s.price, 0);
    const serviceNames = services.map((s) => s.name);
    const resolvedOrigin: BookingOrigin =
      bookedBy ?? (isManual ? { role: 'owner' } : { role: 'client' });

    const newApt: Appointment = {
      id: `apt-${Date.now()}`,
      token,
      businessSlug: business.slug,
      serviceId: services[0]?.id ?? '',
      serviceIds: services.map((s) => s.id),
      serviceName: serviceNames.join(' + '),
      serviceNames,
      durationMin: totalDuration,
      price: totalPrice,
      dateISO,
      time,
      endTime: addMinutesToTime(time, totalDuration),
      clientName: clientName.trim(),
      clientWhatsapp: clientWhatsapp.trim(),
      professionalName,
      bookedBy: resolvedOrigin,
      paymentStatus,
      paidAmount,
      paymentMethod,
      isManual,
      status: 'confirmada',
      createdAt: new Date().toISOString(),
    };
    setAppointments((prev) => [newApt, ...prev]);
    if (ignoreHoldId) {
      setPaymentHolds((prev) => prev.filter((h) => h.id !== ignoreHoldId));
    }
    setLastMagicToken(token);

    // Notify business owner when a client books publicly or when a professional adds a manual booking
    if (resolvedOrigin.role === 'client') {
      const dict = getTranslations(language);
      pushOwnerNotification(
        'new_booking',
        dict.admin.notifications.liveNewTitle,
        `${newApt.clientName} · ${newApt.serviceName} · ${formatShortDate(dateISO, language)} (${formatTimeRange(time, newApt.endTime)})`,
        token
      );
    } else if (resolvedOrigin.role === 'professional') {
      const dict = getTranslations(language);
      const actor = resolvedOrigin.actorName || professionalName || '';
      pushOwnerNotification(
        'new_booking',
        dict.admin.proPanel.proBookedNotifTitle(actor),
        `${newApt.clientName} · ${newApt.serviceName} · ${formatShortDate(dateISO, language)} (${formatTimeRange(time, newApt.endTime)})`,
        token
      );
    }

    return newApt;
  };

  const rescheduleAppointment: AppContextValue['rescheduleAppointment'] = (
    token,
    { services, dateISO, time, clientName, clientWhatsapp, professionalName }
  ) => {
    let updated: Appointment | null = null;
    const totalDuration = services.reduce((sum, s) => sum + s.durationMin, 0);
    const totalPrice = services.reduce((sum, s) => sum + s.price, 0);
    const serviceNames = services.map((s) => s.name);
    const nextEndTime = addMinutesToTime(time, totalDuration);

    setAppointments((prev) =>
      prev.map((apt) => {
        if (apt.token !== token) return apt;
        updated = {
          ...apt,
          serviceId: services[0]?.id ?? apt.serviceId,
          serviceIds: services.map((s) => s.id),
          serviceName: serviceNames.join(' + '),
          serviceNames,
          durationMin: totalDuration,
          price: totalPrice,
          previousDateISO: apt.dateISO,
          previousTime: apt.time,
          dateISO,
          time,
          endTime: nextEndTime,
          clientName: clientName.trim() || apt.clientName,
          clientWhatsapp: clientWhatsapp.trim() || apt.clientWhatsapp,
          professionalName: professionalName ?? apt.professionalName,
          status: 'reagendada',
        };
        return updated;
      })
    );
    setLastMagicToken(token);

    const existing = appointments.find((a) => a.token === token);
    const who = clientName.trim() || existing?.clientName || '';
    const dict = getTranslations(language);
    pushOwnerNotification(
      'rescheduled',
      dict.admin.notifications.liveRescheduledTitle,
      `${who} · ${formatShortDate(dateISO, language)} (${formatTimeRange(time, nextEndTime)})`,
      token
    );

    return updated;
  };

  const updateAppointmentStatus = (token: string, status: AppointmentStatus) => {
    const existing = appointments.find((a) => a.token === token);
    setAppointments((prev) =>
      prev.map((apt) =>
        apt.token === token
          ? { ...apt, status, noShowCharged: status === 'no_show' ? apt.noShowCharged : false }
          : apt
      )
    );
    if (status === 'cancelada' && existing && existing.status !== 'cancelada') {
      const dict = getTranslations(language);
      pushOwnerNotification(
        'cancelled',
        dict.admin.notifications.liveCancelledTitle,
        `${existing.clientName} · ${existing.serviceName} · ${formatShortDate(existing.dateISO, language)} (${formatTimeRange(existing.time, existing.endTime)})`,
        token
      );
    }
  };

  const markAppointmentNoShow = (token: string) => {
    setAppointments((prev) =>
      prev.map((apt) =>
        apt.token === token
          ? {
              ...apt,
              status: 'no_show',
              noShowCharged:
                apt.paymentStatus === 'no_show_authorized' ||
                business.payment.policy === 'no_show_fee',
            }
          : apt
      )
    );
  };

  const getAppointmentByToken = (token: string) => {
    return appointments.find((apt) => apt.token === token) ?? appointments[0];
  };

  const currentPath = useMemo(() => routeToUrl(route), [route]);
  const t = useMemo(() => getTranslations(language), [language]);

  const value: AppContextValue = {
    language,
    setLanguage,
    t,
    route,
    currentPath,
    navigate,
    business,
    appointments,
    paymentHolds,
    payouts,
    adminUnlocked,
    setAdminUnlocked,
    panelSession,
    setPanelSession,
    lastMagicToken,
    saveBusinessConfig,
    updateServices,
    updateHours,
    updateBreaks,
    addBlockedSlot,
    removeBlockedSlot,
    updatePayment,
    updateNotificationSettings,
    notificationSettings,
    notifications,
    unreadNotificationCount,
    latestLiveAlert,
    dismissLiveAlert,
    markAllNotificationsRead,
    clearNotifications,
    sendTestNotification,
    updateTeam,
    recordProfessionalPayout,
    undoProfessionalPayouts,
    updateBusinessProfile,
    validateSlotAvailability,
    createPaymentHold,
    releasePaymentHold,
    createAppointment,
    rescheduleAppointment,
    updateAppointmentStatus,
    markAppointmentNoShow,
    getAppointmentByToken,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider');
  return ctx;
}
