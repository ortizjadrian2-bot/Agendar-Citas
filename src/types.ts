export type AppLanguage = 'es' | 'pt-BR';

export type DayKey = 'lun' | 'mar' | 'mie' | 'jue' | 'vie' | 'sab' | 'dom';

export interface DaySchedule {
  key: DayKey;
  /** JS Date.getDay(): 0 = Domingo, 1 = Lunes ... 6 = Sábado */
  jsDay: number;
  enabled: boolean;
  open: string;  // "09:00"
  close: string; // "20:00"
}

export interface ServiceItem {
  id: string;
  name: string;
  description: string;
  durationMin: number;
  price: number;
}

export interface ProfessionalItem {
  id: string;
  name: string;
  /** 4-digit personal PIN for accessing this professional's own panel */
  pin: string;
  /** Percentage (0-100) of each completed service earned by this professional */
  commissionPercent: number;
  /** Automatic ISO date (YYYY-MM-DD) when the business owner added this professional */
  addedAt: string;
}

export type PanelSession =
  | { role: 'owner' }
  | { role: 'professional'; professionalId: string };

export type EarningsPeriod = 'today' | 'week' | 'biweekly' | 'month';

export interface ProfessionalPayout {
  id: string;
  professionalId: string;
  professionalName: string;
  period: EarningsPeriod;
  startDateISO: string;
  endDateISO: string;
  amountPaid: number;
  completedCount: number;
  paidAt: string;
}

export interface ScheduleBreak {
  id: string;
  label: string;
  start: string; // "13:00"
  end: string;   // "14:00"
}

export type PaymentPolicyType = 'none' | 'fixed_deposit' | 'percent_deposit' | 'no_show_fee';

export type PaymentMethodId = 'card' | 'pix' | 'transfer' | 'cash';

export interface PaymentConfig {
  policy: PaymentPolicyType;
  fixedAmount: number;
  percentAmount: number;
  noShowFeeAmount: number;
  acceptedMethods: PaymentMethodId[];
}

export type BusinessNiche =
  | 'barberia'
  | 'salon_belleza'
  | 'spa_estetica'
  | 'clinica_salud'
  | 'fitness_entrenamiento'
  | 'tatuajes_arte';

export interface BlockedSlot {
  id: string;
  dateISO: string; // YYYY-MM-DD
  start: string;   // "16:00"
  end: string;     // "17:00"
  reason: string;
  professionalName?: string;
}

export type AlertToneId = 'chime' | 'bell' | 'pulse';

export interface NotificationSettings {
  soundEnabled: boolean;
  vibrateEnabled: boolean;
  browserPushEnabled: boolean;
  notifyNewBooking: boolean;
  notifyReschedule: boolean;
  notifyCancellation: boolean;
  tone: AlertToneId;
}

export type AdminNotificationType = 'new_booking' | 'rescheduled' | 'cancelled';

export interface AdminNotification {
  id: string;
  type: AdminNotificationType;
  title: string;
  body: string;
  appointmentToken?: string;
  createdAt: string;
  read: boolean;
}

export interface BusinessConfig {
  id: string;
  slug: string;
  niche: BusinessNiche;
  name: string;
  category: string;
  address: string;
  whatsappCountryCode: string;
  whatsappNumber: string;
  whatsapp: string;
  timezone: string;
  pin: string;
  cancelLimitHours: number;
  hasProfessionals: boolean;
  professionals: ProfessionalItem[];
  hasBreak: boolean;
  breaks: ScheduleBreak[];
  blockedSlots: BlockedSlot[];
  payment: PaymentConfig;
  notifications?: NotificationSettings;
  coverImage: string;
  detailImage: string;
  hours: DaySchedule[];
  services: ServiceItem[];
}

export type AppointmentStatus =
  | 'confirmada'
  | 'reagendada'
  | 'completada'
  | 'no_show'
  | 'cancelada';

export type AppointmentPaymentStatus = 'none' | 'deposit_paid' | 'no_show_authorized';

export type BookingSourceRole = 'client' | 'owner' | 'professional';

export interface BookingOrigin {
  role: BookingSourceRole;
  actorName?: string;
}

export interface Appointment {
  id: string;
  token: string;
  businessSlug: string;
  serviceId: string;
  serviceIds: string[];
  serviceName: string;
  serviceNames: string[];
  durationMin: number;
  price: number;
  dateISO: string; // YYYY-MM-DD
  time: string;    // "09:00"
  endTime: string; // "10:30"
  clientName: string;
  clientWhatsapp: string;
  professionalName?: string;
  bookedBy?: BookingOrigin;
  paymentStatus: AppointmentPaymentStatus;
  paidAmount?: number;
  paymentMethod?: PaymentMethodId;
  noShowCharged?: boolean;
  isManual?: boolean;
  status: AppointmentStatus;
  createdAt: string;
  previousDateISO?: string;
  previousTime?: string;
}

export interface PaymentHold {
  id: string;
  businessSlug: string;
  dateISO: string;
  time: string;
  endTime: string;
  durationMin: number;
  professionalName?: string;
  clientName: string;
  clientWhatsapp: string;
  serviceName: string;
  price: number;
  dueNow: number;
  createdAt: string;
  expiresAt: string;
}

export type BookingConflictReason =
  | 'past_time'
  | 'slot_booked'
  | 'slot_held'
  | 'slot_blocked'
  | 'duplicate_slot'
  | 'daily_limit';

export type AppRoute =
  | { screen: 'crear' }
  | { screen: 'admin' }
  | { screen: 'booking'; slug: string; rescheduleToken?: string }
  | { screen: 'magic'; token: string };
