import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { getNicheConfig } from '../config/niches';
import { BASE_MONTHLY_PRICE, computeSubscriptionPaidUntil } from '../config/pricing';
import { getTranslations, PAYMENT_METHOD_LABELS } from '../i18n/translations';
import {
  appendSystemLogToCloud,
  auth,
  type CloudAuthUser as User,
  deleteBusinessFromCloud,
  deletePaymentHoldFromCloud,
  deletePayoutFromCloud,
  fetchAppointmentByTokenFromCloud,
  fetchInviteByTokenFromCloud,
  fetchPlatformBillingConfigFromCloud,
  fetchPublicBusinessBySlugFromCloud,
  isSuperAdminUser,
  redeemInviteAndCreateBusinessInCloud,
  saveAppointmentToCloud,
  saveBusinessToCloud,
  saveInviteToCloud,
  savePaymentHoldToCloud,
  savePayoutToCloud,
  savePlatformBillingConfigToCloud,
  saveSubscriptionPaymentToCloud,
  signInSuperAdminWithGoogle,
  signOutFirebaseUser,
  subscribeSuperAdminCollections,
  testFirestoreConnection,
  updateInviteStatusInCloud,
} from '../lib/firebase';
import {
  AdminNotification,
  AdminNotificationType,
  AppLanguage,
  AppRoute,
  Appointment,
  AppointmentPaymentStatus,
  AppointmentStatus,
  BillingCycleId,
  BlockedSlot,
  BookingConflictReason,
  BookingOrigin,
  BusinessAutomationConfig,
  BusinessConfig,
  BusinessInvite,
  BusinessLandingConfig,
  BusinessNiche,
  DaySchedule,
  NotificationSettings,
  PanelSession,
  PaymentConfig,
  PaymentHold,
  PaymentMethodId,
  PlatformBillingConfig,
  ProductItem,
  ProfessionalItem,
  ProfessionalPayout,
  ReceiptVerificationResult,
  ReservedProductItem,
  ScheduleBreak,
  ServiceItem,
  SubscriptionPaymentMethod,
  SubscriptionPaymentRecord,
  SubscriptionStatus,
  SupportSession,
  SystemLogCategory,
  SystemLogEntry,
  SystemLogSeverity,
} from '../types';
import { parseValidStripePaymentLink } from '../utils/stripeValidation';
import { triggerOwnerAlert } from '../utils/notificationSound';
import {
  addMinutesToTime,
  DEFAULT_PAYMENT_HOLD_MINUTES,
  formatCurrency,
  formatShortDate,
  formatTimeRange,
  generateMagicToken,
  getLocalDateISO,
  isHoldActive,
  validateBookingSlot,
} from '../utils/scheduling';

export const DEFAULT_COVER_IMAGE = '/src/assets/images/studio_hero_backdrop_1796450378454.webp';
export const DEFAULT_DETAIL_IMAGE = '/src/assets/images/studio_detail_texture_1796450379326.webp';

const STORAGE_KEYS = {
  businesses: 'turno_businesses_v2',
  appointments: 'turno_appointments_v2',
  holds: 'turno_holds_v2',
  payouts: 'turno_payouts_v2',
  invites: 'turno_invites_v2',
  logs: 'turno_system_logs_v2',
  salesWhatsapp: 'turno_sales_whatsapp_v1',
  selfServiceSignup: 'turno_self_service_signup_v1',
  platformBilling: 'turno_platform_billing_v1',
  subscriptionPayments: 'turno_subscription_payments_v1',
  syncQueue: 'turno_sync_queue_v1',
  notifications: 'turno_notifications_v2',
  seenAppointments: 'turno_seen_appointments_v1',
} as const;

interface SeenAppointmentSnapshot {
  status: AppointmentStatus;
  dateISO: string;
  time: string;
}

type SeenAppointmentsByBusiness = Record<string, Record<string, SeenAppointmentSnapshot>>;

interface PendingSyncTask {
  id: string;
  kind: 'create_appointment' | 'patch_appointment' | 'create_hold';
  url: string;
  method: 'POST' | 'PATCH';
  body: Record<string, unknown>;
  appointmentToken?: string;
  holdId?: string;
  createdAt: string;
}

const DEFAULT_PLATFORM_BILLING: PlatformBillingConfig = {
  monthlyPriceUsd: BASE_MONTHLY_PRICE.es.amount,
  monthlyPriceBrl: BASE_MONTHLY_PRICE['pt-BR'].amount,
  enableStripeCheckout: true,
  stripeLinksEs: {},
  stripeLinksPt: {},
  bankEs: {
    bankName: '',
    accountHolder: '',
    accountIdentifier: '',
    instructions: 'Indica el nombre de tu negocio en el concepto de la transferencia.',
  },
  pixPt: {
    bankName: '',
    accountHolder: '',
    pixKey: '',
    instructions: 'Envie o comprovante pelo botão abaixo para liberar seu plano na hora.',
  },
  updatedAt: new Date().toISOString(),
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed as T;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors (e.g. large base64 images in demo mode)
  }
}

function generateFourDigitPin(exclude: string[] = []): string {
  const blocked = new Set(exclude);
  for (let i = 0; i < 40; i += 1) {
    const candidate = String(Math.floor(1000 + Math.random() * 9000));
    if (!blocked.has(candidate)) return candidate;
  }
  return String(Math.floor(1000 + Math.random() * 9000));
}

function generateInviteToken(): string {
  const bytes = new Uint8Array(10);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `inv_${hex}`;
}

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
  fixedAmount: 40,
  percentAmount: 30,
  acceptedMethods: ['pix', 'card', 'transfer'],
  verificationMode: 'hybrid',
  aiAutoApprove: true,
  bankDetails: {
    bankName: 'Pix / Nubank',
    accountHolder: 'Atelier Brava LTDA',
    accountIdentifier: 'pix@atelierbrava.com.br',
    instructions: 'Coloque seu nome na descrição do Pix.',
  },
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
  category: 'Barbearia & Cuidados Masculinos',
  address: 'Av. Paulista 1420, Bela Vista · São Paulo',
  whatsappCountryCode: '+55',
  whatsappNumber: '(11) 99876-5432',
  whatsapp: '+55 11 99876-5432',
  timezone: 'America/Sao_Paulo',
  language: 'pt-BR',
  status: 'active',
  createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 14).toISOString(),
  updatedAt: new Date().toISOString(),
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
  breaks: [{ id: 'brk-default', label: 'Almoço', start: '14:00', end: '15:00' }],
  blockedSlots: [],
  payment: DEFAULT_PAYMENT,
  notifications: DEFAULT_NOTIFICATION_SETTINGS,
  coverImage: DEFAULT_COVER_IMAGE,
  detailImage: DEFAULT_DETAIL_IMAGE,
  hours: DEFAULT_HOURS,
  services: [
    {
      id: 'srv-1',
      name: 'Corte Autoral',
      description: 'Diagnóstico capilar, corte na tesoura e máquina, lavagem relaxante e finalização.',
      durationMin: 60,
      price: 85,
    },
    {
      id: 'srv-2',
      name: 'Barba & Toalha Quente',
      description: 'Acabamento na navalha, aromaterapia com toalha quente e bálsamo hidratante.',
      durationMin: 30,
      price: 55,
    },
    {
      id: 'srv-3',
      name: 'Ritual Corte + Barba',
      description: 'Combo completo de corte personalizado, desenho de barba e esfoliação suave.',
      durationMin: 90,
      price: 130,
    },
    {
      id: 'srv-4',
      name: 'Limpeza Facial Express',
      description: 'Vapor de ozônio, máscara purificante de carvão e massagem relaxante.',
      durationMin: 30,
      price: 75,
    },
  ],
  hasProducts: true,
  products: [
    {
      id: 'prd-1',
      name: 'Pomada Matte Fixação Forte',
      description: 'Acabamento natural sem brilho, textura leve fácil de lavar. 100 g.',
      price: 49,
      stock: 9,
      active: true,
      soldCount: 6,
      imageMode: 'studio',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 10).toISOString(),
    },
    {
      id: 'prd-2',
      name: 'Óleo para Barba Cedro & Argan',
      description: 'Nutre e hidrata a barba com aroma amadeirado suave. 50 ml.',
      price: 59,
      stock: 5,
      active: true,
      soldCount: 4,
      imageMode: 'studio',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 8).toISOString(),
    },
    {
      id: 'prd-3',
      name: 'Shampoo Purificante Carvão',
      description: 'Limpeza profunda refrescante para uso diário. 250 ml.',
      price: 55,
      stock: 2,
      active: true,
      soldCount: 8,
      imageMode: 'studio',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString(),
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
      businessId: 'biz-demo',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-1',
      serviceIds: ['srv-1'],
      serviceName: 'Corte Autoral',
      serviceNames: ['Corte de Autor'],
      durationMin: 60,
      price: 45,
      dateISO: today,
      time: '09:00',
      endTime: '10:00',
      clientName: 'Andrés Morales',
      clientWhatsapp: '+55 11 99555 0112',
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
      businessId: 'biz-demo',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-2',
      serviceIds: ['srv-2'],
      serviceName: 'Barba & Toalha Quente',
      serviceNames: ['Barba & Toalla Caliente'],
      durationMin: 30,
      price: 30,
      dateISO: today,
      time: '09:30',
      endTime: '10:00',
      clientName: 'Carlos Vega',
      clientWhatsapp: '+55 11 99555 0184',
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
      businessId: 'biz-demo',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-1',
      serviceIds: ['srv-1', 'srv-2'],
      serviceName: 'Corte Autoral + Barba & Toalha Quente',
      serviceNames: ['Corte de Autor', 'Barba & Toalla Caliente'],
      durationMin: 90,
      price: 75,
      dateISO: tomorrow,
      time: '11:30',
      endTime: '13:00',
      clientName: 'Mateo Valdivia',
      clientWhatsapp: '+55 11 99555 0131',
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
      businessId: 'biz-demo',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-1',
      serviceIds: ['srv-1'],
      serviceName: 'Corte Autoral',
      serviceNames: ['Corte de Autor'],
      durationMin: 60,
      price: 45,
      dateISO: today,
      time: '10:30',
      endTime: '11:30',
      clientName: 'Sebastián Paredes',
      clientWhatsapp: '+55 11 99555 0144',
      professionalName: 'Mateo Ríos',
      bookedBy: { role: 'professional', actorName: 'Mateo Ríos' },
      paymentStatus: 'deposit_paid',
      paidAmount: 14,
      paymentMethod: 'transfer',
      status: 'confirmada',
      createdAt: new Date(Date.now() - 1000 * 60 * 320).toISOString(),
    },
    {
      id: 'apt-3',
      token: 'cita-3p8w7q',
      businessId: 'biz-demo',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-2',
      serviceIds: ['srv-2'],
      serviceName: 'Barba & Toalha Quente',
      serviceNames: ['Barba & Toalla Caliente'],
      durationMin: 30,
      price: 30,
      dateISO: today,
      time: '13:00',
      endTime: '13:30',
      clientName: 'Diego Alcántara',
      clientWhatsapp: '+55 11 99555 0162',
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
      businessId: 'biz-demo',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-1',
      serviceIds: ['srv-1'],
      serviceName: 'Corte Autoral',
      serviceNames: ['Corte de Autor'],
      durationMin: 60,
      price: 45,
      dateISO: today,
      time: '16:30',
      endTime: '17:30',
      clientName: 'Emiliano Cruz',
      clientWhatsapp: '+55 11 99555 0177',
      professionalName: 'Camila Duarte',
      bookedBy: { role: 'client' },
      paymentStatus: 'deposit_paid',
      paidAmount: 14,
      paymentMethod: 'card',
      status: 'confirmada',
      createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
    },
    {
      id: 'apt-5',
      token: 'cita-4m6t8z',
      businessId: 'biz-demo',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-4',
      serviceIds: ['srv-4'],
      serviceName: 'Limpeza Facial Express',
      serviceNames: ['Limpieza Facial Express'],
      durationMin: 30,
      price: 40,
      dateISO: today,
      time: '18:00',
      endTime: '18:30',
      clientName: 'Lucas Mendoza',
      clientWhatsapp: '+55 11 99555 0195',
      professionalName: 'Mateo Ríos',
      bookedBy: { role: 'client' },
      paymentStatus: 'none',
      status: 'cancelada',
      createdAt: new Date(Date.now() - 1000 * 60 * 720).toISOString(),
    },
    {
      id: 'apt-6',
      token: 'cita-5h9b2d',
      businessId: 'biz-demo',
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
      clientWhatsapp: '+55 11 99555 0153',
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
      businessId: 'biz-demo',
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
      clientWhatsapp: '+55 11 99555 0121',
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
      businessId: 'biz-demo',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-1',
      serviceIds: ['srv-1'],
      serviceName: 'Corte Autoral',
      serviceNames: ['Corte de Autor'],
      durationMin: 60,
      price: 45,
      dateISO: oneDayAgo,
      time: '16:00',
      endTime: '17:00',
      clientName: 'Rodrigo Castillo',
      clientWhatsapp: '+55 11 99555 0166',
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
      businessId: 'biz-demo',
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
      clientWhatsapp: '+55 11 99555 0171',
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
      businessId: 'biz-demo',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-4',
      serviceIds: ['srv-4'],
      serviceName: 'Limpeza Facial Express',
      serviceNames: ['Limpieza Facial Express'],
      durationMin: 30,
      price: 40,
      dateISO: threeDaysAgo,
      time: '12:30',
      endTime: '13:00',
      clientName: 'Gabriel Núñez',
      clientWhatsapp: '+55 11 99555 0188',
      professionalName: 'Camila Duarte',
      bookedBy: { role: 'professional', actorName: 'Camila Duarte' },
      paymentStatus: 'deposit_paid',
      paidAmount: 12,
      paymentMethod: 'transfer',
      status: 'completada',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 74).toISOString(),
    },
    {
      id: 'apt-hist-mon-1',
      token: 'cita-hm1e',
      businessId: 'biz-demo',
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
      clientWhatsapp: '+55 11 99555 0199',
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
      businessId: 'biz-demo',
      businessSlug: 'negocio-demo',
      serviceId: 'srv-1',
      serviceIds: ['srv-1'],
      serviceName: 'Corte Autoral',
      serviceNames: ['Corte de Autor'],
      durationMin: 60,
      price: 45,
      dateISO: nineDaysAgo,
      time: '17:00',
      endTime: '18:00',
      clientName: 'Esteban Ríos',
      clientWhatsapp: '+55 11 99555 0140',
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

function createInitialLogs(): SystemLogEntry[] {
  return [
    {
      id: 'log-seed-1',
      category: 'business',
      severity: 'info',
      action: 'business_active',
      summary: 'Negocio Atelier Brava (negocio-demo) inicializado y operativo.',
      businessId: 'biz-demo',
      businessName: 'Atelier Brava',
      actor: 'Sistema',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    },
    {
      id: 'log-seed-2',
      category: 'booking',
      severity: 'info',
      action: 'booking_created',
      summary: 'Nueva cita confirmada para Mateo Valdivia (Corte de Autor + Barba).',
      businessId: 'biz-demo',
      businessName: 'Atelier Brava',
      actor: 'Cliente · Mateo Valdivia',
      createdAt: new Date(Date.now() - 1000 * 60 * 90).toISOString(),
    },
  ];
}

function parseLocationToRoute(pathname: string, search: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  if (clean === '/sistema') {
    return { screen: 'sistema' };
  }
  if (clean === '/crear' || clean === '/criar') {
    const inviteToken = params.get('invite') || undefined;
    const rawPlan = params.get('plan');
    const plan: BillingCycleId | undefined =
      rawPlan === 'monthly' ||
      rawPlan === 'quarterly' ||
      rawPlan === 'semiannual' ||
      rawPlan === 'annual'
        ? rawPlan
        : undefined;
    const skipIntro =
      params.get('directo') === '1' || params.get('direto') === '1' || undefined;
    return { screen: 'crear', inviteToken, plan, skipIntro };
  }
  if (clean === '/admin') {
    return { screen: 'admin' };
  }
  if (clean.startsWith('/admin/')) {
    const slug = decodeURIComponent(clean.slice(7)) || undefined;
    return { screen: 'admin', slug };
  }
  if (clean.startsWith('/b/')) {
    const slug = decodeURIComponent(clean.slice(3)) || 'negocio-demo';
    const rescheduleToken = params.get('reagendar') || undefined;
    const startInBooking = params.get('agendar') === '1' || undefined;
    return { screen: 'booking', slug, rescheduleToken, startInBooking };
  }
  if (clean.startsWith('/cita/')) {
    const token = decodeURIComponent(clean.slice(6)) || 'token-demo';
    return { screen: 'magic', token };
  }
  if (clean.startsWith('/pase/')) {
    const token = decodeURIComponent(clean.slice(6)) || 'token-demo';
    return { screen: 'magic', token };
  }
  const utmSource = params.get('utm_source') || undefined;
  return { screen: 'landing', utmSource };
}

function routeToUrl(route: AppRoute, language: AppLanguage = 'es'): string {
  switch (route.screen) {
    case 'landing':
      return route.utmSource
        ? `/?utm_source=${encodeURIComponent(route.utmSource)}`
        : '/';
    case 'sistema':
      return '/sistema';
    case 'crear': {
      const isPt = language === 'pt-BR';
      const qs = new URLSearchParams();
      if (route.inviteToken) qs.set('invite', route.inviteToken);
      if (route.plan) qs.set('plan', route.plan);
      if (route.skipIntro) qs.set(isPt ? 'direto' : 'directo', '1');
      const query = qs.toString();
      const basePath = isPt ? '/criar' : '/crear';
      return query ? `${basePath}?${query}` : basePath;
    }
    case 'admin':
      return route.slug ? `/admin/${encodeURIComponent(route.slug)}` : '/admin';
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
  clientEmail?: string;
  professionalName?: string;
  paymentStatus?: AppointmentPaymentStatus;
  paidAmount?: number;
  paymentMethod?: PaymentMethodId;
  status?: AppointmentStatus;
  receiptImage?: string;
  receiptVerification?: ReceiptVerificationResult;
  paymentGatewayRef?: string;
  isManual?: boolean;
  bookedBy?: BookingOrigin;
  ignoreHoldId?: string;
  reservedProducts?: ReservedProductItem[];
}

interface CreatePaymentHoldInput {
  services: ServiceItem[];
  dateISO: string;
  time: string;
  clientName: string;
  clientWhatsapp: string;
  clientEmail?: string;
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
  landingPage?: BusinessLandingConfig;
  automations?: BusinessAutomationConfig;
}

export interface CreateInviteInput {
  prospectName: string;
  prospectWhatsapp?: string;
  language: AppLanguage;
  expiresInHours: number;
  note?: string;
}

export interface InviteValidationResult {
  status: 'valid' | 'not_found' | 'used' | 'revoked' | 'expired';
  invite?: BusinessInvite;
}

export interface LogSystemEventInput {
  category: SystemLogCategory;
  severity?: SystemLogSeverity;
  action: string;
  summary: string;
  businessId?: string;
  businessName?: string;
  actor: string;
}

interface AppContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  t: ReturnType<typeof getTranslations>;
  route: AppRoute;
  notFoundSlug: string | null;
  currentPath: string;
  navigate: (nextRoute: AppRoute) => void;
  // Active business & scoped records
  business: BusinessConfig;
  appointments: Appointment[];
  paymentHolds: PaymentHold[];
  payouts: ProfessionalPayout[];
  // Global multi-business & Super Admin records
  businesses: BusinessConfig[];
  allAppointments: Appointment[];
  allPaymentHolds: PaymentHold[];
  allPayouts: ProfessionalPayout[];
  invites: BusinessInvite[];
  systemLogs: SystemLogEntry[];
  supportSession: SupportSession | null;
  // Server master passcode session token (strictly in React memory)
  systemToken: string | null;
  setSystemToken: (token: string | null) => void;
  // Offline / outage resilient sync queue
  pendingSyncCount: number;
  syncNotice: string | null;
  dismissSyncNotice: () => void;
  // Firebase cloud sync state
  firebaseUser: User | null;
  firebaseAuthReady: boolean;
  cloudSyncActive: boolean;
  cloudSyncBusy: boolean;
  cloudError: string | null;
  connectSuperAdminCloud: () => Promise<{ ok: boolean; error?: string }>;
  disconnectSuperAdminCloud: () => Promise<void>;
  syncLocalDataToCloud: () => Promise<{ ok: boolean; syncedCount: number; error?: string }>;
  // Auth & Panel Session
  adminUnlocked: boolean;
  setAdminUnlocked: (val: boolean) => void;
  panelSession: PanelSession | null;
  authenticatePanelOnServer: (slug: string, pin: string) => Promise<PanelSession | null>;
  setPanelSession: (session: PanelSession | null) => void;
  lastMagicToken: string;
  // Business mutations
  saveBusinessConfig: (
    config: BusinessConfig,
    inviteToken?: string,
    billingCycle?: BillingCycleId
  ) => BusinessConfig;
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
  updateClientNote: (clientKey: string, note: string) => void;
  updateProducts: (hasProducts: boolean, products: ProductItem[]) => void;
  recordCounterProductSale: (productId: string, quantity?: number) => boolean;
  addReservedProductToAppointment: (token: string, product: ProductItem, quantity?: number) => boolean;
  removeReservedProductFromAppointment: (token: string, productId: string) => void;
  // Scheduling & Payments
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
  settleAppointmentPayment: (input: {
    token: string;
    paymentMethod: PaymentMethodId;
    extraServices?: ServiceItem[];
    addedProducts?: Array<{ product: ProductItem; quantity: number }>;
    discountAmount?: number;
    tipAmount?: number;
    actorRole: 'owner' | 'professional';
    actorName: string;
  }) => Appointment | null;
  recordQuickWalkInSale: (input: {
    clientName: string;
    clientWhatsapp?: string;
    services: ServiceItem[];
    products?: Array<{ product: ProductItem; quantity: number }>;
    professionalName?: string;
    paymentMethod: PaymentMethodId;
    discountAmount?: number;
    tipAmount?: number;
    actorRole: 'owner' | 'professional';
    actorName: string;
  }) => Appointment;
  approvePendingPayment: (token: string, actorLabel?: string) => void;
  rejectPendingPayment: (token: string, actorLabel?: string) => void;
  markAppointmentNoShow: (token: string) => void;
  getAppointmentByToken: (token: string) => Appointment | undefined;
  // Commercial marketing, SaaS platform billing & Super Admin Command Console actions
  salesWhatsapp: string;
  setSalesWhatsapp: (phone: string) => void;
  selfServiceSignup: boolean;
  setSelfServiceSignup: (enabled: boolean) => void;
  platformBilling: PlatformBillingConfig;
  updatePlatformBilling: (next: Omit<PlatformBillingConfig, 'updatedAt'>) => void;
  subscriptionPayments: SubscriptionPaymentRecord[];
  submitSubscriptionPayment: (input: {
    businessId: string;
    billingCycle: BillingCycleId;
    language: AppLanguage;
    amount: number;
    currencyCode: 'USD' | 'BRL';
    method: SubscriptionPaymentMethod;
    referenceNote?: string;
    receiptImage?: string;
  }) => SubscriptionPaymentRecord | null;
  completeVerifiedStripeSubscription: (input: {
    businessId: string;
    billingCycle: BillingCycleId;
    language: AppLanguage;
    amount: number;
    currencyCode: 'USD' | 'BRL';
    stripeSessionId: string;
    gatewayRef: string;
  }) => SubscriptionPaymentRecord | null;
  approveSubscriptionPayment: (paymentId: string) => void;
  rejectSubscriptionPayment: (paymentId: string) => void;
  updateBusinessSubscription: (
    businessId: string,
    status: SubscriptionStatus,
    billingCycle?: BillingCycleId
  ) => void;
  logSystemEvent: (input: LogSystemEventInput) => SystemLogEntry;
  createBusinessInvite: (input: CreateInviteInput) => BusinessInvite;
  revokeBusinessInvite: (token: string) => void;
  validateInviteToken: (token?: string) => Promise<InviteValidationResult>;
  enterSupportMode: (businessId: string) => void;
  exitSupportMode: () => void;
  resetBusinessOwnerPin: (businessId: string, customPin?: string) => string | null;
  resetProfessionalPin: (businessId: string, professionalId: string, customPin?: string) => string | null;
  toggleBusinessSuspension: (businessId: string, suspend: boolean, reason?: string) => void;
  deleteBusinessPermanently: (
    businessId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  forceReleaseAppointment: (token: string, reason?: string) => void;
  forceReleasePaymentHold: (holdId: string) => void;
  exportBusinessBackupJson: (businessId?: string) => string;
}

const AppContext = createContext<AppContextValue | null>(null);

function resolveInitialLanguage(): AppLanguage {
  if (typeof window !== 'undefined') {
    const queryLang = new URLSearchParams(window.location.search).get('lang');
    if (queryLang === 'es' || queryLang === 'pt-BR') return queryLang;
    if (queryLang === 'pt') return 'pt-BR';
    try {
      const saved = window.localStorage.getItem('turno_lang_v1');
      if (saved === 'es' || saved === 'pt-BR') return saved;
    } catch {
      // ignore storage access errors
    }
    const browserLangs = [
      ...(Array.isArray(window.navigator?.languages) ? window.navigator.languages : []),
      window.navigator?.language,
    ]
      .filter((l): l is string => typeof l === 'string' && l.length > 0)
      .map((l) => l.toLowerCase());
    for (const bl of browserLangs) {
      if (bl.startsWith('es')) return 'es';
      if (bl.startsWith('pt')) return 'pt-BR';
    }
  }
  const envDefault = (import.meta.env.VITE_DEFAULT_LANGUAGE as string | undefined)?.trim();
  if (envDefault === 'es' || envDefault === 'pt-BR') return envDefault;
  return 'pt-BR';
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(resolveInitialLanguage);
  const [route, setRoute] = useState<AppRoute>(() =>
    parseLocationToRoute(window.location.pathname, window.location.search)
  );

  // Multi-business global state persisted in localStorage + synced to Firestore when connected
  const [businesses, setBusinesses] = useState<BusinessConfig[]>(() => {
    const saved = readStorage<BusinessConfig[]>(STORAGE_KEYS.businesses, []);
    if (Array.isArray(saved) && saved.length > 0) return saved;
    return [INITIAL_BUSINESS];
  });
  const [activeBusinessId, setActiveBusinessId] = useState<string>(() => {
    const initialRoute = parseLocationToRoute(window.location.pathname, window.location.search);
    const saved = readStorage<BusinessConfig[]>(STORAGE_KEYS.businesses, []);
    const list = Array.isArray(saved) && saved.length > 0 ? saved : [INITIAL_BUSINESS];
    if ((initialRoute.screen === 'booking' || initialRoute.screen === 'admin') && initialRoute.slug) {
      const matched = list.find((b) => b.slug === initialRoute.slug);
      if (matched) return matched.id;
    }
    return list[0]?.id ?? INITIAL_BUSINESS.id;
  });

  const [allAppointments, setAllAppointments] = useState<Appointment[]>(() => {
    const saved = readStorage<Appointment[]>(STORAGE_KEYS.appointments, []);
    if (Array.isArray(saved) && saved.length > 0) return saved;
    return createInitialAppointments();
  });
  const [allPaymentHolds, setAllPaymentHolds] = useState<PaymentHold[]>(() => {
    const saved = readStorage<PaymentHold[]>(STORAGE_KEYS.holds, []);
    const now = Date.now();
    return Array.isArray(saved) ? saved.filter((h) => isHoldActive(h, now)) : [];
  });
  const [allPayouts, setAllPayouts] = useState<ProfessionalPayout[]>(() => {
    const saved = readStorage<ProfessionalPayout[]>(STORAGE_KEYS.payouts, []);
    return Array.isArray(saved) ? saved : [];
  });
  const [invites, setInvites] = useState<BusinessInvite[]>(() => {
    const saved = readStorage<BusinessInvite[]>(STORAGE_KEYS.invites, []);
    return Array.isArray(saved) ? saved : [];
  });
  const [systemLogs, setSystemLogs] = useState<SystemLogEntry[]>(() => {
    const saved = readStorage<SystemLogEntry[]>(STORAGE_KEYS.logs, []);
    if (Array.isArray(saved) && saved.length > 0) return saved;
    return createInitialLogs();
  });

  const [panelSession, setPanelSessionState] = useState<PanelSession | null>(() => {
    try {
      const raw = window.sessionStorage.getItem('turno_panel_session_v1');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { slug?: string; session?: PanelSession };
      if (!parsed?.session || !parsed.slug) return null;
      const initialRoute = parseLocationToRoute(window.location.pathname, window.location.search);
      if (initialRoute.screen === 'admin' && (!initialRoute.slug || initialRoute.slug === parsed.slug)) {
        return parsed.session;
      }
      return null;
    } catch {
      return null;
    }
  });
  const [notFoundSlug, setNotFoundSlug] = useState<string | null>(null);
  const [supportSession, setSupportSession] = useState<SupportSession | null>(null);
  const [syncQueue, setSyncQueue] = useState<PendingSyncTask[]>(() => {
    const saved = readStorage<PendingSyncTask[]>(STORAGE_KEYS.syncQueue, []);
    return Array.isArray(saved) ? saved : [];
  });
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const flushingQueueRef = useRef(false);

  const dismissSyncNotice = useCallback(() => setSyncNotice(null), []);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.syncQueue, syncQueue);
  }, [syncQueue]);

  const enqueueSyncTask = useCallback((task: Omit<PendingSyncTask, 'id' | 'createdAt'>) => {
    setSyncQueue((prev) => {
      const next: PendingSyncTask = {
        ...task,
        id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      return [...prev, next].slice(-100);
    });
  }, []);

  const flushSyncQueue = useCallback(async () => {
    if (flushingQueueRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const current = readStorage<PendingSyncTask[]>(STORAGE_KEYS.syncQueue, []);
    if (!Array.isArray(current) || current.length === 0) return;

    flushingQueueRef.current = true;
    try {
      const remaining: PendingSyncTask[] = [];
      let blockedByOutage = false;

      for (const task of current) {
        if (blockedByOutage) {
          remaining.push(task);
          continue;
        }
        try {
          const res = await fetch(task.url, {
            method: task.method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(task.body),
          });
          if (res.ok) {
            continue; // synced!
          }
          if (res.status === 409) {
            // Slot was already claimed by another client while offline; roll back local optimistic lock
            if (task.appointmentToken) {
              setAllAppointments((prev) => prev.filter((a) => a.token !== task.appointmentToken));
            }
            if (task.holdId) {
              setAllPaymentHolds((prev) => prev.filter((h) => h.id !== task.holdId));
            }
            setSyncNotice(
              language === 'pt-BR'
                ? 'Um horário na fila já havia sido reservado por outro cliente e foi liberado.'
                : 'Un horario en cola ya había sido reservado por otro cliente y fue liberado.'
            );
            continue;
          }
          if (res.status >= 500) {
            blockedByOutage = true;
            remaining.push(task);
            continue;
          }
          // 4xx non-conflict: drop invalid task
        } catch {
          blockedByOutage = true;
          remaining.push(task);
        }
      }

      setSyncQueue(remaining);
    } finally {
      flushingQueueRef.current = false;
    }
  }, [language]);

  useEffect(() => {
    void flushSyncQueue();
    const onOnline = () => {
      void flushSyncQueue();
    };
    window.addEventListener('online', onOnline);
    const intervalId = window.setInterval(() => {
      void flushSyncQueue();
    }, 12_000);
    return () => {
      window.removeEventListener('online', onOnline);
      window.clearInterval(intervalId);
    };
  }, [flushSyncQueue]);
  // Super Admin session token is kept per-tab in sessionStorage so a page reload does not log the owner out.
  // The server still validates signature, 8h expiry and revocation on every call.
  const [systemToken, setSystemTokenState] = useState<string | null>(() => {
    try {
      return window.sessionStorage.getItem('turno_system_token_v1');
    } catch {
      return null;
    }
  });
  const setSystemToken = useCallback((token: string | null) => {
    setSystemTokenState(token);
    try {
      if (token) window.sessionStorage.setItem('turno_system_token_v1', token);
      else window.sessionStorage.removeItem('turno_system_token_v1');
    } catch {
      // ignore storage errors
    }
  }, []);
  const [salesWhatsapp, setSalesWhatsappState] = useState<string>(() => {
    const saved = readStorage<string>(STORAGE_KEYS.salesWhatsapp, '+55 95 98406-1647');
    if (!saved || saved.replace(/\D/g, '') === '13055550148') {
      return '+55 95 98406-1647';
    }
    return saved;
  });
  const [selfServiceSignup, setSelfServiceSignupState] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.selfServiceSignup, true)
  );
  const [platformBilling, setPlatformBillingState] = useState<PlatformBillingConfig>(() => {
    const saved = readStorage<PlatformBillingConfig | null>(STORAGE_KEYS.platformBilling, null);
    if (!saved) return DEFAULT_PLATFORM_BILLING;
    const migratedUsd =
      saved.monthlyPriceUsd === 29 ? BASE_MONTHLY_PRICE.es.amount : saved.monthlyPriceUsd;
    return {
      ...DEFAULT_PLATFORM_BILLING,
      ...saved,
      monthlyPriceUsd: migratedUsd ?? DEFAULT_PLATFORM_BILLING.monthlyPriceUsd,
      stripeLinksEs: { ...DEFAULT_PLATFORM_BILLING.stripeLinksEs, ...(saved.stripeLinksEs ?? {}) },
      stripeLinksPt: { ...DEFAULT_PLATFORM_BILLING.stripeLinksPt, ...(saved.stripeLinksPt ?? {}) },
      bankEs: { ...DEFAULT_PLATFORM_BILLING.bankEs, ...(saved.bankEs ?? {}) },
      pixPt: { ...DEFAULT_PLATFORM_BILLING.pixPt, ...(saved.pixPt ?? {}) },
    };
  });
  const [subscriptionPayments, setSubscriptionPayments] = useState<SubscriptionPaymentRecord[]>(() => {
    const saved = readStorage<SubscriptionPaymentRecord[]>(STORAGE_KEYS.subscriptionPayments, []);
    return Array.isArray(saved) ? saved : [];
  });

  const setSalesWhatsapp = useCallback((phone: string) => {
    const clean = phone.trim();
    setSalesWhatsappState(clean);
    writeStorage(STORAGE_KEYS.salesWhatsapp, clean);
  }, []);

  const setSelfServiceSignup = useCallback((enabled: boolean) => {
    setSelfServiceSignupState(enabled);
    writeStorage(STORAGE_KEYS.selfServiceSignup, enabled);
  }, []);

  // Firebase Auth & Cloud Sync state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const [cloudSyncBusy, setCloudSyncBusy] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const cloudSyncActive = firebaseAuthReady && isSuperAdminUser(firebaseUser);

  const setPanelSession = useCallback(
    (next: PanelSession | null | ((prev: PanelSession | null) => PanelSession | null)) => {
      setPanelSessionState((prev) => {
        const resolved = typeof next === 'function' ? next(prev) : next;
        try {
          if (resolved) {
            const currentRoute = parseLocationToRoute(window.location.pathname, window.location.search);
            const targetSlug =
              (currentRoute.screen === 'admin' && currentRoute.slug) ||
              (route.screen === 'admin' && route.slug) ||
              'negocio-demo';
            window.sessionStorage.setItem(
              'turno_panel_session_v1',
              JSON.stringify({ slug: targetSlug, session: resolved })
            );
          } else {
            window.sessionStorage.removeItem('turno_panel_session_v1');
          }
        } catch {
          // Ignore storage quota errors
        }
        return resolved;
      });
    },
    [route]
  );

  const adminUnlocked = panelSession !== null;
  const setAdminUnlocked = (val: boolean) => {
    setPanelSession(val ? { role: 'owner' } : null);
  };

  // Persist local copies whenever state updates
  useEffect(() => {
    writeStorage(STORAGE_KEYS.businesses, businesses);
  }, [businesses]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.appointments, allAppointments);
  }, [allAppointments]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.holds, allPaymentHolds);
  }, [allPaymentHolds]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.payouts, allPayouts);
  }, [allPayouts]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.invites, invites);
  }, [invites]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.logs, systemLogs.slice(0, 300));
  }, [systemLogs]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.platformBilling, platformBilling);
  }, [platformBilling]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.subscriptionPayments, subscriptionPayments.slice(0, 150));
  }, [subscriptionPayments]);

  // Startup Firestore connectivity probe + public platform billing fetch + Firebase Auth listener
  useEffect(() => {
    void testFirestoreConnection();
    void fetchPlatformBillingConfigFromCloud().then((remote) => {
      if (!remote) return;
      setPlatformBillingState((prev) => ({
        ...prev,
        ...remote,
        stripeLinksEs: { ...prev.stripeLinksEs, ...(remote.stripeLinksEs ?? {}) },
        stripeLinksPt: { ...prev.stripeLinksPt, ...(remote.stripeLinksPt ?? {}) },
        bankEs: { ...prev.bankEs, ...(remote.bankEs ?? {}) },
        pixPt: { ...prev.pixPt, ...(remote.pixPt ?? {}) },
      }));
    });
    setFirebaseAuthReady(true);
  }, []);

  // Subscribe to live multi-business Firestore collections when Super Admin is signed in
  useEffect(() => {
    if (!cloudSyncActive) return;
    setCloudError(null);
    const unsub = subscribeSuperAdminCollections({
      onBusinesses: (cloudBiz) => {
        setBusinesses((prev) => {
          const demo = prev.find((b) => b.id === 'biz-demo');
          const byId = new Map<string, BusinessConfig>();
          if (demo) byId.set(demo.id, demo);
          for (const b of cloudBiz) byId.set(b.id, b);
          return Array.from(byId.values());
        });
      },
      onInvites: (cloudInvites) => {
        if (cloudInvites.length > 0) {
          setInvites((prev) => {
            const byToken = new Map<string, BusinessInvite>();
            for (const inv of prev) byToken.set(inv.token, inv);
            for (const inv of cloudInvites) byToken.set(inv.token, inv);
            return Array.from(byToken.values()).sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
          });
        }
      },
      onAppointments: (cloudApts) => {
        if (cloudApts.length > 0) {
          setAllAppointments((prev) => {
            const byToken = new Map<string, Appointment>();
            for (const a of prev) byToken.set(a.token, a);
            for (const a of cloudApts) byToken.set(a.token, a);
            return Array.from(byToken.values()).sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
          });
        }
      },
      onHolds: (cloudHolds) => {
        const now = Date.now();
        setAllPaymentHolds(cloudHolds.filter((h) => isHoldActive(h, now)));
      },
      onLogs: (cloudLogs) => {
        if (cloudLogs.length > 0) {
          setSystemLogs((prev) => {
            const byId = new Map<string, SystemLogEntry>();
            for (const l of prev) byId.set(l.id, l);
            for (const l of cloudLogs) byId.set(l.id, l);
            return Array.from(byId.values())
              .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
              .slice(0, 300);
          });
        }
      },
      onPayouts: (cloudPayouts) => {
        if (cloudPayouts.length > 0) {
          setAllPayouts((prev) => {
            const byId = new Map<string, ProfessionalPayout>();
            for (const p of prev) byId.set(p.id, p);
            for (const p of cloudPayouts) byId.set(p.id, p);
            return Array.from(byId.values()).sort(
              (a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime()
            );
          });
        }
      },
      onPlatformBilling: (remote) => {
        if (remote) {
          setPlatformBillingState((prev) => ({
            ...prev,
            ...remote,
            stripeLinksEs: { ...prev.stripeLinksEs, ...(remote.stripeLinksEs ?? {}) },
            stripeLinksPt: { ...prev.stripeLinksPt, ...(remote.stripeLinksPt ?? {}) },
            bankEs: { ...prev.bankEs, ...(remote.bankEs ?? {}) },
            pixPt: { ...prev.pixPt, ...(remote.pixPt ?? {}) },
          }));
        }
      },
      onSubscriptionPayments: (cloudPayments) => {
        if (cloudPayments.length > 0) {
          setSubscriptionPayments((prev) => {
            const byId = new Map<string, SubscriptionPaymentRecord>();
            for (const p of prev) byId.set(p.id, p);
            for (const p of cloudPayments) byId.set(p.id, p);
            return Array.from(byId.values()).sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
          });
        }
      },
    });
    return () => unsub();
  }, [cloudSyncActive]);

  // Active business & scoped records
  const business = useMemo<BusinessConfig>(() => {
    return businesses.find((b) => b.id === activeBusinessId) ?? businesses[0] ?? INITIAL_BUSINESS;
  }, [businesses, activeBusinessId]);

  const setBusiness = useCallback(
    (updater: BusinessConfig | ((prev: BusinessConfig) => BusinessConfig)) => {
      setBusinesses((prevList) => {
        const idx = prevList.findIndex((b) => b.id === activeBusinessId);
        const targetIdx = idx >= 0 ? idx : 0;
        const current = prevList[targetIdx] ?? INITIAL_BUSINESS;
        const nextRaw = typeof updater === 'function' ? updater(current) : updater;
        const next: BusinessConfig = { ...nextRaw, updatedAt: new Date().toISOString() };
        // The server authorizes this write with the PIN it currently stores.
        // If the owner changes the PIN, authorize with the previous PIN and send the new one in business.pin.
        const authPin = next.pin !== current.pin ? current.pin : next.pin;
        const copy = [...prevList];
        copy[targetIdx] = next;
        void saveBusinessToCloud(next).catch(() => {});
        if (next.id !== 'biz-demo') {
          void fetch(`/api/public/businesses/${encodeURIComponent(next.slug)}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              ...(systemToken ? { Authorization: `Bearer ${systemToken}` } : {}),
            },
            body: JSON.stringify({ pin: authPin, business: next }),
          }).catch(() => {});
        }
        return copy;
      });
    },
    [activeBusinessId, systemToken]
  );

  const appointments = useMemo(
    () =>
      allAppointments.filter(
        (apt) => apt.businessId === business.id || apt.businessSlug === business.slug
      ),
    [allAppointments, business.id, business.slug]
  );

  const paymentHolds = useMemo(
    () =>
      allPaymentHolds.filter(
        (h) => h.businessId === business.id || h.businessSlug === business.slug
      ),
    [allPaymentHolds, business.id, business.slug]
  );

  const payouts = useMemo(
    () =>
      allPayouts.filter(
        (p) => !p.businessId || p.businessId === business.id
      ),
    [allPayouts, business.id]
  );

  // Sync activeBusinessId whenever route points to a specific slug or magic appointment
  useEffect(() => {
    if ((route.screen === 'booking' || route.screen === 'admin') && route.slug) {
      const matched = businesses.find((b) => b.slug === route.slug);
      if (matched && matched.id !== activeBusinessId) {
        setActiveBusinessId(matched.id);
      }
    } else if (route.screen === 'magic' && route.token) {
      const apt = allAppointments.find((a) => a.token === route.token);
      if (apt) {
        const matched = businesses.find(
          (b) => b.id === apt.businessId || b.slug === apt.businessSlug
        );
        if (matched && matched.id !== activeBusinessId) {
          setActiveBusinessId(matched.id);
        }
      }
    }
  }, [route, businesses, allAppointments, activeBusinessId]);

  // Automatically release expired payment checkout holds every 5 seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setAllPaymentHolds((prev) => {
        const active = prev.filter((h) => isHoldActive(h, now));
        return active.length === prev.length ? prev : active;
      });
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const [lastMagicToken, setLastMagicToken] = useState('token-demo');
  const [allNotifications, setAllNotifications] = useState<AdminNotification[]>(() => {
    const stored = readStorage<AdminNotification[]>(STORAGE_KEYS.notifications, []);
    if (!Array.isArray(stored)) return [];
    // Keep only valid per-business notifications and strip any legacy fake seed items
    return stored.filter(
      (n) =>
        Boolean(n && typeof n.id === 'string' && typeof n.businessId === 'string') &&
        !n.id.startsWith('notif-seed-')
    );
  });
  const [latestLiveAlert, setLatestLiveAlert] = useState<AdminNotification | null>(null);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.notifications, allNotifications);
  }, [allNotifications]);

  // Dismiss floating live alert banner when switching to another business
  useEffect(() => {
    setLatestLiveAlert((curr) => (curr && curr.businessId !== business.id ? null : curr));
  }, [business.id]);

  const notifications = useMemo(
    () => allNotifications.filter((n) => n.businessId === business.id),
    [allNotifications, business.id]
  );

  const notificationSettings = useMemo<NotificationSettings>(
    () => business.notifications ?? DEFAULT_NOTIFICATION_SETTINGS,
    [business.notifications]
  );

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const recordSeenAppointment = useCallback(
    (businessId: string | undefined, apt: Pick<Appointment, 'token' | 'status' | 'dateISO' | 'time'>) => {
      if (!businessId || !apt.token || apt.token.startsWith('slot-')) return;
      const seenMap = readStorage<SeenAppointmentsByBusiness>(STORAGE_KEYS.seenAppointments, {});
      const bizMap = seenMap[businessId] ?? {};
      bizMap[apt.token] = {
        status: apt.status,
        dateISO: apt.dateISO,
        time: apt.time,
      };
      seenMap[businessId] = bizMap;
      writeStorage(STORAGE_KEYS.seenAppointments, seenMap);
    },
    []
  );

  const logSystemEvent = useCallback((input: LogSystemEventInput): SystemLogEntry => {
    const entry: SystemLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: input.category,
      severity: input.severity ?? 'info',
      action: input.action,
      summary: input.summary.slice(0, 480),
      businessId: input.businessId,
      businessName: input.businessName,
      actor: input.actor.slice(0, 120),
      createdAt: new Date().toISOString(),
    };
    setSystemLogs((prev) => [entry, ...prev].slice(0, 300));
    void appendSystemLogToCloud(entry).catch(() => {});
    return entry;
  }, []);

  const connectSuperAdminCloud = useCallback(async () => {
    setCloudSyncBusy(true);
    setCloudError(null);
    try {
      const user = await signInSuperAdminWithGoogle();
      if (!isSuperAdminUser(user)) {
        await signOutFirebaseUser();
        const msg = `La cuenta ${user.email || ''} no está autorizada como administrador del sistema.`;
        setCloudError(msg);
        return { ok: false, error: msg };
      }
      logSystemEvent({
        category: 'support',
        severity: 'info',
        action: 'cloud_connected',
        summary: `Conexión Firebase activada con ${user.email}.`,
        actor: 'Super Admin',
      });
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.';
      setCloudError(msg);
      return { ok: false, error: msg };
    } finally {
      setCloudSyncBusy(false);
    }
  }, [logSystemEvent]);

  const disconnectSuperAdminCloud = useCallback(async () => {
    setCloudSyncBusy(true);
    try {
      await signOutFirebaseUser();
    } finally {
      setCloudSyncBusy(false);
    }
  }, []);

  const syncLocalDataToCloud = useCallback(async () => {
    if (!isSuperAdminUser(auth.currentUser)) {
      return { ok: false, syncedCount: 0, error: 'Conecta primero tu cuenta Google autorizada.' };
    }
    setCloudSyncBusy(true);
    setCloudError(null);
    let syncedCount = 0;
    try {
      for (const biz of businesses) {
        await saveBusinessToCloud(biz);
        syncedCount += 1;
      }
      for (const inv of invites) {
        await saveInviteToCloud(inv);
        syncedCount += 1;
      }
      for (const apt of allAppointments.slice(0, 80)) {
        await saveAppointmentToCloud(apt);
        syncedCount += 1;
      }
      for (const hold of allPaymentHolds) {
        await savePaymentHoldToCloud(hold);
        syncedCount += 1;
      }
      for (const log of systemLogs.slice(0, 50)) {
        await appendSystemLogToCloud(log);
        syncedCount += 1;
      }
      for (const p of allPayouts.slice(0, 50)) {
        await savePayoutToCloud(p);
        syncedCount += 1;
      }
      await savePlatformBillingConfigToCloud(platformBilling);
      syncedCount += 1;
      for (const sp of subscriptionPayments.slice(0, 60)) {
        await saveSubscriptionPaymentToCloud(sp);
        syncedCount += 1;
      }
      logSystemEvent({
        category: 'support',
        severity: 'info',
        action: 'cloud_sync_push',
        summary: `Respaldo local sincronizado a Firebase (${syncedCount} registros).`,
        actor: 'Super Admin',
      });
      return { ok: true, syncedCount };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error sincronizando datos a Firebase.';
      setCloudError(msg);
      return { ok: false, syncedCount, error: msg };
    } finally {
      setCloudSyncBusy(false);
    }
  }, [
    businesses,
    invites,
    allAppointments,
    allPaymentHolds,
    systemLogs,
    allPayouts,
    platformBilling,
    subscriptionPayments,
    logSystemEvent,
  ]);

  const setLanguage = (nextLang: AppLanguage) => {
    if (nextLang === language) return;
    setLanguageState(nextLang);
    try {
      window.localStorage.setItem('turno_lang_v1', nextLang);
    } catch {
      // ignore storage errors
    }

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
        const baseMethods = currBiz.payment.acceptedMethods;
        const nextMethods: PaymentMethodId[] =
          nextLang === 'pt-BR'
            ? baseMethods.includes('pix')
              ? baseMethods
              : ['pix', ...baseMethods]
            : baseMethods.filter((m) => m !== 'pix');
        return {
          ...currBiz,
          language: nextLang,
          timezone: nextLang === 'pt-BR' ? 'America/Sao_Paulo' : 'America/New_York',
          services: updatedServices,
          payment: {
            ...currBiz.payment,
            fixedAmount: nextLang === 'pt-BR' ? 40 : 20,
            acceptedMethods: nextMethods.length > 0 ? nextMethods : ['card', 'transfer'],
            bankDetails:
              nextLang === 'pt-BR'
                ? {
                    bankName: 'Pix / Nubank',
                    accountHolder: 'Atelier Brava LTDA',
                    accountIdentifier: 'pix@atelierbrava.com.br',
                    instructions: 'Coloque seu nome na descrição do Pix.',
                  }
                : {
                    bankName: 'Zelle / Transferencia Bancaria',
                    accountHolder: 'Atelier Brava LLC',
                    accountIdentifier: 'pagos@atelierbrava.com · Cuenta 0121-8000-4592',
                    instructions: 'Incluye tu nombre en el concepto.',
                  },
          },
        };
      });

      setAllAppointments((currApts) =>
        currApts.map((apt) => {
          if (apt.businessSlug !== business.slug) return apt;
          const matchedSum = apt.serviceIds.reduce((sum, sid) => sum + (priceById[sid] ?? 0), 0);
          if (matchedSum <= 0) return apt;
          const nextPaid =
            apt.paymentStatus === 'deposit_paid'
              ? Math.round((matchedSum * business.payment.percentAmount) / 100)
              : apt.paidAmount;
          const nextMethod =
            nextLang !== 'pt-BR' && apt.paymentMethod === 'pix' ? 'transfer' : apt.paymentMethod;
          return { ...apt, price: matchedSum, paidAmount: nextPaid, paymentMethod: nextMethod };
        })
      );
    }
  };

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  // Multi-device cloud hydration for public booking (/b/:slug), owner panel (/admin/:slug), and Magic Pass (/cita/:token)
  useEffect(() => {
    let cancelled = false;
    if ((route.screen === 'booking' || route.screen === 'admin') && route.slug) {
      const targetSlug = route.slug;
      const alreadyLoaded = businesses.some((b) => b.slug === targetSlug);
      if (!alreadyLoaded) {
        void (async () => {
          let remoteBiz: BusinessConfig | null = null;
          let occupiedSlots: Array<{
            id: string;
            dateISO: string;
            time: string;
            endTime: string;
            professionalName?: string;
            status: AppointmentStatus;
          }> = [];
          let activeHolds: PaymentHold[] = [];
          try {
            const res = await fetch(`/api/public/businesses/${encodeURIComponent(targetSlug)}`);
            if (res.ok) {
              const data = (await res.json()) as {
                business?: BusinessConfig;
                occupiedSlots?: typeof occupiedSlots;
                activeHolds?: PaymentHold[];
              };
              if (data.business) remoteBiz = data.business;
              if (Array.isArray(data.occupiedSlots)) occupiedSlots = data.occupiedSlots;
              if (Array.isArray(data.activeHolds)) activeHolds = data.activeHolds;
            } else if (res.status === 404 && !cancelled) {
              setNotFoundSlug(targetSlug);
              return;
            }
          } catch {
            // fallback to Firestore
          }
          if (!remoteBiz) {
            remoteBiz = await fetchPublicBusinessBySlugFromCloud(targetSlug);
          }
          if (cancelled || !remoteBiz) {
            if (!cancelled) setNotFoundSlug(targetSlug);
            return;
          }
          setNotFoundSlug((prev) => (prev === targetSlug ? null : prev));
          setBusinesses((prev) =>
            prev.some((b) => b.slug === remoteBiz!.slug) ? prev : [...prev, remoteBiz!]
          );
          setActiveBusinessId(remoteBiz.id);
          if (activeHolds.length > 0) {
            setAllPaymentHolds((prev) => {
              const now = Date.now();
              const existingIds = new Set(prev.map((h) => h.id));
              const additions = activeHolds.filter((h) => !existingIds.has(h.id) && isHoldActive(h, now));
              return additions.length > 0 ? [...prev.filter((h) => isHoldActive(h, now)), ...additions] : prev;
            });
          }
          if (occupiedSlots.length > 0) {
            setAllAppointments((prev) => {
              const existingIds = new Set(prev.map((a) => a.id));
              const additions: Appointment[] = occupiedSlots
                .filter((s) => !existingIds.has(s.id))
                .map((s) => ({
                  id: s.id,
                  token: `slot-${s.id}`,
                  businessId: remoteBiz!.id,
                  businessSlug: remoteBiz!.slug,
                  serviceId: '',
                  serviceIds: [],
                  serviceName: 'Reservado',
                  serviceNames: [],
                  durationMin: 30,
                  price: 0,
                  paymentStatus: 'none',
                  professionalName: s.professionalName,
                  dateISO: s.dateISO,
                  time: s.time,
                  endTime: s.endTime,
                  clientName: 'Cliente',
                  clientWhatsapp: '',
                  status: s.status,
                  createdAt: new Date().toISOString(),
                }));
              return additions.length > 0 ? [...prev, ...additions] : prev;
            });
          }
        })();
      }
    } else if (route.screen === 'magic' && route.token) {
      const targetToken = route.token;
      const alreadyLoaded = allAppointments.some((a) => a.token === targetToken);
      if (!alreadyLoaded) {
        void (async () => {
          let remoteApt: Appointment | null = null;
          let remoteBiz: BusinessConfig | null = null;
          try {
            const res = await fetch(`/api/public/appointments/${encodeURIComponent(targetToken)}`);
            if (res.ok) {
              const data = (await res.json()) as {
                appointment?: Appointment;
                business?: BusinessConfig | null;
              };
              if (data.appointment) remoteApt = data.appointment;
              if (data.business) remoteBiz = data.business;
            }
          } catch {
            // fallback to Firestore
          }
          if (!remoteApt) {
            remoteApt = await fetchAppointmentByTokenFromCloud(targetToken);
          }
          if (cancelled || !remoteApt) return;
          setAllAppointments((prev) =>
            prev.some((a) => a.token === remoteApt!.token) ? prev : [...prev, remoteApt!]
          );
          if (!remoteBiz && remoteApt.businessSlug) {
            remoteBiz = await fetchPublicBusinessBySlugFromCloud(remoteApt.businessSlug);
          }
          if (!cancelled && remoteBiz && !businesses.some((b) => b.slug === remoteBiz!.slug)) {
            setBusinesses((prev) =>
              prev.some((b) => b.slug === remoteBiz!.slug) ? prev : [...prev, remoteBiz!]
            );
            setActiveBusinessId(remoteBiz.id);
          }
        })();
      }
    }
    return () => {
      cancelled = true;
    };
  }, [route, businesses, allAppointments]);

  // Silent live refresh of occupied slots & active holds every 45s (and on tab focus) on public booking pages
  useEffect(() => {
    if (
      route.screen !== 'booking' ||
      !route.slug ||
      route.slug === 'negocio-demo' ||
      notFoundSlug === route.slug
    ) {
      return;
    }
    const targetSlug = route.slug;
    let cancelled = false;

    const refreshLiveAvailability = async () => {
      if (cancelled || document.visibilityState === 'hidden') return;
      try {
        const res = await fetch(`/api/public/businesses/${encodeURIComponent(targetSlug)}`);
        if (res.status === 404) {
          if (!cancelled) setNotFoundSlug(targetSlug);
          return;
        }
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          business?: BusinessConfig;
          occupiedSlots?: Array<{
            id: string;
            dateISO: string;
            time: string;
            endTime: string;
            professionalName?: string;
            status: AppointmentStatus;
          }>;
          activeHolds?: PaymentHold[];
        };
        if (cancelled) return;

        if (data.business) {
          const remoteBiz = data.business;
          setBusinesses((prev) => {
            const exists = prev.some((b) => b.slug === remoteBiz.slug);
            if (!exists) return [...prev, remoteBiz];
            return prev.map((b) => {
              if (b.slug !== remoteBiz.slug) return b;
              const mergedProfessionals = (remoteBiz.professionals || []).map((rp) => {
                const localPro = b.professionals?.find((lp) => lp.id === rp.id);
                return localPro?.pin && !rp.pin ? { ...rp, pin: localPro.pin } : rp;
              });
              return {
                ...b,
                ...remoteBiz,
                pin: remoteBiz.pin || b.pin,
                professionals: mergedProfessionals,
              };
            });
          });
        }

        if (Array.isArray(data.occupiedSlots) && data.business) {
          const remoteBiz = data.business;
          const serverSlots = data.occupiedSlots;
          setAllAppointments((prev) => {
            // Keep all real appointments (and other businesses), replace stale slot-* placeholders for this slug
            const kept = prev.filter(
              (a) => !(a.businessSlug === remoteBiz.slug && a.token.startsWith('slot-'))
            );
            const keptIds = new Set(kept.map((a) => a.id));
            const additions: Appointment[] = serverSlots
              .filter((s) => !keptIds.has(s.id))
              .map((s) => ({
                id: s.id,
                token: `slot-${s.id}`,
                businessId: remoteBiz.id,
                businessSlug: remoteBiz.slug,
                serviceId: '',
                serviceIds: [],
                serviceName: 'Reservado',
                serviceNames: [],
                durationMin: 30,
                price: 0,
                paymentStatus: 'none',
                professionalName: s.professionalName,
                dateISO: s.dateISO,
                time: s.time,
                endTime: s.endTime,
                clientName: 'Cliente',
                clientWhatsapp: '',
                status: s.status,
                createdAt: new Date().toISOString(),
              }));
            return [...kept, ...additions];
          });
        }

        if (Array.isArray(data.activeHolds)) {
          const remoteHolds = data.activeHolds;
          setAllPaymentHolds((prev) => {
            const now = Date.now();
            const activeLocal = prev.filter((h) => isHoldActive(h, now));
            const byId = new Map(activeLocal.map((h) => [h.id, h]));
            for (const h of remoteHolds) {
              if (isHoldActive(h, now) && !byId.has(h.id)) {
                byId.set(h.id, h);
              }
            }
            return Array.from(byId.values());
          });
        }
      } catch {
        // Silent background refresh — ignore transient network hiccups
      }
    };

    void refreshLiveAvailability();

    const intervalId = window.setInterval(() => {
      void refreshLiveAvailability();
    }, 45_000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshLiveAvailability();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [route]);

  // Hydrate Super Admin console (/sistema) with all businesses, appointments & logs stored on the VPS
  useEffect(() => {
    if (!systemToken) return;
    let cancelled = false;
    void fetch('/api/system/tenants', {
      headers: { Authorization: `Bearer ${systemToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: {
        businesses?: BusinessConfig[];
        appointments?: Appointment[];
        logs?: SystemLogEntry[];
      } | null) => {
        if (cancelled || !data) return;
        if (Array.isArray(data.businesses) && data.businesses.length > 0) {
          setBusinesses((prev) => {
            const byId = new Map(prev.map((b) => [b.id, b]));
            for (const b of data.businesses!) {
              byId.set(b.id, b);
            }
            return Array.from(byId.values());
          });
        }
        if (Array.isArray(data.appointments) && data.appointments.length > 0) {
          setAllAppointments((prev) => {
            const byToken = new Map(prev.map((a) => [a.token, a]));
            for (const a of data.appointments!) {
              byToken.set(a.token, a);
            }
            return Array.from(byToken.values());
          });
        }
        if (Array.isArray(data.logs) && data.logs.length > 0) {
          setSystemLogs((prev) => {
            const byId = new Map(prev.map((l) => [l.id, l]));
            for (const l of data.logs!) {
              byId.set(l.id, l);
            }
            return Array.from(byId.values())
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .slice(0, 300);
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [systemToken]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseLocationToRoute(window.location.pathname, window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback(
    (nextRoute: AppRoute) => {
      const targetUrl = routeToUrl(nextRoute, language);
      try {
        window.history.pushState({}, '', targetUrl);
      } catch {
        // Ignore history pushState restriction in sandboxed environments
      }
      setRoute(nextRoute);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [language]
  );

  const saveBusinessConfig = (
    config: BusinessConfig,
    inviteToken?: string,
    billingCycle?: BillingCycleId
  ): BusinessConfig => {
    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const trialEndsAt = new Date(nowMs + 7 * 24 * 60 * 60 * 1000).toISOString();
    // Ensure unique slug across multi-business catalog
    const existingSlugs = new Set(businesses.map((b) => b.slug));
    let finalSlug = config.slug || `negocio-${nowMs.toString(36)}`;
    if (existingSlugs.has(finalSlug)) {
      let suffix = 2;
      while (existingSlugs.has(`${finalSlug}-${suffix}`)) suffix += 1;
      finalSlug = `${finalSlug}-${suffix}`;
    }

    const resolvedCycle = billingCycle ?? config.billingCycle ?? 'annual';
    const created: BusinessConfig = {
      ...config,
      id: config.id && !businesses.some((b) => b.id === config.id) ? config.id : `biz-${nowMs}`,
      slug: finalSlug,
      language: config.language ?? language,
      status: 'active',
      inviteToken,
      billingCycle: resolvedCycle,
      subscriptionStatus: 'trial',
      trialEndsAt,
      createdAt: now,
      updatedAt: now,
    };

    setBusinesses((prev) => [created, ...prev]);
    setActiveBusinessId(created.id);
    setAdminUnlocked(false);
    setSupportSession(null);

    const logEntry: SystemLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: 'business',
      severity: 'info',
      action: 'business_created',
      summary: inviteToken
        ? `Nuevo negocio "${created.name}" (/${created.slug}) creado mediante invitación ${inviteToken}.`
        : `Nuevo negocio "${created.name}" (/${created.slug}) creado desde modo administrador.`,
      businessId: created.id,
      businessName: created.name,
      actor: inviteToken ? `Dueño · ${created.name}` : 'Super Admin',
      createdAt: now,
    };
    setSystemLogs((prev) => [logEntry, ...prev].slice(0, 300));

    if (inviteToken) {
      setInvites((prev) =>
        prev.map((inv) =>
          inv.token === inviteToken
            ? {
                ...inv,
                status: 'used',
                usedByBusinessId: created.id,
                usedByBusinessName: created.name,
                usedAt: now,
              }
            : inv
        )
      );
      void redeemInviteAndCreateBusinessInCloud(created, inviteToken, logEntry).catch(() => {});
    } else {
      void saveBusinessToCloud(created).catch(() => {});
      void appendSystemLogToCloud(logEntry).catch(() => {});
    }

    // Persist every newly created 7-day trial business on the VPS so it opens on any device & appears in /sistema
    void fetch('/api/public/businesses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ business: created }),
    }).catch(() => {});

    return created;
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

  const pushOwnerNotification = useCallback(
    (
      type: AdminNotificationType,
      title: string,
      body: string,
      appointmentToken?: string,
      forceSound = false,
      options?: { businessId?: string; createdAt?: string; silent?: boolean }
    ) => {
      const targetBizId = options?.businessId ?? business.id;
      const cfg = business.notifications ?? DEFAULT_NOTIFICATION_SETTINGS;
      const isEnabledForEvent =
        forceSound ||
        ((type === 'new_booking' || type === 'payment_review') && cfg.notifyNewBooking) ||
        (type === 'rescheduled' && cfg.notifyReschedule) ||
        (type === 'cancelled' && cfg.notifyCancellation);

      if (!isEnabledForEvent) return;

      const notif: AdminNotification = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        businessId: targetBizId,
        type,
        title,
        body,
        appointmentToken,
        createdAt: options?.createdAt ?? new Date().toISOString(),
        read: false,
      };

      setAllNotifications((prev) => {
        if (
          appointmentToken &&
          !forceSound &&
          prev.some(
            (item) =>
              item.businessId === targetBizId &&
              item.appointmentToken === appointmentToken &&
              item.type === type
          )
        ) {
          return prev;
        }
        const forTarget = [notif, ...prev.filter((item) => item.businessId === targetBizId)].slice(
          0,
          30
        );
        const forOthers = prev.filter((item) => item.businessId !== targetBizId).slice(0, 120);
        return [...forTarget, ...forOthers];
      });

      if (!options?.silent) {
        setLatestLiveAlert(notif);
        triggerOwnerAlert(cfg, type, title, body);
      }
    },
    [business.id, business.notifications]
  );

  const dismissLiveAlert = () => {
    setLatestLiveAlert(null);
  };

  const markAllNotificationsRead = () => {
    setAllNotifications((prev) =>
      prev.map((n) => (n.businessId === business.id ? { ...n, read: true } : n))
    );
  };

  const clearNotifications = () => {
    setAllNotifications((prev) => prev.filter((n) => n.businessId !== business.id));
    setLatestLiveAlert((curr) => (curr?.businessId === business.id ? null : curr));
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

  // Live background sync for unlocked Admin Panel (/admin/:slug):
  // Pulls real remote appointments from VPS every 20s (and on tab focus) so bookings from
  // Facebook / external devices appear immediately in Agenda, Clients, and Notifications.
  useEffect(() => {
    if (route.screen !== 'admin') return;
    if (!panelSession && !supportSession?.active) return;
    if (!business.slug || business.id === 'biz-demo') return;

    const activePin =
      panelSession?.role === 'owner'
        ? business.pin
        : panelSession?.role === 'professional'
          ? business.professionals.find((p) => p.id === panelSession.professionalId)?.pin ?? ''
          : '';

    if (!activePin && !systemToken) return;

    let cancelled = false;

    const syncAdminFromServer = async () => {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (systemToken) {
          headers.Authorization = `Bearer ${systemToken}`;
        }
        const res = await fetch(
          `/api/public/businesses/${encodeURIComponent(business.slug)}/sync`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({ pin: activePin }),
          }
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          ok?: boolean;
          appointments?: Appointment[];
        };
        if (!data.ok || !Array.isArray(data.appointments) || cancelled) return;

        const remoteAppointments = data.appointments.filter(
          (a) => a && typeof a.token === 'string' && !a.token.startsWith('slot-')
        );

        // Merge real remote appointments into state (and drop stale slot-* placeholders for this business)
        setAllAppointments((prev) => {
          const others = prev.filter(
            (a) => a.businessId !== business.id && a.businessSlug !== business.slug
          );
          const localReal = prev.filter(
            (a) =>
              (a.businessId === business.id || a.businessSlug === business.slug) &&
              !a.token.startsWith('slot-')
          );
          const byToken = new Map<string, Appointment>();
          for (const a of localReal) {
            byToken.set(a.token, a);
          }
          for (const a of remoteAppointments) {
            byToken.set(a.token, a);
          }
          return [...others, ...Array.from(byToken.values())];
        });

        // Diff against previously seen server snapshots for this business to emit real notifications
        const seenMap = readStorage<SeenAppointmentsByBusiness>(STORAGE_KEYS.seenAppointments, {});
        const prevBizMap = seenMap[business.id];
        const isFirstSync = !prevBizMap;
        const nextBizMap: Record<string, SeenAppointmentSnapshot> = { ...(prevBizMap ?? {}) };
        const dict = getTranslations(language);
        const recentCutoffMs = Date.now() - 48 * 60 * 60 * 1000;

        for (const apt of remoteAppointments) {
          const prevSnap = prevBizMap?.[apt.token];
          nextBizMap[apt.token] = {
            status: apt.status,
            dateISO: apt.dateISO,
            time: apt.time,
          };

          if (!prevSnap) {
            // New appointment discovered from server
            const isClientBooking = !apt.bookedBy || apt.bookedBy.role === 'client';
            const isProBookingForOwner =
              apt.bookedBy?.role === 'professional' && panelSession?.role !== 'professional';

            if (isClientBooking || isProBookingForOwner) {
              const createdMs = new Date(apt.createdAt).getTime();
              if (isFirstSync && (Number.isNaN(createdMs) || createdMs < recentCutoffMs)) {
                continue;
              }
              const slotSummary = `${apt.clientName} · ${apt.serviceName} · ${formatShortDate(apt.dateISO, language)} (${formatTimeRange(apt.time, apt.endTime)})`;
              if (apt.status === 'pendiente_pago') {
                pushOwnerNotification(
                  'payment_review',
                  dict.admin.paymentVerify.liveReviewTitle,
                  slotSummary,
                  apt.token,
                  false,
                  { businessId: business.id, createdAt: apt.createdAt, silent: isFirstSync }
                );
              } else if (isProBookingForOwner) {
                const actor = apt.bookedBy?.actorName || apt.professionalName || '';
                pushOwnerNotification(
                  'new_booking',
                  dict.admin.proPanel.proBookedNotifTitle(actor),
                  slotSummary,
                  apt.token,
                  false,
                  { businessId: business.id, createdAt: apt.createdAt, silent: isFirstSync }
                );
              } else {
                const title =
                  apt.receiptVerification?.verdict === 'verified'
                    ? dict.admin.paymentVerify.liveAiVerifiedTitle
                    : dict.admin.notifications.liveNewTitle;
                pushOwnerNotification('new_booking', title, slotSummary, apt.token, false, {
                  businessId: business.id,
                  createdAt: apt.createdAt,
                  silent: isFirstSync,
                });
              }
            }
          } else {
            // Existing appointment changed status or time remotely (e.g. client cancelled/rescheduled via Magic Pass)
            if (prevSnap.status !== 'cancelada' && apt.status === 'cancelada') {
              pushOwnerNotification(
                'cancelled',
                dict.admin.notifications.liveCancelledTitle,
                `${apt.clientName} · ${apt.serviceName} · ${formatShortDate(apt.dateISO, language)} (${formatTimeRange(apt.time, apt.endTime)})`,
                apt.token,
                false,
                { businessId: business.id }
              );
            } else if (
              (prevSnap.status !== 'reagendada' && apt.status === 'reagendada') ||
              prevSnap.dateISO !== apt.dateISO ||
              prevSnap.time !== apt.time
            ) {
              pushOwnerNotification(
                'rescheduled',
                dict.admin.notifications.liveRescheduledTitle,
                `${apt.clientName} · ${formatShortDate(apt.dateISO, language)} (${formatTimeRange(apt.time, apt.endTime)})`,
                apt.token,
                false,
                { businessId: business.id }
              );
            }
          }
        }

        seenMap[business.id] = nextBizMap;
        writeStorage(STORAGE_KEYS.seenAppointments, seenMap);
      } catch {
        // Silent background sync — retry on next interval
      }
    };

    void syncAdminFromServer();

    const intervalId = window.setInterval(() => {
      void syncAdminFromServer();
    }, 20_000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncAdminFromServer();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    route.screen,
    panelSession,
    supportSession?.active,
    business.id,
    business.slug,
    business.pin,
    business.professionals,
    systemToken,
    language,
    pushOwnerNotification,
  ]);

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
      businessId: business.id,
      id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      paidAt: new Date().toISOString(),
    };
    setAllPayouts((prev) => [created, ...prev]);
    void savePayoutToCloud(created).catch(() => {});
    return created;
  };

  const undoProfessionalPayouts = (payoutIds: string[]) => {
    const removeSet = new Set(payoutIds);
    setAllPayouts((prev) => prev.filter((p) => !removeSet.has(p.id)));
    for (const id of payoutIds) {
      void deletePayoutFromCloud(id).catch(() => {});
    }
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
        landingPage:
          patch.landingPage !== undefined ? patch.landingPage : prev.landingPage,
        automations:
          patch.automations !== undefined ? patch.automations : prev.automations,
        collectClientEmail:
          patch.automations !== undefined
            ? Boolean(patch.automations.flows?.email_resend?.enabled)
            : prev.collectClientEmail,
      };
    });
  };

  const updateClientNote = (clientKey: string, note: string) => {
    const cleanKey = clientKey.trim().slice(0, 60);
    if (!cleanKey) return;
    const cleanNote = note.trim().slice(0, 240);
    setBusiness((prev) => {
      const nextNotes = { ...(prev.clientNotes ?? {}) };
      if (cleanNote) {
        nextNotes[cleanKey] = cleanNote;
      } else {
        delete nextNotes[cleanKey];
      }
      return {
        ...prev,
        clientNotes: nextNotes,
      };
    });
  };

  const updateProducts = (hasProducts: boolean, products: ProductItem[]) => {
    setBusiness((prev) => ({
      ...prev,
      hasProducts,
      products: products.slice(0, 30),
    }));
  };

  const recordCounterProductSale = (productId: string, quantity = 1): boolean => {
    const qty = Math.max(1, Math.floor(quantity));
    const target = (business.products ?? []).find((p) => p.id === productId);
    if (!target || target.stock < qty) return false;

    setBusiness((prev) => ({
      ...prev,
      products: (prev.products ?? []).map((p) =>
        p.id === productId
          ? {
              ...p,
              stock: Math.max(0, p.stock - qty),
              soldCount: (p.soldCount ?? 0) + qty,
            }
          : p
      ),
    }));

    logSystemEvent({
      category: 'business',
      severity: 'info',
      action: 'product_counter_sale',
      summary: `Venta en mostrador: ${qty}× ${target.name} (${target.price * qty}). Stock restante: ${Math.max(0, target.stock - qty)}.`,
      businessId: business.id,
      businessName: business.name,
      actor: `Dueño · ${business.name}`,
    });

    return true;
  };

  const addReservedProductToAppointment = (
    token: string,
    product: ProductItem,
    quantity = 1
  ): boolean => {
    const qty = Math.max(1, Math.floor(quantity));
    const currentCatalogProduct = (business.products ?? []).find((p) => p.id === product.id);
    if (!currentCatalogProduct || !currentCatalogProduct.active || currentCatalogProduct.stock < qty) {
      return false;
    }

    const existingApt = allAppointments.find((a) => a.token === token);
    if (!existingApt || existingApt.status === 'cancelada' || existingApt.status === 'completada') {
      return false;
    }

    // Decrement product stock atomically
    setBusiness((prev) => ({
      ...prev,
      products: (prev.products ?? []).map((p) =>
        p.id === product.id
          ? {
              ...p,
              stock: Math.max(0, p.stock - qty),
              soldCount: (p.soldCount ?? 0) + qty,
            }
          : p
      ),
    }));

    // Append or increment reserved item on the appointment
    setAllAppointments((prev) =>
      prev.map((apt) => {
        if (apt.token !== token) return apt;
        const currentList = apt.reservedProducts ?? [];
        const hasItem = currentList.some((item) => item.productId === product.id);
        const nextList: ReservedProductItem[] = hasItem
          ? currentList.map((item) =>
              item.productId === product.id
                ? { ...item, quantity: item.quantity + qty }
                : item
            )
          : [
              ...currentList,
              {
                productId: product.id,
                name: product.name,
                price: product.price,
                quantity: qty,
                image: product.image,
              },
            ];
        const nextTotal = nextList.reduce((sum, i) => sum + i.price * i.quantity, 0);
        const nextApt: Appointment = {
          ...apt,
          reservedProducts: nextList,
          productsTotal: nextTotal,
        };
        void saveAppointmentToCloud(nextApt).catch(() => {});
        return nextApt;
      })
    );

    logSystemEvent({
      category: 'booking',
      severity: 'info',
      action: 'product_reserved_magic_link',
      summary: `${existingApt.clientName} apartó ${qty}× ${product.name} para recoger en su cita (${existingApt.dateISO} ${existingApt.time}).`,
      businessId: business.id,
      businessName: business.name,
      actor: `Cliente · ${existingApt.clientName}`,
    });

    return true;
  };

  const removeReservedProductFromAppointment = (token: string, productId: string) => {
    const existingApt = allAppointments.find((a) => a.token === token);
    if (!existingApt || !existingApt.reservedProducts) return;
    const removed = existingApt.reservedProducts.find((item) => item.productId === productId);
    if (!removed) return;

    // Restore stock to catalog
    setBusiness((prev) => ({
      ...prev,
      products: (prev.products ?? []).map((p) =>
        p.id === productId
          ? {
              ...p,
              stock: p.stock + removed.quantity,
              soldCount: Math.max(0, (p.soldCount ?? 0) - removed.quantity),
            }
          : p
      ),
    }));

    setAllAppointments((prev) =>
      prev.map((apt) => {
        if (apt.token !== token) return apt;
        const nextList = (apt.reservedProducts ?? []).filter((item) => item.productId !== productId);
        const nextTotal = nextList.reduce((sum, i) => sum + i.price * i.quantity, 0);
        const nextApt: Appointment = {
          ...apt,
          reservedProducts: nextList.length > 0 ? nextList : undefined,
          productsTotal: nextList.length > 0 ? nextTotal : undefined,
        };
        void saveAppointmentToCloud(nextApt).catch(() => {});
        return nextApt;
      })
    );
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
    clientEmail,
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
      businessId: business.id,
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

    setAllPaymentHolds((prev) => [...prev.filter((h) => isHoldActive(h, nowMs)), hold]);
    void savePaymentHoldToCloud(hold).catch(() => {});
    if (business.id !== 'biz-demo') {
      void fetch('/api/public/holds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hold }),
      })
        .then((res) => {
          if (res.status === 409) {
            setAllPaymentHolds((prev) => prev.filter((h) => h.id !== hold.id));
            setSyncNotice(
              language === 'pt-BR'
                ? 'Este horário acabou de ser reservado por outro cliente. Escolha outro horário livre.'
                : 'Este horario acaba de ser reservado por otro cliente. Elige otro horario disponible.'
            );
          } else if (res.status >= 500) {
            enqueueSyncTask({
              kind: 'create_hold',
              url: '/api/public/holds',
              method: 'POST',
              body: { hold },
              holdId: hold.id,
            });
          }
        })
        .catch(() => {
          enqueueSyncTask({
            kind: 'create_hold',
            url: '/api/public/holds',
            method: 'POST',
            body: { hold },
            holdId: hold.id,
          });
        });
    }
    logSystemEvent({
      category: 'payment_ai',
      severity: 'info',
      action: 'payment_hold_created',
      summary: `Espacio retenido (${dateISO} ${time}) para ${hold.clientName} por pago pendiente (${dueNow}).`,
      businessId: business.id,
      businessName: business.name,
      actor: `Cliente · ${hold.clientName}`,
    });
    return { ok: true, hold };
  };

  const releasePaymentHold = (holdId: string) => {
    setAllPaymentHolds((prev) => prev.filter((h) => h.id !== holdId));
    void deletePaymentHoldFromCloud(holdId).catch(() => {});
    if (business.id !== 'biz-demo') {
      void fetch(`/api/public/holds/${encodeURIComponent(holdId)}`, { method: 'DELETE' }).catch(
        () => {}
      );
    }
  };

  const createAppointment: AppContextValue['createAppointment'] = ({
    services,
    dateISO,
    time,
    clientName,
    clientWhatsapp,
    clientEmail,
    professionalName,
    paymentStatus = 'none',
    paidAmount,
    paymentMethod,
    status = 'confirmada',
    receiptImage,
    receiptVerification,
    paymentGatewayRef,
    isManual = false,
    bookedBy,
    ignoreHoldId,
    reservedProducts,
  }) => {
    const token = generateMagicToken();
    const totalDuration = services.reduce((sum, s) => sum + s.durationMin, 0);
    const totalPrice = services.reduce((sum, s) => sum + s.price, 0);
    const serviceNames = services.map((s) => s.name);
    const resolvedOrigin: BookingOrigin =
      bookedBy ?? (isManual ? { role: 'owner' } : { role: 'client' });

    const cleanReserved =
      reservedProducts && reservedProducts.length > 0
        ? reservedProducts.filter((item) => item.quantity > 0)
        : undefined;
    const productsTotal = cleanReserved
      ? cleanReserved.reduce((sum, item) => sum + item.price * item.quantity, 0)
      : undefined;

    const newApt: Appointment = {
      id: `apt-${Date.now()}`,
      token,
      businessId: business.id,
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
      ...(clientEmail?.trim() ? { clientEmail: clientEmail.trim() } : {}),
      professionalName,
      bookedBy: resolvedOrigin,
      paymentStatus,
      paidAmount,
      paymentMethod,
      receiptImage,
      receiptVerification,
      paymentGatewayRef,
      isManual,
      status,
      createdAt: new Date().toISOString(),
      reservedProducts: cleanReserved,
      productsTotal,
    };
    setAllAppointments((prev) => [newApt, ...prev]);
    recordSeenAppointment(newApt.businessId, newApt);
    void saveAppointmentToCloud(newApt).catch(() => {});
    if (newApt.businessId !== 'biz-demo') {
      const payload = { appointment: newApt, ignoreHoldId };
      void fetch('/api/public/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
        .then((res) => {
          if (res.status === 409) {
            // Double-booking prevented by authoritative server lock
            setAllAppointments((prev) => prev.filter((a) => a.token !== newApt.token));
            setSyncNotice(
              language === 'pt-BR'
                ? 'Conflito detectado: outro cliente acabou de reservar esse mesmo horário.'
                : 'Conflicto detectado: otro cliente acaba de reservar ese mismo horario.'
            );
          } else if (res.status >= 500) {
            enqueueSyncTask({
              kind: 'create_appointment',
              url: '/api/public/appointments',
              method: 'POST',
              body: payload,
              appointmentToken: newApt.token,
            });
          }
        })
        .catch(() => {
          // Offline / outage: keep calendar slot locked and queue for automatic sync when back online
          enqueueSyncTask({
            kind: 'create_appointment',
            url: '/api/public/appointments',
            method: 'POST',
            body: payload,
            appointmentToken: newApt.token,
          });
        });
    }

    // Automatically deduct stock for any products reserved with this appointment
    if (cleanReserved && cleanReserved.length > 0) {
      const deductMap = new Map<string, number>();
      for (const item of cleanReserved) {
        deductMap.set(item.productId, (deductMap.get(item.productId) ?? 0) + item.quantity);
      }
      setBusiness((prev) => ({
        ...prev,
        products: (prev.products ?? []).map((p) => {
          const qty = deductMap.get(p.id);
          if (!qty) return p;
          return {
            ...p,
            stock: Math.max(0, p.stock - qty),
            soldCount: (p.soldCount ?? 0) + qty,
          };
        }),
      }));
    }

    if (ignoreHoldId) {
      setAllPaymentHolds((prev) => prev.filter((h) => h.id !== ignoreHoldId));
      void deletePaymentHoldFromCloud(ignoreHoldId).catch(() => {});
    }
    setLastMagicToken(token);

    logSystemEvent({
      category: status === 'pendiente_pago' ? 'payment_ai' : 'booking',
      severity: status === 'pendiente_pago' ? 'warning' : 'info',
      action: status === 'pendiente_pago' ? 'booking_pending_payment' : 'booking_created',
      summary:
        status === 'pendiente_pago'
          ? `Cita en revisión de pago para ${newApt.clientName} (${newApt.serviceName} · ${dateISO} ${time}).`
          : `Cita confirmada para ${newApt.clientName} (${newApt.serviceName} · ${dateISO} ${time}).`,
      businessId: business.id,
      businessName: business.name,
      actor:
        resolvedOrigin.role === 'owner'
          ? supportSession?.active
            ? 'Super Admin (Modo Soporte)'
            : `Dueño · ${business.name}`
          : resolvedOrigin.role === 'professional'
            ? `Profesional · ${resolvedOrigin.actorName || professionalName || ''}`
            : `Cliente · ${newApt.clientName}`,
    });

    // Notify business owner when a client books publicly or when a professional adds a manual booking
    if (resolvedOrigin.role === 'client') {
      const dict = getTranslations(language);
      if (status === 'pendiente_pago') {
        pushOwnerNotification(
          'payment_review',
          dict.admin.paymentVerify.liveReviewTitle,
          `${newApt.clientName} · ${newApt.serviceName} · ${formatShortDate(dateISO, language)} (${formatTimeRange(time, newApt.endTime)})`,
          token
        );
      } else {
        const title =
          receiptVerification?.verdict === 'verified'
            ? dict.admin.paymentVerify.liveAiVerifiedTitle
            : dict.admin.notifications.liveNewTitle;
        pushOwnerNotification(
          'new_booking',
          title,
          `${newApt.clientName} · ${newApt.serviceName} · ${formatShortDate(dateISO, language)} (${formatTimeRange(time, newApt.endTime)})`,
          token
        );
      }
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

    setAllAppointments((prev) =>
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
        void saveAppointmentToCloud(updated).catch(() => {});
        recordSeenAppointment(updated.businessId, updated);
        if (updated.businessId !== 'biz-demo') {
          void fetch(`/api/public/appointments/${encodeURIComponent(updated.token)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ appointment: updated }),
          }).catch(() => {});
        }
        return updated;
      })
    );
    setLastMagicToken(token);

    const existing = allAppointments.find((a) => a.token === token);
    const who = clientName.trim() || existing?.clientName || '';
    const dict = getTranslations(language);
    pushOwnerNotification(
      'rescheduled',
      dict.admin.notifications.liveRescheduledTitle,
      `${who} · ${formatShortDate(dateISO, language)} (${formatTimeRange(time, nextEndTime)})`,
      token
    );

    logSystemEvent({
      category: 'booking',
      severity: 'info',
      action: 'booking_rescheduled',
      summary: `Cita de ${who} reagendada a ${dateISO} ${time}.`,
      businessId: business.id,
      businessName: business.name,
      actor: `Cliente · ${who}`,
    });

    return updated;
  };

  const updateAppointmentStatus = (token: string, status: AppointmentStatus) => {
    const existing = allAppointments.find((a) => a.token === token);
    // Restore reserved product stock automatically when an appointment transitions to cancelled
    if (
      existing &&
      existing.status !== 'cancelada' &&
      status === 'cancelada' &&
      existing.reservedProducts &&
      existing.reservedProducts.length > 0
    ) {
      const restoreMap = new Map<string, number>();
      for (const item of existing.reservedProducts) {
        restoreMap.set(item.productId, (restoreMap.get(item.productId) ?? 0) + item.quantity);
      }
      setBusiness((prev) => ({
        ...prev,
        products: (prev.products ?? []).map((p) => {
          const qty = restoreMap.get(p.id);
          if (!qty) return p;
          return {
            ...p,
            stock: p.stock + qty,
            soldCount: Math.max(0, (p.soldCount ?? 0) - qty),
          };
        }),
      }));
    }

    const staffPin =
      panelSession?.role === 'professional'
        ? business.professionals.find((p) => p.id === panelSession.professionalId)?.pin ?? business.pin
        : business.pin;

    setAllAppointments((prev) =>
      prev.map((apt) => {
        if (apt.token !== token) return apt;
        const next = { ...apt, status };
        void saveAppointmentToCloud(next).catch(() => {});
        recordSeenAppointment(next.businessId, next);
        if (next.businessId !== 'biz-demo') {
          void fetch(`/api/public/appointments/${encodeURIComponent(next.token)}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              ...(systemToken ? { Authorization: `Bearer ${systemToken}` } : {}),
            },
            body: JSON.stringify({
              ...(staffPin ? { pin: staffPin } : {}),
              appointment: { status: next.status },
            }),
          }).catch(() => {});
        }
        return next;
      })
    );
    if (existing) {
      logSystemEvent({
        category: 'booking',
        severity: status === 'cancelada' ? 'warning' : 'info',
        action: `booking_${status}`,
        summary: `Cita de ${existing.clientName} (${existing.dateISO} ${existing.time}) marcada como ${status}.`,
        businessId: existing.businessId ?? business.id,
        businessName:
          businesses.find((b) => b.id === existing.businessId || b.slug === existing.businessSlug)?.name ??
          business.name,
        actor: supportSession?.active ? 'Super Admin (Modo Soporte)' : `Panel · ${business.name}`,
      });
    }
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

  const settleAppointmentPayment = (input: {
    token: string;
    paymentMethod: PaymentMethodId;
    extraServices?: ServiceItem[];
    addedProducts?: Array<{ product: ProductItem; quantity: number }>;
    discountAmount?: number;
    tipAmount?: number;
    actorRole: 'owner' | 'professional';
    actorName: string;
  }): Appointment | null => {
    const existing = allAppointments.find((a) => a.token === input.token);
    if (!existing) return null;

    const round2 = (n: number) => Math.max(0, Math.round(n * 100) / 100);
    const extras = input.extraServices ?? [];
    const addedProds = (input.addedProducts ?? []).filter((x) => x.quantity > 0);
    // Only owners can apply discounts; professionals cannot lower base prices
    const safeDiscount = input.actorRole === 'owner' ? round2(input.discountAmount ?? 0) : 0;
    const safeTip = round2(input.tipAmount ?? 0);

    // Deduct added product stock from business inventory
    if (addedProds.length > 0) {
      const deductMap = new Map<string, number>();
      for (const item of addedProds) {
        deductMap.set(item.product.id, (deductMap.get(item.product.id) ?? 0) + item.quantity);
      }
      setBusiness((prev) => ({
        ...prev,
        products: (prev.products ?? []).map((p) => {
          const qty = deductMap.get(p.id);
          if (!qty) return p;
          return {
            ...p,
            stock: Math.max(0, p.stock - qty),
            soldCount: (p.soldCount ?? 0) + qty,
          };
        }),
      }));
    }

    // Merge extra services
    const nextServiceIds = [...existing.serviceIds, ...extras.map((s) => s.id)];
    const nextServiceNames = [...existing.serviceNames, ...extras.map((s) => s.name)];
    const nextDurationMin =
      existing.durationMin + extras.reduce((sum, s) => sum + (s.durationMin || 0), 0);
    const grossServicesPrice = round2(
      existing.price + extras.reduce((sum, s) => sum + (s.price || 0), 0)
    );
    const netServicesPrice = round2(Math.max(0, grossServicesPrice - safeDiscount));

    // Merge reserved products
    const mergedProducts: ReservedProductItem[] = [...(existing.reservedProducts ?? [])];
    for (const item of addedProds) {
      const found = mergedProducts.find((rp) => rp.productId === item.product.id);
      if (found) {
        found.quantity += item.quantity;
      } else {
        mergedProducts.push({
          productId: item.product.id,
          name: item.product.name,
          price: item.product.price,
          quantity: item.quantity,
          image: item.product.image,
        });
      }
    }
    const nextProductsTotal = round2(
      mergedProducts.reduce((sum, rp) => sum + rp.price * rp.quantity, 0)
    );
    const grandTotal = round2(netServicesPrice + nextProductsTotal + safeTip);
    const priorPaid =
      existing.paymentStatus === 'deposit_paid' || existing.paymentStatus === 'paid_in_full'
        ? round2(existing.paidAmount ?? 0)
        : 0;
    const settlementAmount = round2(Math.max(0, grandTotal - priorPaid));
    const settledAt = new Date().toISOString();

    const updated: Appointment = {
      ...existing,
      serviceIds: nextServiceIds,
      serviceNames: nextServiceNames,
      serviceName: nextServiceNames.join(' + ') || existing.serviceName,
      durationMin: nextDurationMin,
      price: netServicesPrice,
      reservedProducts: mergedProducts.length > 0 ? mergedProducts : undefined,
      productsTotal: nextProductsTotal > 0 ? nextProductsTotal : undefined,
      status: 'completada',
      paymentStatus: 'paid_in_full',
      paidAmount: grandTotal,
      paymentMethod: input.paymentMethod,
      settledAt,
      settledBy: input.actorName,
      settlementMethod: input.paymentMethod,
      settlementAmount,
      discountAmount: safeDiscount > 0 ? safeDiscount : undefined,
      tipAmount: safeTip > 0 ? safeTip : undefined,
    };

    setAllAppointments((prev) => prev.map((a) => (a.token === input.token ? updated : a)));
    void saveAppointmentToCloud(updated).catch(() => {});

    // Determine staff/owner PIN so server PATCH authorizes payment & price updates
    const matchedProPin =
      panelSession?.role === 'professional'
        ? business.professionals.find((p) => p.id === panelSession.professionalId)?.pin
        : undefined;
    const authPin = matchedProPin || business.pin;

    if (updated.businessId !== 'biz-demo') {
      void fetch(`/api/public/appointments/${encodeURIComponent(updated.token)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(systemToken ? { Authorization: `Bearer ${systemToken}` } : {}),
        },
        body: JSON.stringify({
          pin: authPin,
          appointment: {
            serviceIds: updated.serviceIds,
            serviceNames: updated.serviceNames,
            serviceName: updated.serviceName,
            durationMin: updated.durationMin,
            price: updated.price,
            reservedProducts: updated.reservedProducts,
            productsTotal: updated.productsTotal,
            status: updated.status,
            paymentStatus: updated.paymentStatus,
            paidAmount: updated.paidAmount,
            paymentMethod: updated.paymentMethod,
            settledAt: updated.settledAt,
            settledBy: updated.settledBy,
            settlementMethod: updated.settlementMethod,
            settlementAmount: updated.settlementAmount,
            discountAmount: updated.discountAmount,
            tipAmount: updated.tipAmount,
          },
        }),
      }).catch(() => {});
    }

    logSystemEvent({
      category: 'booking',
      severity: 'info',
      action: 'checkout_settled',
      summary: `Cobro confirmado (${input.paymentMethod.toUpperCase()} · ${formatCurrency(settlementAmount, language)}) para ${updated.clientName} por ${input.actorName}.`,
      businessId: updated.businessId ?? business.id,
      businessName: business.name,
      actor: input.actorName,
    });

    if (input.actorRole === 'professional') {
      pushOwnerNotification(
        'new_booking',
        language === 'pt-BR'
          ? `Recebimento por ${input.actorName}`
          : `Cobro registrado por ${input.actorName}`,
        `${updated.clientName} · ${formatCurrency(settlementAmount, language)} (${PAYMENT_METHOD_LABELS[language][input.paymentMethod]})`,
        updated.token
      );
    }

    return updated;
  };

  const recordQuickWalkInSale = (input: {
    clientName: string;
    clientWhatsapp?: string;
    services: ServiceItem[];
    products?: Array<{ product: ProductItem; quantity: number }>;
    professionalName?: string;
    paymentMethod: PaymentMethodId;
    discountAmount?: number;
    tipAmount?: number;
    actorRole: 'owner' | 'professional';
    actorName: string;
  }): Appointment => {
    const round2 = (n: number) => Math.max(0, Math.round(n * 100) / 100);
    const chosenServices = input.services;
    const chosenProducts = (input.products ?? []).filter((x) => x.quantity > 0);
    const safeDiscount = input.actorRole === 'owner' ? round2(input.discountAmount ?? 0) : 0;
    const safeTip = round2(input.tipAmount ?? 0);

    // Deduct product stock
    if (chosenProducts.length > 0) {
      const deductMap = new Map<string, number>();
      for (const item of chosenProducts) {
        deductMap.set(item.product.id, (deductMap.get(item.product.id) ?? 0) + item.quantity);
      }
      setBusiness((prev) => ({
        ...prev,
        products: (prev.products ?? []).map((p) => {
          const qty = deductMap.get(p.id);
          if (!qty) return p;
          return {
            ...p,
            stock: Math.max(0, p.stock - qty),
            soldCount: (p.soldCount ?? 0) + qty,
          };
        }),
      }));
    }

    const grossServicesPrice = round2(
      chosenServices.reduce((sum, s) => sum + (s.price || 0), 0)
    );
    const netServicesPrice = round2(Math.max(0, grossServicesPrice - safeDiscount));
    const reservedProducts: ReservedProductItem[] = chosenProducts.map((item) => ({
      productId: item.product.id,
      name: item.product.name,
      price: item.product.price,
      quantity: item.quantity,
      image: item.product.image,
    }));
    const productsTotal = round2(
      reservedProducts.reduce((sum, rp) => sum + rp.price * rp.quantity, 0)
    );
    const grandTotal = round2(netServicesPrice + productsTotal + safeTip);

    const now = new Date();
    const todayISO = getLocalDateISO(0, business.timezone);
    const startHH = String(now.getHours()).padStart(2, '0');
    const startMM = String(now.getMinutes()).padStart(2, '0');
    const startTime = `${startHH}:${startMM}`;
    const totalDuration = Math.max(
      15,
      chosenServices.reduce((sum, s) => sum + (s.durationMin || 30), 0)
    );
    const endDate = new Date(now.getTime() + totalDuration * 60_000);
    const endTime = `${String(endDate.getHours()).padStart(2, '0')}:${String(endDate.getMinutes()).padStart(2, '0')}`;
    const nowIso = now.toISOString();
    const token = `pos-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;

    const fallbackLabel =
      language === 'pt-BR' ? 'Venda de produtos no local' : 'Venta de productos en local';
    const serviceNames =
      chosenServices.length > 0 ? chosenServices.map((s) => s.name) : [fallbackLabel];

    const newApt: Appointment = {
      id: `apt-pos-${Date.now()}`,
      token,
      businessId: business.id,
      businessSlug: business.slug,
      serviceId: chosenServices[0]?.id ?? 'pos-retail',
      serviceIds: chosenServices.map((s) => s.id),
      serviceName: serviceNames.join(' + '),
      serviceNames,
      durationMin: totalDuration,
      price: netServicesPrice,
      dateISO: todayISO,
      time: startTime,
      endTime,
      clientName:
        input.clientName.trim() ||
        (language === 'pt-BR' ? 'Cliente avulso' : 'Cliente en local'),
      clientWhatsapp: input.clientWhatsapp?.trim() || '',
      professionalName: input.professionalName,
      bookedBy: {
        role: input.actorRole,
        actorName: input.actorName,
      },
      paymentStatus: 'paid_in_full',
      paidAmount: grandTotal,
      paymentMethod: input.paymentMethod,
      isManual: true,
      status: 'completada',
      createdAt: nowIso,
      reservedProducts: reservedProducts.length > 0 ? reservedProducts : undefined,
      productsTotal: productsTotal > 0 ? productsTotal : undefined,
      settledAt: nowIso,
      settledBy: input.actorName,
      settlementMethod: input.paymentMethod,
      settlementAmount: grandTotal,
      discountAmount: safeDiscount > 0 ? safeDiscount : undefined,
      tipAmount: safeTip > 0 ? safeTip : undefined,
    };

    setAllAppointments((prev) => [newApt, ...prev]);
    recordSeenAppointment(newApt.businessId, newApt);
    void saveAppointmentToCloud(newApt).catch(() => {});

    if (business.id !== 'biz-demo') {
      void fetch('/api/public/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appointment: newApt }),
      }).catch(() => {});
    }

    logSystemEvent({
      category: 'booking',
      severity: 'info',
      action: 'quick_pos_sale',
      summary: `Cobro rápido (${input.paymentMethod.toUpperCase()} · ${formatCurrency(grandTotal, language)}) registrado por ${input.actorName}.`,
      businessId: business.id,
      businessName: business.name,
      actor: input.actorName,
    });

    if (input.actorRole === 'professional') {
      pushOwnerNotification(
        'new_booking',
        language === 'pt-BR'
          ? `Cobrança avulsa por ${input.actorName}`
          : `Cobro rápido por ${input.actorName}`,
        `${newApt.clientName} · ${formatCurrency(grandTotal, language)} (${PAYMENT_METHOD_LABELS[language][input.paymentMethod]})`,
        newApt.token
      );
    }

    return newApt;
  };

  const approvePendingPayment = (token: string, actorLabel?: string) => {
    const target = allAppointments.find((a) => a.token === token);
    setAllAppointments((prev) =>
      prev.map((apt) => {
        if (apt.token !== token) return apt;
        const next: Appointment = { ...apt, status: 'confirmada', paymentStatus: 'deposit_paid' };
        void saveAppointmentToCloud(next).catch(() => {});
        return next;
      })
    );
    const hash = target?.receiptVerification?.receiptHash;
    if (hash) {
      fetch('/api/payments/mark-receipt-used', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receiptHash: hash }),
      }).catch(() => {});
    }
    if (target) {
      const biz = businesses.find((b) => b.id === target.businessId || b.slug === target.businessSlug);
      logSystemEvent({
        category: 'payment_ai',
        severity: 'info',
        action: 'payment_approved',
        summary: `Pago aprobado para ${target.clientName} (${target.serviceName} · ${target.dateISO} ${target.time}).`,
        businessId: biz?.id ?? target.businessId,
        businessName: biz?.name ?? target.businessSlug,
        actor: actorLabel ?? (supportSession?.active ? 'Super Admin (Modo Soporte)' : `Dueño · ${biz?.name ?? business.name}`),
      });
    }
  };

  const rejectPendingPayment = (token: string, actorLabel?: string) => {
    const target = allAppointments.find((a) => a.token === token);
    setAllAppointments((prev) =>
      prev.map((apt) => {
        if (apt.token !== token) return apt;
        const next: Appointment = { ...apt, status: 'cancelada', paymentStatus: 'none' };
        void saveAppointmentToCloud(next).catch(() => {});
        return next;
      })
    );
    if (target) {
      const biz = businesses.find((b) => b.id === target.businessId || b.slug === target.businessSlug);
      logSystemEvent({
        category: 'payment_ai',
        severity: 'warning',
        action: 'payment_rejected',
        summary: `Comprobante rechazado y horario liberado para ${target.clientName} (${target.dateISO} ${target.time}).`,
        businessId: biz?.id ?? target.businessId,
        businessName: biz?.name ?? target.businessSlug,
        actor: actorLabel ?? (supportSession?.active ? 'Super Admin (Modo Soporte)' : `Dueño · ${biz?.name ?? business.name}`),
      });
    }
  };

  const markAppointmentNoShow = (token: string) => {
    updateAppointmentStatus(token, 'no_show');
  };

  const authenticatePanelOnServer = useCallback(
    async (slug: string, pin: string): Promise<PanelSession | null> => {
      try {
        const res = await fetch(`/api/public/businesses/${encodeURIComponent(slug)}/auth`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          ok: boolean;
          role: 'owner' | 'professional';
          professionalId?: string;
          business?: BusinessConfig;
          appointments?: Appointment[];
        };
        if (!data.ok || !data.business) return null;
        setBusinesses((prev) => {
          const exists = prev.some((b) => b.id === data.business!.id);
          return exists
            ? prev.map((b) => (b.id === data.business!.id ? data.business! : b))
            : [...prev, data.business!];
        });
        setActiveBusinessId(data.business.id);
        if (Array.isArray(data.appointments)) {
          setAllAppointments((prev) => {
            const others = prev.filter(
              (a) => a.businessId !== data.business!.id && a.businessSlug !== data.business!.slug
            );
            return [...others, ...data.appointments!];
          });
        }
        return data.role === 'owner'
          ? { role: 'owner' }
          : { role: 'professional', professionalId: data.professionalId ?? '' };
      } catch {
        return null;
      }
    },
    []
  );

  const getAppointmentByToken = (token: string) => {
    return allAppointments.find((apt) => apt.token === token);
  };

  // --- Super Admin Command Console actions ---

  const createBusinessInvite = (input: CreateInviteInput): BusinessInvite => {
    const now = Date.now();
    const token = generateInviteToken();
    const invite: BusinessInvite = {
      token,
      prospectName: input.prospectName.trim(),
      prospectWhatsapp: input.prospectWhatsapp?.trim() || undefined,
      language: input.language,
      note: input.note?.trim() || undefined,
      status: 'available',
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + input.expiresInHours * 60 * 60 * 1000).toISOString(),
    };
    setInvites((prev) => [invite, ...prev]);
    void saveInviteToCloud(invite).catch(() => {});
    logSystemEvent({
      category: 'invite',
      severity: 'info',
      action: 'invite_created',
      summary: `Invitación de 1 uso generada para "${invite.prospectName}" (${input.expiresInHours}h · ${invite.language}).`,
      actor: 'Super Admin',
    });
    return invite;
  };

  const revokeBusinessInvite = (token: string) => {
    const target = invites.find((i) => i.token === token);
    setInvites((prev) =>
      prev.map((inv) => (inv.token === token ? { ...inv, status: 'revoked' } : inv))
    );
    void updateInviteStatusInCloud(token, { status: 'revoked' }).catch(() => {});
    logSystemEvent({
      category: 'invite',
      severity: 'warning',
      action: 'invite_revoked',
      summary: `Invitación ${token}${target ? ` (${target.prospectName})` : ''} revocada manualmente.`,
      actor: 'Super Admin',
    });
  };

  const validateInviteToken = useCallback(
    async (token?: string): Promise<InviteValidationResult> => {
      if (!token || token.trim().length < 6) {
        return { status: 'not_found' };
      }
      const cleanToken = token.trim();
      let found = invites.find((i) => i.token === cleanToken) ?? null;
      if (!found) {
        found = await fetchInviteByTokenFromCloud(cleanToken);
        if (found) {
          setInvites((prev) => (prev.some((i) => i.token === found!.token) ? prev : [found!, ...prev]));
        }
      }
      if (!found) return { status: 'not_found' };
      if (found.status === 'used') return { status: 'used', invite: found };
      if (found.status === 'revoked') return { status: 'revoked', invite: found };
      if (new Date(found.expiresAt).getTime() <= Date.now()) {
        return { status: 'expired', invite: found };
      }
      return { status: 'valid', invite: found };
    },
    [invites]
  );

  const enterSupportMode = (businessId: string) => {
    const target = businesses.find((b) => b.id === businessId);
    if (!target) return;
    setActiveBusinessId(target.id);
    setSupportSession({
      active: true,
      businessId: target.id,
      businessName: target.name,
      startedAt: new Date().toISOString(),
    });
    setPanelSession({ role: 'owner' });
    logSystemEvent({
      category: 'support',
      severity: 'warning',
      action: 'support_mode_entered',
      summary: `Acceso directo sin PIN (Modo Soporte) al panel de "${target.name}".`,
      businessId: target.id,
      businessName: target.name,
      actor: 'Super Admin',
    });
    navigate({ screen: 'admin', slug: target.slug });
  };

  const exitSupportMode = () => {
    if (supportSession) {
      logSystemEvent({
        category: 'support',
        severity: 'info',
        action: 'support_mode_exited',
        summary: `Salida de Modo Soporte en "${supportSession.businessName}".`,
        businessId: supportSession.businessId,
        businessName: supportSession.businessName,
        actor: 'Super Admin',
      });
    }
    setSupportSession(null);
    setPanelSession(null);
    navigate({ screen: 'sistema' });
  };

  const resetBusinessOwnerPin = (businessId: string, customPin?: string): string | null => {
    const target = businesses.find((b) => b.id === businessId);
    if (!target) return null;
    const validCustom = customPin && /^\d{4}$/.test(customPin.trim()) ? customPin.trim() : null;
    const exclude = [target.pin, ...target.professionals.map((p) => p.pin)];
    const nextPin = validCustom ?? generateFourDigitPin(exclude);
    const updated: BusinessConfig = { ...target, pin: nextPin, updatedAt: new Date().toISOString() };
    setBusinesses((prev) => prev.map((b) => (b.id === businessId ? updated : b)));
    void saveBusinessToCloud(updated).catch(() => {});
    if (updated.id !== 'biz-demo') {
      void fetch(`/api/public/businesses/${encodeURIComponent(updated.slug)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(systemToken ? { Authorization: `Bearer ${systemToken}` } : {}),
        },
        body: JSON.stringify({ pin: updated.pin, business: updated }),
      }).catch(() => {});
    }
    logSystemEvent({
      category: 'support',
      severity: 'warning',
      action: 'owner_pin_reset',
      summary: `PIN de dueño reseteado para "${target.name}" desde el Puesto de Mando.`,
      businessId: target.id,
      businessName: target.name,
      actor: 'Super Admin',
    });
    return nextPin;
  };

  const resetProfessionalPin = (
    businessId: string,
    professionalId: string,
    customPin?: string
  ): string | null => {
    const target = businesses.find((b) => b.id === businessId);
    const pro = target?.professionals.find((p) => p.id === professionalId);
    if (!target || !pro) return null;
    const validCustom = customPin && /^\d{4}$/.test(customPin.trim()) ? customPin.trim() : null;
    const exclude = [target.pin, ...target.professionals.map((p) => p.pin)];
    const nextPin = validCustom ?? generateFourDigitPin(exclude);
    const updated: BusinessConfig = {
      ...target,
      professionals: target.professionals.map((p) =>
        p.id === professionalId ? { ...p, pin: nextPin } : p
      ),
      updatedAt: new Date().toISOString(),
    };
    setBusinesses((prev) => prev.map((b) => (b.id === businessId ? updated : b)));
    void saveBusinessToCloud(updated).catch(() => {});
    if (updated.id !== 'biz-demo') {
      void fetch(`/api/public/businesses/${encodeURIComponent(updated.slug)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(systemToken ? { Authorization: `Bearer ${systemToken}` } : {}),
        },
        body: JSON.stringify({ pin: updated.pin, business: updated }),
      }).catch(() => {});
    }
    logSystemEvent({
      category: 'support',
      severity: 'warning',
      action: 'professional_pin_reset',
      summary: `PIN de profesional "${pro.name}" reseteado en "${target.name}".`,
      businessId: target.id,
      businessName: target.name,
      actor: 'Super Admin',
    });
    return nextPin;
  };

  const toggleBusinessSuspension = (businessId: string, suspend: boolean, reason?: string) => {
    const target = businesses.find((b) => b.id === businessId);
    if (!target) return;
    const updated: BusinessConfig = {
      ...target,
      status: suspend ? 'suspended' : 'active',
      suspensionReason: suspend ? (reason?.trim() || 'Suspendido por administración del sistema.') : undefined,
      updatedAt: new Date().toISOString(),
    };
    setBusinesses((prev) => prev.map((b) => (b.id === businessId ? updated : b)));
    void saveBusinessToCloud(updated).catch(() => {});
    if (updated.id !== 'biz-demo') {
      void fetch(`/api/public/businesses/${encodeURIComponent(updated.slug)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(systemToken ? { Authorization: `Bearer ${systemToken}` } : {}),
        },
        body: JSON.stringify({ pin: updated.pin, business: updated }),
      }).catch(() => {});
    }
    logSystemEvent({
      category: 'business',
      severity: suspend ? 'critical' : 'info',
      action: suspend ? 'business_suspended' : 'business_reactivated',
      summary: suspend
        ? `Negocio "${target.name}" SUSPENDIDO. Motivo: ${updated.suspensionReason}`
        : `Negocio "${target.name}" REACTIVADO y disponible para reservas.`,
      businessId: target.id,
      businessName: target.name,
      actor: 'Super Admin',
    });
  };

  const deleteBusinessPermanently = async (
    businessId: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const target = businesses.find((b) => b.id === businessId);
    if (!target) {
      return { ok: false, error: 'Negocio no encontrado.' };
    }

    if (target.id !== 'biz-demo' && systemToken) {
      try {
        const res = await fetch(`/api/system/businesses/${encodeURIComponent(target.id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${systemToken}` },
        });
        if (!res.ok && res.status !== 404) {
          const errData = (await res.json().catch(() => null)) as { error?: string } | null;
          return {
            ok: false,
            error: errData?.error || 'No se pudo eliminar el negocio en el servidor.',
          };
        }
      } catch {
        return {
          ok: false,
          error: 'Error de conexión al intentar eliminar el negocio en el servidor.',
        };
      }
    }

    const bizAptTokens = allAppointments
      .filter((a) => a.businessId === target.id || a.businessSlug === target.slug)
      .map((a) => a.token);
    const bizHoldIds = allPaymentHolds
      .filter((h) => h.businessId === target.id)
      .map((h) => h.id);
    const bizPayoutIds = allPayouts
      .filter((p) => p.businessId === target.id)
      .map((p) => p.id);

    void deleteBusinessFromCloud(
      target.id,
      target.slug,
      bizAptTokens,
      bizHoldIds,
      bizPayoutIds
    ).catch(() => {});

    const remainingBusinesses = businesses.filter((b) => b.id !== target.id);
    setBusinesses(remainingBusinesses);
    setAllAppointments((prev) =>
      prev.filter((a) => a.businessId !== target.id && a.businessSlug !== target.slug)
    );
    setAllPaymentHolds((prev) => prev.filter((h) => h.businessId !== target.id));
    setAllPayouts((prev) => prev.filter((p) => p.businessId !== target.id));
    setAllNotifications((prev) => prev.filter((n) => n.businessId !== target.id));
    setLatestLiveAlert((curr) => (curr?.businessId === target.id ? null : curr));

    const seenMap = readStorage<SeenAppointmentsByBusiness>(STORAGE_KEYS.seenAppointments, {});
    if (seenMap[target.id]) {
      delete seenMap[target.id];
      writeStorage(STORAGE_KEYS.seenAppointments, seenMap);
    }

    if (activeBusinessId === target.id && remainingBusinesses.length > 0) {
      setActiveBusinessId(remainingBusinesses[0].id);
    }
    if (supportSession?.businessId === target.id) {
      setSupportSession(null);
    }

    logSystemEvent({
      category: 'business',
      severity: 'critical',
      action: 'business_deleted',
      summary: `Negocio "${target.name}" (${target.slug}) eliminado de raíz junto con ${bizAptTokens.length} citas.`,
      businessId: target.id,
      businessName: target.name,
      actor: 'Super Admin',
    });

    return { ok: true };
  };

  const forceReleaseAppointment = (token: string, reason?: string) => {
    const target = allAppointments.find((a) => a.token === token);
    if (!target) return;
    const updated: Appointment = { ...target, status: 'cancelada' };
    setAllAppointments((prev) => prev.map((a) => (a.token === token ? updated : a)));
    void saveAppointmentToCloud(updated).catch(() => {});
    const biz = businesses.find((b) => b.id === target.businessId || b.slug === target.businessSlug);
    logSystemEvent({
      category: 'support',
      severity: 'warning',
      action: 'appointment_force_released',
      summary: `Cita trabada de ${target.clientName} (${target.dateISO} ${target.time}) liberada forzadamente.${reason ? ` Motivo: ${reason}` : ''}`,
      businessId: biz?.id ?? target.businessId,
      businessName: biz?.name ?? target.businessSlug,
      actor: 'Super Admin',
    });
  };

  const forceReleasePaymentHold = (holdId: string) => {
    const target = allPaymentHolds.find((h) => h.id === holdId);
    setAllPaymentHolds((prev) => prev.filter((h) => h.id !== holdId));
    void deletePaymentHoldFromCloud(holdId).catch(() => {});
    if (target) {
      const biz = businesses.find((b) => b.id === target.businessId || b.slug === target.businessSlug);
      logSystemEvent({
        category: 'support',
        severity: 'warning',
        action: 'payment_hold_force_released',
        summary: `Bloqueo de pago de ${target.clientName} (${target.dateISO} ${target.time}) liberado manualmente.`,
        businessId: biz?.id ?? target.businessId,
        businessName: biz?.name ?? target.businessSlug,
        actor: 'Super Admin',
      });
    }
  };

  const exportBusinessBackupJson = (businessId?: string): string => {
    const exportedAt = new Date().toISOString();
    if (businessId) {
      const target = businesses.find((b) => b.id === businessId);
      const payload = {
        exportedAt,
        scope: 'single_business',
        business: target ?? null,
        appointments: allAppointments.filter(
          (a) => a.businessId === businessId || (target && a.businessSlug === target.slug)
        ),
        paymentHolds: allPaymentHolds.filter(
          (h) => h.businessId === businessId || (target && h.businessSlug === target.slug)
        ),
        payouts: allPayouts.filter((p) => p.businessId === businessId),
        logs: systemLogs.filter((l) => l.businessId === businessId),
      };
      logSystemEvent({
        category: 'support',
        severity: 'info',
        action: 'backup_exported',
        summary: `Respaldo JSON exportado para "${target?.name ?? businessId}".`,
        businessId: target?.id,
        businessName: target?.name,
        actor: 'Super Admin',
      });
      return JSON.stringify(payload, null, 2);
    }

    const payload = {
      exportedAt,
      scope: 'full_system',
      businesses,
      invites,
      appointments: allAppointments,
      paymentHolds: allPaymentHolds,
      payouts: allPayouts,
      systemLogs,
    };
    logSystemEvent({
      category: 'support',
      severity: 'info',
      action: 'system_backup_exported',
      summary: `Respaldo global JSON exportado (${businesses.length} negocios, ${allAppointments.length} citas).`,
      actor: 'Super Admin',
    });
    return JSON.stringify(payload, null, 2);
  };

  const updatePlatformBilling = (next: Omit<PlatformBillingConfig, 'updatedAt'>) => {
    const sanitizeLinks = (
      raw: Partial<Record<BillingCycleId, string>>
    ): Partial<Record<BillingCycleId, string>> => {
      const out: Partial<Record<BillingCycleId, string>> = {};
      (['monthly', 'quarterly', 'semiannual', 'annual'] as const).forEach((cycle) => {
        const valid = parseValidStripePaymentLink(raw[cycle]);
        if (valid) out[cycle] = valid;
      });
      return out;
    };

    const safeUsd = Math.max(
      1,
      Math.min(10_000, Math.round(Number(next.monthlyPriceUsd) * 100) / 100 || BASE_MONTHLY_PRICE.es.amount)
    );
    const safeBrl = Math.max(
      1,
      Math.min(50_000, Math.round(Number(next.monthlyPriceBrl) * 100) / 100 || BASE_MONTHLY_PRICE['pt-BR'].amount)
    );

    const updated: PlatformBillingConfig = {
      monthlyPriceUsd: safeUsd,
      monthlyPriceBrl: safeBrl,
      enableStripeCheckout: Boolean(next.enableStripeCheckout),
      stripeLinksEs: sanitizeLinks(next.stripeLinksEs ?? {}),
      stripeLinksPt: sanitizeLinks(next.stripeLinksPt ?? {}),
      bankEs: {
        bankName: (next.bankEs?.bankName ?? '').trim().slice(0, 80),
        accountHolder: (next.bankEs?.accountHolder ?? '').trim().slice(0, 100),
        accountIdentifier: (next.bankEs?.accountIdentifier ?? '').trim().slice(0, 140),
        instructions: (next.bankEs?.instructions ?? '').trim().slice(0, 260),
      },
      pixPt: {
        bankName: (next.pixPt?.bankName ?? '').trim().slice(0, 80),
        accountHolder: (next.pixPt?.accountHolder ?? '').trim().slice(0, 100),
        pixKey: (next.pixPt?.pixKey ?? '').trim().slice(0, 140),
        instructions: (next.pixPt?.instructions ?? '').trim().slice(0, 260),
      },
      updatedAt: new Date().toISOString(),
    };

    setPlatformBillingState(updated);
    void savePlatformBillingConfigToCloud(updated).catch(() => {});

    // Sync server-authoritative pricing when Super Admin session token is active
    if (systemToken) {
      void fetch('/api/system/billing-pricing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${systemToken}`,
        },
        body: JSON.stringify({
          monthlyPriceUsd: updated.monthlyPriceUsd,
          monthlyPriceBrl: updated.monthlyPriceBrl,
        }),
      }).catch(() => {});
    }

    logSystemEvent({
      category: 'support',
      severity: 'info',
      action: 'platform_billing_updated',
      summary: `Configuración de cobros SaaS actualizada ($${updated.monthlyPriceUsd} USD / R$ ${updated.monthlyPriceBrl} BRL).`,
      actor: 'Super Admin',
    });
  };

  const submitSubscriptionPayment: AppContextValue['submitSubscriptionPayment'] = (input) => {
    const target = businesses.find((b) => b.id === input.businessId);
    if (!target) return null;
    const now = new Date().toISOString();
    const record: SubscriptionPaymentRecord = {
      id: `subpay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      businessId: target.id,
      businessSlug: target.slug,
      businessName: target.name,
      businessWhatsapp: target.whatsapp,
      billingCycle: input.billingCycle,
      language: input.language,
      amount: Math.max(0, Math.round(input.amount * 100) / 100),
      currencyCode: input.currencyCode,
      method: input.method,
      status: 'pending_review',
      referenceNote: input.referenceNote?.trim().slice(0, 280) || undefined,
      receiptImage: input.receiptImage,
      createdAt: now,
    };
    setSubscriptionPayments((prev) => [record, ...prev]);
    void saveSubscriptionPaymentToCloud(record).catch(() => {});
    logSystemEvent({
      category: 'payment_ai',
      severity: 'info',
      action: 'subscription_payment_submitted',
      summary: `"${target.name}" envió pago de membresía (${input.billingCycle}, ${input.currencyCode} ${record.amount}) por ${input.method}.`,
      businessId: target.id,
      businessName: target.name,
      actor: target.name,
    });
    return record;
  };

  const completeVerifiedStripeSubscription: AppContextValue['completeVerifiedStripeSubscription'] = (
    input
  ) => {
    const target = businesses.find((b) => b.id === input.businessId);
    if (!target) return null;

    // Prevent duplicate processing for the same Stripe session ID
    const existing = subscriptionPayments.find((p) => p.stripeSessionId === input.stripeSessionId);
    if (existing) return existing;

    const now = new Date().toISOString();
    const paidUntil = computeSubscriptionPaidUntil(input.billingCycle, target.subscriptionPaidUntil);
    const record: SubscriptionPaymentRecord = {
      id: `subpay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      businessId: target.id,
      businessSlug: target.slug,
      businessName: target.name,
      businessWhatsapp: target.whatsapp,
      billingCycle: input.billingCycle,
      language: input.language,
      amount: Math.max(0, Math.round(input.amount * 100) / 100),
      currencyCode: input.currencyCode,
      method: 'stripe_checkout',
      status: 'approved',
      stripeSessionId: input.stripeSessionId,
      gatewayRef: input.gatewayRef,
      createdAt: now,
      reviewedAt: now,
      reviewedBy: 'Stripe Automático',
    };

    const updatedBiz: BusinessConfig = {
      ...target,
      status: 'active',
      suspensionReason: undefined,
      subscriptionStatus: 'active',
      billingCycle: input.billingCycle,
      subscriptionPaidUntil: paidUntil,
      updatedAt: now,
    };

    setSubscriptionPayments((prev) => [record, ...prev]);
    setBusinesses((prev) => prev.map((b) => (b.id === target.id ? updatedBiz : b)));
    void saveSubscriptionPaymentToCloud(record).catch(() => {});
    void saveBusinessToCloud(updatedBiz).catch(() => {});
    if (updatedBiz.id !== 'biz-demo') {
      void fetch(`/api/public/businesses/${encodeURIComponent(updatedBiz.slug)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(systemToken ? { Authorization: `Bearer ${systemToken}` } : {}),
        },
        body: JSON.stringify({ pin: updatedBiz.pin, business: updatedBiz }),
      }).catch(() => {});
    }
    logSystemEvent({
      category: 'payment_ai',
      severity: 'info',
      action: 'subscription_stripe_verified',
      summary: `Suscripción de "${target.name}" activada automáticamente por Stripe (${input.billingCycle}, Ref ${input.gatewayRef}).`,
      businessId: target.id,
      businessName: target.name,
      actor: 'Stripe Automático',
    });
    return record;
  };

  const approveSubscriptionPayment = (paymentId: string) => {
    const payment = subscriptionPayments.find((p) => p.id === paymentId);
    if (!payment) return;
    const now = new Date().toISOString();
    const updatedPayment: SubscriptionPaymentRecord = {
      ...payment,
      status: 'approved',
      reviewedAt: now,
      reviewedBy: 'Super Admin',
    };
    setSubscriptionPayments((prev) => prev.map((p) => (p.id === paymentId ? updatedPayment : p)));
    void saveSubscriptionPaymentToCloud(updatedPayment).catch(() => {});

    const target = businesses.find((b) => b.id === payment.businessId);
    if (target) {
      const paidUntil = computeSubscriptionPaidUntil(
        payment.billingCycle,
        target.subscriptionPaidUntil
      );
      const updatedBiz: BusinessConfig = {
        ...target,
        status: 'active',
        suspensionReason: undefined,
        subscriptionStatus: 'active',
        billingCycle: payment.billingCycle,
        subscriptionPaidUntil: paidUntil,
        updatedAt: now,
      };
      setBusinesses((prev) => prev.map((b) => (b.id === target.id ? updatedBiz : b)));
      void saveBusinessToCloud(updatedBiz).catch(() => {});
      if (updatedBiz.id !== 'biz-demo') {
        void fetch(`/api/public/businesses/${encodeURIComponent(updatedBiz.slug)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...(systemToken ? { Authorization: `Bearer ${systemToken}` } : {}),
          },
          body: JSON.stringify({ pin: updatedBiz.pin, business: updatedBiz }),
        }).catch(() => {});
      }
    }

    logSystemEvent({
      category: 'business',
      severity: 'info',
      action: 'subscription_payment_approved',
      summary: `Pago de membresía de "${payment.businessName}" (${payment.billingCycle}, ${payment.currencyCode} ${payment.amount}) aprobado y plan activado.`,
      businessId: payment.businessId,
      businessName: payment.businessName,
      actor: 'Super Admin',
    });
  };

  const rejectSubscriptionPayment = (paymentId: string) => {
    const payment = subscriptionPayments.find((p) => p.id === paymentId);
    if (!payment) return;
    const now = new Date().toISOString();
    const updatedPayment: SubscriptionPaymentRecord = {
      ...payment,
      status: 'rejected',
      reviewedAt: now,
      reviewedBy: 'Super Admin',
    };
    setSubscriptionPayments((prev) => prev.map((p) => (p.id === paymentId ? updatedPayment : p)));
    void saveSubscriptionPaymentToCloud(updatedPayment).catch(() => {});
    logSystemEvent({
      category: 'payment_ai',
      severity: 'warning',
      action: 'subscription_payment_rejected',
      summary: `Pago de membresía de "${payment.businessName}" (${payment.currencyCode} ${payment.amount}) rechazado.`,
      businessId: payment.businessId,
      businessName: payment.businessName,
      actor: 'Super Admin',
    });
  };

  const updateBusinessSubscription = (
    businessId: string,
    status: SubscriptionStatus,
    billingCycle?: BillingCycleId
  ) => {
    const target = businesses.find((b) => b.id === businessId);
    if (!target) return;
    const nowMs = Date.now();
    const resolvedCycle = billingCycle ?? target.billingCycle ?? 'monthly';
    const updated: BusinessConfig = {
      ...target,
      ...(status === 'active' || status === 'trial'
        ? { status: 'active' as const, suspensionReason: undefined }
        : {}),
      subscriptionStatus: status,
      billingCycle: resolvedCycle,
      trialEndsAt:
        status === 'trial'
          ? new Date(nowMs + 7 * 24 * 60 * 60 * 1000).toISOString()
          : target.trialEndsAt,
      subscriptionPaidUntil:
        status === 'active'
          ? computeSubscriptionPaidUntil(resolvedCycle, target.subscriptionPaidUntil, nowMs)
          : target.subscriptionPaidUntil,
      updatedAt: new Date(nowMs).toISOString(),
    };
    setBusinesses((prev) => prev.map((b) => (b.id === businessId ? updated : b)));
    void saveBusinessToCloud(updated).catch(() => {});
    if (updated.id !== 'biz-demo') {
      void fetch(`/api/public/businesses/${encodeURIComponent(updated.slug)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(systemToken ? { Authorization: `Bearer ${systemToken}` } : {}),
        },
        body: JSON.stringify({ pin: updated.pin, business: updated }),
      }).catch(() => {});
    }
    logSystemEvent({
      category: 'business',
      severity: status === 'expired' ? 'warning' : 'info',
      action: `subscription_${status}`,
      summary: `Membresía de "${target.name}" actualizada a ${status.toUpperCase()} (${updated.billingCycle}).`,
      businessId: target.id,
      businessName: target.name,
      actor: 'Super Admin',
    });
  };

  const currentPath = useMemo(() => routeToUrl(route, language), [route, language]);
  const t = useMemo(() => getTranslations(language), [language]);

  const value: AppContextValue = {
    language,
    setLanguage,
    t,
    route,
    notFoundSlug,
    currentPath,
    navigate,
    business,
    appointments,
    paymentHolds,
    payouts,
    businesses,
    allAppointments,
    allPaymentHolds,
    allPayouts,
    invites,
    systemLogs,
    supportSession,
    systemToken,
    setSystemToken,
    pendingSyncCount: syncQueue.length,
    syncNotice,
    dismissSyncNotice,
    firebaseUser,
    firebaseAuthReady,
    cloudSyncActive,
    cloudSyncBusy,
    cloudError,
    connectSuperAdminCloud,
    disconnectSuperAdminCloud,
    syncLocalDataToCloud,
    adminUnlocked,
    setAdminUnlocked,
    panelSession,
    setPanelSession,
    authenticatePanelOnServer,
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
    updateClientNote,
    updateProducts,
    recordCounterProductSale,
    addReservedProductToAppointment,
    removeReservedProductFromAppointment,
    validateSlotAvailability,
    createPaymentHold,
    releasePaymentHold,
    createAppointment,
    rescheduleAppointment,
    updateAppointmentStatus,
    settleAppointmentPayment,
    recordQuickWalkInSale,
    approvePendingPayment,
    rejectPendingPayment,
    markAppointmentNoShow,
    getAppointmentByToken,
    salesWhatsapp,
    setSalesWhatsapp,
    selfServiceSignup,
    setSelfServiceSignup,
    platformBilling,
    updatePlatformBilling,
    subscriptionPayments,
    submitSubscriptionPayment,
    completeVerifiedStripeSubscription,
    approveSubscriptionPayment,
    rejectSubscriptionPayment,
    updateBusinessSubscription,
    logSystemEvent,
    createBusinessInvite,
    revokeBusinessInvite,
    validateInviteToken,
    enterSupportMode,
    exitSupportMode,
    resetBusinessOwnerPin,
    resetProfessionalPin,
    toggleBusinessSuspension,
    deleteBusinessPermanently,
    forceReleaseAppointment,
    forceReleasePaymentHold,
    exportBusinessBackupJson,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider');
  return ctx;
}
