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
  /** Optional profile photo (data URL or image URL) shown in admin & public booking */
  image?: string;
}

export type ProductImageFitMode = 'studio' | 'cover';

export interface ProductItem {
  id: string;
  name: string;
  description?: string;
  price: number;
  stock: number;
  /** Primary auto-formatted 4:3 studio JPEG data URL or image URL */
  image?: string;
  /** Optional multi-photo gallery (2-5 frames) auto-played as a looping GIF-style reel */
  images?: string[];
  /** Auto-play interval in milliseconds when 2+ photos are present (default 2400ms) */
  reelIntervalMs?: number;
  imageMode?: ProductImageFitMode;
  active: boolean;
  soldCount?: number;
  createdAt?: string;
}

export interface ReservedProductItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  image?: string;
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
  /** Optional profile photo (data URL or image URL) shown in Team, Booking & Professional panel */
  avatar?: string;
}

export type PanelSession =
  | { role: 'owner' }
  | { role: 'professional'; professionalId: string };

export type EarningsPeriod = 'today' | 'week' | 'biweekly' | 'month';

export interface ProfessionalPayout {
  id: string;
  businessId?: string;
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

export type PaymentPolicyType = 'none' | 'fixed_deposit' | 'percent_deposit';

export type PaymentMethodId = 'card' | 'pix' | 'transfer' | 'cash';

export type PaymentVerificationMode = 'hybrid' | 'ai_receipt' | 'gateway_auto';

export interface PaymentBankDetails {
  bankName: string;
  accountHolder: string;
  accountIdentifier: string;
  instructions?: string;
  stripePaymentLink?: string;
  stripeConnectAccountId?: string;
}

export type ReceiptVerdict = 'verified' | 'needs_review' | 'rejected';

export interface ReceiptVerificationResult {
  verdict: ReceiptVerdict;
  isPaymentReceipt: boolean;
  paymentCompleted: boolean;
  amountMatches: boolean;
  recipientMatches: boolean;
  confidence: number;
  detectedAmount: number | null;
  detectedCurrency: string | null;
  detectedBankOrApp: string | null;
  detectedRecipient: string | null;
  detectedReference: string | null;
  pixEndToEndId?: string | null;
  detectedDateText: string | null;
  reason: string;
  redFlags: string[];
  receiptHash: string;
  checkedAt: string;
}

export interface PaymentConfig {
  policy: PaymentPolicyType;
  fixedAmount: number;
  percentAmount: number;
  acceptedMethods: PaymentMethodId[];
  verificationMode?: PaymentVerificationMode;
  aiAutoApprove?: boolean;
  bankDetails?: PaymentBankDetails;
}

export type BusinessNiche =
  | 'barberia'
  | 'salon_unas'
  | 'estetica_pestanas'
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

export type AutomationFlowId =
  | 'whatsapp_meta'
  | 'email_resend'
  | 'google_review'
  | 'client_reactivation'
  | 'custom_webhook';

export type AutomationEventType =
  | 'appointment.created'
  | 'appointment.rescheduled'
  | 'appointment.cancelled'
  | 'appointment.completed'
  | 'appointment.reminder_2h'
  | 'client.reactivation'
  | 'turno.test';

export type AutomationDeliveryChannel = 'whatsapp_meta' | 'email_resend';

export interface WhatsAppMetaFlowConfig {
  enabled: boolean;
  phoneNumberId?: string;
  /** Stored encrypted at rest on server; masked when returned to UI */
  accessToken?: string;
  hasAccessToken?: boolean;
  templateConfirmation?: string;
  templateReminder?: string;
  templateCancellation?: string;
  templateLanguageCode?: string;
  sendOnCreated?: boolean;
  sendReminder2h?: boolean;
  sendOnCancelled?: boolean;
}

export interface EmailResendFlowConfig {
  enabled: boolean;
  /** Stored encrypted at rest on server; masked when returned to UI */
  apiKey?: string;
  hasApiKey?: boolean;
  fromEmail?: string;
  fromName?: string;
  sendOnCreated?: boolean;
  sendOnRescheduled?: boolean;
  sendOnCancelled?: boolean;
  sendReminder2h?: boolean;
}

export interface GoogleReviewFlowConfig {
  enabled: boolean;
  googleReviewUrl?: string;
  delayMinutes?: number;
  channel?: AutomationDeliveryChannel;
  customMessage?: string;
}

export interface ClientReactivationFlowConfig {
  enabled: boolean;
  inactiveDays?: number;
  channel?: AutomationDeliveryChannel;
  customMessage?: string;
  lastRunAt?: string;
}

export interface CustomWebhookFlowConfig {
  enabled: boolean;
  url?: string;
  /** Stored encrypted at rest on server; masked when returned to UI */
  secret?: string;
  hasSecret?: boolean;
  events?: Partial<Record<AutomationEventType, boolean>>;
}

export interface BusinessAutomationConfig {
  flows: {
    whatsapp_meta?: WhatsAppMetaFlowConfig;
    email_resend?: EmailResendFlowConfig;
    google_review?: GoogleReviewFlowConfig;
    client_reactivation?: ClientReactivationFlowConfig;
    custom_webhook?: CustomWebhookFlowConfig;
  };
  updatedAt?: string;
}

export interface AutomationDeliveryLog {
  id: string;
  businessId: string;
  flowId: AutomationFlowId;
  event: AutomationEventType;
  mode: 'n8n_vps' | 'direct_api' | 'custom_webhook';
  ok: boolean;
  statusCode?: number;
  message: string;
  targetSummary?: string;
  createdAt: string;
}

export interface NotificationSettings {
  soundEnabled: boolean;
  vibrateEnabled: boolean;
  browserPushEnabled: boolean;
  notifyNewBooking: boolean;
  notifyReschedule: boolean;
  notifyCancellation: boolean;
  tone: AlertToneId;
}

export type AdminNotificationType = 'new_booking' | 'rescheduled' | 'cancelled' | 'payment_review';

export interface AdminNotification {
  id: string;
  businessId?: string;
  type: AdminNotificationType;
  title: string;
  body: string;
  appointmentToken?: string;
  createdAt: string;
  read: boolean;
}

export type BusinessStatus = 'active' | 'suspended';
export type BillingCycleId = 'monthly' | 'quarterly' | 'semiannual' | 'annual';
export type SubscriptionStatus = 'trial' | 'active' | 'expired';

export type BusinessLandingTemplateId = 'basic' | 'editorial' | 'modern' | 'minimal' | 'bento' | 'luxe';

/** Optional public presentation page shown before the booking flow. Off by default. */
export interface BusinessLandingConfig {
  enabled: boolean;
  templateStyle?: BusinessLandingTemplateId;
  headline?: string;
  subheadline?: string;
  ctaLabel?: string;
  aboutTitle?: string;
  aboutText?: string;
  highlights?: string[];
  heroImage?: string;
  galleryImages?: string[];
  instagramHandle?: string;
  googleMapsUrl?: string;
  brandAccentColor?: string;
}

/**
 * Photo caps shared by the server, the cloud sync and the editor.
 * They keep every accepted landing photo inside the Firestore document.
 */
export const LANDING_PHOTO_LIMITS = {
  heroImage: 240_000,
  galleryImage: 120_000,
  galleryTotal: 240_000,
} as const;

/** What the editor produces. It stays inside the same caps as the server. */
export const LANDING_PHOTO_TARGETS = {
  heroImage: LANDING_PHOTO_LIMITS.heroImage,
  galleryImage: Math.floor(LANDING_PHOTO_LIMITS.galleryTotal / 3),
} as const;

/** Keeps up to 3 gallery photos inside the shared per-photo and total caps. */
export function limitLandingGalleryPhotos(images: string[]): string[] {
  const kept: string[] = [];
  let budget = LANDING_PHOTO_LIMITS.galleryTotal;
  for (const image of images) {
    if (!image || image.length > LANDING_PHOTO_LIMITS.galleryImage) continue;
    if (image.length > budget) continue;
    kept.push(image);
    budget -= image.length;
    if (kept.length === 3) break;
  }
  return kept;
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
  language?: AppLanguage;
  status?: BusinessStatus;
  suspensionReason?: string;
  inviteToken?: string;
  ownerNote?: string;
  billingCycle?: BillingCycleId;
  subscriptionStatus?: SubscriptionStatus;
  trialEndsAt?: string;
  subscriptionPaidUntil?: string;
  createdAt?: string;
  updatedAt?: string;
  pin: string;
  cancelLimitHours: number;
  hasProfessionals: boolean;
  professionals: ProfessionalItem[];
  hasBreak: boolean;
  breaks: ScheduleBreak[];
  blockedSlots: BlockedSlot[];
  payment: PaymentConfig;
  notifications?: NotificationSettings;
  /** Optional opt-in n8n / official API automations (private to owner; never exposed publicly) */
  automations?: BusinessAutomationConfig;
  /** Safe public flag derived from automations.flows.email_resend.enabled */
  collectClientEmail?: boolean;
  coverImage: string;
  detailImage: string;
  hours: DaySchedule[];
  services: ServiceItem[];
  /** Optional retail product storefront toggle & inventory catalog */
  hasProducts?: boolean;
  products?: ProductItem[];
  /** Private owner notes per client (keyed by normalized WhatsApp digits or lowercase name) */
  clientNotes?: Record<string, string>;
  /** Optional public landing page. Absent or disabled = direct booking, same as today. */
  landingPage?: BusinessLandingConfig;
  /** True when auto-generated from the Prospection Radar to send as a live sales demo. */
  isProspectDemo?: boolean;
  /** Optional expiration ISO timestamp for temporary prospect demos. */
  prospectDemoExpiresAt?: string;
  /** Optional commercial WhatsApp digits shown on the prospect demo preview bar. */
  prospectSalesWhatsapp?: string;
}

export interface PlatformBillingConfig {
  monthlyPriceUsd: number;
  monthlyPriceBrl: number;
  enableStripeCheckout: boolean;
  stripeLinksEs: Partial<Record<BillingCycleId, string>>;
  stripeLinksPt: Partial<Record<BillingCycleId, string>>;
  bankEs: {
    bankName: string;
    accountHolder: string;
    accountIdentifier: string;
    instructions: string;
  };
  pixPt: {
    bankName: string;
    accountHolder: string;
    pixKey: string;
    instructions: string;
  };
  updatedAt: string;
}

export type SubscriptionPaymentMethod = 'stripe_checkout' | 'stripe_link' | 'bank_transfer' | 'pix';
export type SubscriptionPaymentStatus = 'pending_review' | 'approved' | 'rejected';

export interface SubscriptionPaymentRecord {
  id: string;
  businessId: string;
  businessSlug: string;
  businessName: string;
  businessWhatsapp?: string;
  billingCycle: BillingCycleId;
  language: AppLanguage;
  amount: number;
  currencyCode: 'USD' | 'BRL';
  method: SubscriptionPaymentMethod;
  status: SubscriptionPaymentStatus;
  referenceNote?: string;
  receiptImage?: string;
  stripeSessionId?: string;
  gatewayRef?: string;
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export type BusinessInviteStatus = 'available' | 'used' | 'revoked';

export interface BusinessInvite {
  token: string;
  prospectName: string;
  prospectWhatsapp?: string;
  language: AppLanguage;
  note?: string;
  status: BusinessInviteStatus;
  createdAt: string;
  expiresAt: string;
  usedByBusinessId?: string;
  usedByBusinessName?: string;
  usedAt?: string;
}

export type SystemLogCategory = 'business' | 'invite' | 'booking' | 'payment_ai' | 'support';
export type SystemLogSeverity = 'info' | 'warning' | 'critical';

export type ProspectStatus = 'new' | 'contacted' | 'negotiating' | 'closed' | 'discarded';
export type ProspectDataSource = 'osm' | 'google_places' | 'gosom' | 'manual';

export interface ProspectLead {
  id: string;
  externalId?: string;
  name: string;
  niche: BusinessNiche;
  city: string;
  address: string;
  phone?: string;
  hasWebsite: boolean;
  websiteUrl?: string;
  googleMapsUrl?: string;
  rating?: number;
  reviewCount?: number;
  openingHoursText?: string;
  parsedHours?: DaySchedule[];
  instagramHandle?: string;
  photoUrl?: string;
  galleryPhotos?: string[];
  description?: string;
  extractedServices?: string[];
  phoneType?: 'mobile' | 'landline' | 'unknown';
  isMobileWhatsapp?: boolean;
  websiteAudit?: {
    status: 'none' | 'linktree_only' | 'broken' | 'no_ssl' | 'no_booking' | 'has_booking';
    label: string;
  };
  brandAccentColor?: string;
  opportunityScore: number;
  source: ProspectDataSource;
  status: ProspectStatus;
  language: AppLanguage;
  demoSlug?: string;
  demoBusinessId?: string;
  demoTemplateStyle?: BusinessLandingTemplateId;
  notes?: string;
  lastContactedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProspectWhatsAppScriptVariant {
  id: string;
  title: string;
  body: string;
}

export interface ProspectObjectionReply {
  objection: string;
  reply: string;
}

export interface ProspectPitchBundle {
  scripts: ProspectWhatsAppScriptVariant[];
  objections: ProspectObjectionReply[];
}

export interface SystemLogEntry {
  id: string;
  category: SystemLogCategory;
  severity: SystemLogSeverity;
  action: string;
  summary: string;
  businessId?: string;
  businessName?: string;
  actor: string;
  createdAt: string;
}

export interface SupportSession {
  active: boolean;
  businessId: string;
  businessName: string;
  startedAt: string;
}

export type AppointmentStatus =
  | 'pendiente_pago'
  | 'confirmada'
  | 'reagendada'
  | 'completada'
  | 'no_show'
  | 'cancelada';

export type AppointmentPaymentStatus = 'none' | 'pending_review' | 'deposit_paid' | 'paid_in_full';

export type BookingSourceRole = 'client' | 'owner' | 'professional';

export interface BookingOrigin {
  role: BookingSourceRole;
  actorName?: string;
}

export interface Appointment {
  id: string;
  token: string;
  businessId?: string;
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
  clientEmail?: string;
  professionalName?: string;
  bookedBy?: BookingOrigin;
  paymentStatus: AppointmentPaymentStatus;
  paidAmount?: number;
  paymentMethod?: PaymentMethodId;
  receiptImage?: string;
  receiptVerification?: ReceiptVerificationResult;
  paymentGatewayRef?: string;
  isManual?: boolean;
  status: AppointmentStatus;
  createdAt: string;
  previousDateISO?: string;
  previousTime?: string;
  /** Optional retail products reserved by client to pick up at appointment */
  reservedProducts?: ReservedProductItem[];
  productsTotal?: number;
  /** In-chair POS settlement metadata when collected from Owner or Professional phone */
  settledAt?: string;
  settledBy?: string;
  settlementMethod?: PaymentMethodId;
  settlementAmount?: number;
  discountAmount?: number;
  tipAmount?: number;
}

export interface PaymentHold {
  id: string;
  businessId?: string;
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

export type ChatChannel = 'owner_client' | 'owner_admin';
export type ChatSenderRole = 'client' | 'owner' | 'super_admin';

export interface ChatMessage {
  id: string;
  threadId: string;
  channel: ChatChannel;
  businessId: string;
  businessSlug: string;
  appointmentToken?: string;
  clientKey?: string;
  senderRole: ChatSenderRole;
  senderName: string;
  text: string;
  createdAt: string;
}

export interface ChatThread {
  id: string;
  channel: ChatChannel;
  businessId: string;
  businessSlug: string;
  businessName: string;
  appointmentToken?: string;
  clientKey?: string;
  clientName?: string;
  clientWhatsapp?: string;
  lastMessageText: string;
  lastMessageAt: string;
  lastSenderRole: ChatSenderRole;
  unreadByOwner: number;
  unreadByClient: number;
  unreadByAdmin: number;
  createdAt: string;
  updatedAt: string;
}

export type AppRoute =
  | { screen: 'landing'; utmSource?: string }
  | { screen: 'sistema' }
  | { screen: 'crear'; inviteToken?: string; plan?: BillingCycleId; skipIntro?: boolean }
  | { screen: 'admin'; slug?: string }
  | { screen: 'booking'; slug: string; rescheduleToken?: string; startInBooking?: boolean }
  | { screen: 'magic'; token: string };
