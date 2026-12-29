import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import helmet from 'helmet';
import path from 'path';
import sharp from 'sharp';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  confirmGatewayPayment,
  getConfiguredAiProvidersSummary,
  PaymentVerificationError,
  registerUsedReceiptHash,
  verifyPaymentReceiptWithAI,
} from './server/paymentVerifierService';
import {
  createMercadoPagoPixPayment,
  getMercadoPagoPixStatus,
  isMercadoPagoConfigured,
  processMercadoPagoWebhook,
} from './server/mercadoPagoService';
import {
  createPlatformSubscriptionCheckoutSession,
  createStripeCheckoutSession,
  getStripeSessionStatus,
  isStripeConfigured,
  processStripeWebhook,
} from './server/stripeService';
import {
  authenticateSystemPasscode,
  claimInitialSystemPasscode,
  getSystemAuthMode,
  revokeSystemBearerToken,
  verifySystemBearerToken,
} from './server/systemAuthService';
import { getServerState, scheduleStatePersist } from './server/stateStore';
import {
  appendTenantLog,
  buildPublicBusinessProjection,
  checkSlotConflictOnServer,
  evaluateBusinessSubscription,
  findBusinessBySlug,
  getTenantStore,
  pruneExpiredHolds,
  sanitizeLandingConfig,
  scheduleTenantPersist,
} from './server/tenantStore';
import {
  buildBusinessOgImage,
  getPublicBaseUrl,
  injectSeoIntoHtml,
  renderBusinessHead,
  renderRobotsTxt,
  renderSeoNotFoundHtml,
  renderSitemapXml,
  type SeoPageMode,
} from './server/seoService';
import { buildAppointmentIcs } from './server/calendarIcsService';
import {
  extractBrandAccentColor,
  generateLocalizedServicesWithAI,
} from './server/prospectEnrichmentService';
import { enhanceProductPhotoInStudio, type StudioBackdropStyle } from './server/photoStudioService';
import {
  appendChatMessageOnServer,
  getChatStore,
  listChatThreadsOnServer,
  markChatThreadReadOnServer,
} from './server/chatStore';
import { logger } from './server/logger';
import {
  externalizeBusinessImages,
  resolveSafeMediaPath,
} from './server/mediaStorageService';
import { generateRecurringDates, type RecurrenceFrequency } from './server/recurrenceService';
import {
  mergeEncryptedAutomations,
  sanitizeBusinessForOwnerResponse,
} from './server/automationCrypto';
import {
  dispatchAutomationEvent,
  getAutomationLogs,
  isN8nVpsConfigured,
  runClientReactivationCampaign,
  testAutomationFlow,
} from './server/automationDispatcher';
import { startReminderScheduler, stopReminderScheduler } from './server/reminderScheduler';
import { getSqliteHealthInfo } from './server/sqliteDb';
import {
  getVapidPublicKey,
  sendPushToBusiness,
  subscribeBusinessPush,
  unsubscribeBusinessPush,
} from './server/webPushService';
import {
  parseBodyOr400,
  prospectCreateDemoSchema,
  prospectCreateRequestSchema,
  prospectPatchRequestSchema,
  prospectRadarRequestSchema,
  prospectSettingsSchema,
  pushSubscribeSchema,
  pushTestSchema,
  pushUnsubscribeSchema,
  systemAuthPasscodeSchema,
} from './server/validationSchemas';
import { translateLandingContent } from './server/landingTranslateService';
import {
  buildProspectDemoBusiness,
  buildWhatsAppPitchBundle,
  cleanPhoneDigits,
  computeOpportunityScore,
  searchProspectsOnRadar,
} from './server/prospectRadarService';
import { BASE_MONTHLY_PRICE, calculatePlanPricing } from './src/config/pricing';
import type {
  AppLanguage,
  Appointment,
  AutomationFlowId,
  BillingCycleId,
  BusinessConfig,
  BusinessLandingTemplateId,
  BusinessNiche,
  PaymentHold,
  PaymentMethodId,
  ProspectLead,
  ProspectStatus,
} from './src/types';

// Authoritative server-side monthly base prices (modifiable ONLY by verified Super Admin, persisted)
const persistedBasePrices = getServerState().subscriptionBasePrices;
let serverSubscriptionBasePrices = {
  usd:
    persistedBasePrices && persistedBasePrices.usd !== 29
      ? persistedBasePrices.usd
      : BASE_MONTHLY_PRICE.es.amount,
  brl: persistedBasePrices ? persistedBasePrices.brl : BASE_MONTHLY_PRICE['pt-BR'].amount,
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Per-IP sliding window rate limiter for payment & AI receipt verification endpoints (12 req / minute)
const paymentRateBuckets = new Map<string, number[]>();
const systemAuthRateBuckets = new Map<string, number[]>();
const businessSignupRateBuckets = new Map<string, number[]>();
const pinAuthRateBuckets = new Map<string, number[]>();
const panelSyncRateBuckets = new Map<string, number[]>();
const translateRateBuckets = new Map<string, number[]>();
const studioEnhanceRateBuckets = new Map<string, number[]>();
const chatMessageRateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const SIGNUP_WINDOW_MS = 60 * 60_000;
const PAYMENT_RATE_MAX_REQUESTS = 12;
const SYSTEM_AUTH_MAX_REQUESTS = 6;
const SIGNUP_RATE_MAX_REQUESTS = 10;
const PIN_AUTH_MAX_REQUESTS = 10;
const PANEL_SYNC_MAX_REQUESTS = 60;
const TRANSLATE_RATE_MAX_REQUESTS = 20;
const STUDIO_ENHANCE_MAX_REQUESTS = 10;
const CHAT_MESSAGE_MAX_REQUESTS = 30;

const MAX_RATE_BUCKET_IPS = 5000;

function isRateLimited(
  ip: string,
  buckets = paymentRateBuckets,
  maxRequests = PAYMENT_RATE_MAX_REQUESTS,
  windowMs = RATE_WINDOW_MS
): boolean {
  const now = Date.now();
  const timestamps = (buckets.get(ip) ?? []).filter((ts) => now - ts < windowMs);
  if (timestamps.length >= maxRequests) {
    buckets.set(ip, timestamps);
    return true;
  }
  if (!buckets.has(ip) && buckets.size >= MAX_RATE_BUCKET_IPS) {
    const oldestIp = buckets.keys().next().value;
    if (oldestIp !== undefined) buckets.delete(oldestIp);
  }
  timestamps.push(now);
  buckets.set(ip, timestamps);
  return false;
}

function sanitizeChatIdFragment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
}

function extractHeaderString(req: express.Request, name: string): string {
  const val = req.headers[name.toLowerCase()];
  if (typeof val === 'string') return val.trim();
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0].trim();
  return '';
}

function extractBusinessPin(req: express.Request): string {
  const fromHeader = extractHeaderString(req, 'x-business-pin');
  if (fromHeader) return fromHeader;
  const body = req.body as Record<string, unknown> | undefined;
  return typeof body?.pin === 'string' ? body.pin.trim() : '';
}

function extractAppointmentToken(req: express.Request): string {
  const fromHeader = extractHeaderString(req, 'x-appointment-token');
  if (fromHeader) return fromHeader;
  const body = req.body as Record<string, unknown> | undefined;
  return typeof body?.appointmentToken === 'string' ? body.appointmentToken.trim() : '';
}

function findBusinessByIdOrSlug(idOrSlug: string): BusinessConfig | undefined {
  const clean = idOrSlug.trim();
  if (!clean) return undefined;
  const store = getTenantStore();
  return store.businesses[clean] ?? findBusinessBySlug(clean);
}

function verifyBusinessOwnerAccess(
  req: express.Request,
  businessIdOrSlug: string
):
  | { ok: true; isSuperAdmin: boolean; business?: BusinessConfig }
  | { ok: false; statusCode: number; error: string; code: string } {
  if (verifySystemBearerToken(req.headers.authorization)) {
    return {
      ok: true,
      isSuperAdmin: true,
      business: businessIdOrSlug ? findBusinessByIdOrSlug(businessIdOrSlug) : undefined,
    };
  }

  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const biz = findBusinessByIdOrSlug(businessIdOrSlug);
  const pin = extractBusinessPin(req);

  if (!pin) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Autenticación de dueño requerida.',
      code: 'UNAUTHORIZED',
    };
  }

  // Check brute-force bucket before validating PIN
  const now = Date.now();
  const recentFailures = (pinAuthRateBuckets.get(clientIp) ?? []).filter(
    (ts) => now - ts < RATE_WINDOW_MS
  );
  if (recentFailures.length >= PIN_AUTH_MAX_REQUESTS) {
    return {
      ok: false,
      statusCode: 429,
      error: 'Demasiados intentos de PIN. Espera un minuto.',
      code: 'RATE_LIMITED',
    };
  }

  if (!biz || pin !== biz.pin) {
    isRateLimited(clientIp, pinAuthRateBuckets, PIN_AUTH_MAX_REQUESTS);
    return {
      ok: false,
      statusCode: 401,
      error: 'PIN de dueño inválido o negocio no autorizado.',
      code: 'UNAUTHORIZED',
    };
  }

  return { ok: true, isSuperAdmin: false, business: biz };
}

function resolveChatThreadOwnership(threadId: string): {
  businessId?: string;
  appointmentToken?: string;
} {
  const chatStore = getChatStore();
  const existing = chatStore.threads[threadId];
  if (existing) {
    return {
      businessId: existing.businessId,
      appointmentToken: existing.appointmentToken,
    };
  }

  if (threadId.startsWith('support_')) {
    const bizFragment = threadId.slice('support_'.length);
    const tenantStore = getTenantStore();
    const matchedBiz =
      tenantStore.businesses[bizFragment] ??
      Object.values(tenantStore.businesses).find(
        (b) => sanitizeChatIdFragment(b.id) === bizFragment
      );
    if (matchedBiz) {
      return { businessId: matchedBiz.id };
    }
  }

  if (threadId.startsWith('apt_')) {
    const tokenFragment = threadId.slice('apt_'.length);
    const tenantStore = getTenantStore();
    const direct = tenantStore.appointments[tokenFragment];
    if (direct) {
      return { businessId: direct.businessId, appointmentToken: direct.token };
    }
    const matchedApt = Object.values(tenantStore.appointments).find(
      (a) => sanitizeChatIdFragment(a.token) === tokenFragment
    );
    if (matchedApt) {
      return { businessId: matchedApt.businessId, appointmentToken: matchedApt.token };
    }
  }

  return {};
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers powered by helmet + backward-compat .jpg -> .webp redirect
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      frameguard: { action: 'sameorigin' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })
  );
  app.use((req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    // Backward-compatibility redirect for legacy saved business URLs pointing to old .jpg hero assets
    if (req.method === 'GET' && /^\/src\/assets\/images\/[^/]+\.jpg$/i.test(req.path)) {
      res.redirect(301, req.path.replace(/\.jpg$/i, '.webp'));
      return;
    }
    next();
  });

  // Stripe Webhook MUST receive raw body bytes for HMAC-SHA256 signature verification
  app.post(
    '/api/webhooks/stripe',
    express.raw({ type: 'application/json', limit: '256kb' }),
    async (req, res) => {
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body.toString('utf8')
        : typeof req.body === 'string'
          ? req.body
          : '';
      const stripeSignature =
        typeof req.headers['stripe-signature'] === 'string'
          ? req.headers['stripe-signature']
          : undefined;
      try {
        const result = await processStripeWebhook({ rawBody, stripeSignature });
        res.status(200).json(result);
      } catch (err: unknown) {
        if (err instanceof PaymentVerificationError) {
          res.status(err.statusCode).json({ error: err.message, code: err.code });
          return;
        }
        res.status(500).json({ error: 'Stripe webhook processing error.' });
      }
    }
  );

  // Larger JSON cap ONLY for receipt image verification; keep all other routes tight at 256kb
  app.post('/api/payments/verify-receipt', express.json({ limit: '2.5mb' }), async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Demasiados intentos seguidos. Espera un minuto antes de subir otro comprobante.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl : '';
    const expectedAmount = Number(body.expectedAmount);
    const currencySymbol = typeof body.currencySymbol === 'string' ? body.currencySymbol.slice(0, 6) : '$';
    const businessName = typeof body.businessName === 'string' ? body.businessName.trim().slice(0, 100) : '';
    const accountHolder = typeof body.accountHolder === 'string' ? body.accountHolder.trim().slice(0, 100) : undefined;
    const accountIdentifier = typeof body.accountIdentifier === 'string' ? body.accountIdentifier.trim().slice(0, 120) : undefined;
    const bankName = typeof body.bankName === 'string' ? body.bankName.trim().slice(0, 80) : undefined;
    const rawMethod = body.paymentMethod;
    const paymentMethod: PaymentMethodId =
      rawMethod === 'pix' || rawMethod === 'card' || rawMethod === 'cash' ? rawMethod : 'transfer';
    const language = body.language === 'pt-BR' ? 'pt-BR' : 'es';
    const todayISO =
      typeof body.todayISO === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.todayISO)
        ? body.todayISO
        : new Date().toISOString().slice(0, 10);
    const clientKnownHashes = Array.isArray(body.clientKnownHashes)
      ? body.clientKnownHashes
          .filter((h): h is string => typeof h === 'string' && /^[a-f0-9]{64}$/.test(h))
          .slice(0, 200)
      : undefined;
    const clientKnownE2eIds = Array.isArray(body.clientKnownE2eIds)
      ? body.clientKnownE2eIds
          .filter((id): id is string => typeof id === 'string' && id.trim().length >= 20 && id.trim().length <= 44)
          .slice(0, 200)
      : undefined;

    if (!Number.isFinite(expectedAmount) || expectedAmount <= 0 || expectedAmount > 1_000_000) {
      res.status(400).json({ error: 'Monto esperado inválido.', code: 'BAD_REQUEST' });
      return;
    }

    try {
      const result = await verifyPaymentReceiptWithAI({
        imageDataUrl,
        expectedAmount,
        currencySymbol,
        businessName: businessName || 'Negocio',
        accountHolder,
        accountIdentifier,
        bankName,
        paymentMethod,
        language,
        todayISO,
        clientKnownHashes,
        clientKnownE2eIds,
      });
      res.json(result);
    } catch (err: unknown) {
      if (err instanceof PaymentVerificationError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: 'Error inesperado al analizar el comprobante.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  // Business writes carry photos, so mount their larger parser first. The
  // second parser skips bodies that are already parsed.
  app.use('/api/public/businesses', express.json({ limit: '8mb' }));
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      env: IS_PROD ? 'production' : 'development',
      storage: getSqliteHealthInfo(),
      ai: getConfiguredAiProvidersSummary(),
      gateways: {
        stripe: isStripeConfigured(),
        mercadoPago: isMercadoPagoConfigured(),
      },
    });
  });

  // RFC-5545 recurring dates preview powered by rrule.js
  app.post('/api/public/appointments/recurring-preview', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const startDateISO = typeof body.startDateISO === 'string' ? body.startDateISO.trim() : '';
    const freqRaw = typeof body.frequency === 'string' ? body.frequency : 'weekly';
    const frequency: RecurrenceFrequency =
      freqRaw === 'biweekly' || freqRaw === 'monthly' ? freqRaw : 'weekly';
    const count = typeof body.count === 'number' ? body.count : 4;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDateISO)) {
      res.status(400).json({ error: 'startDateISO debe tener formato YYYY-MM-DD.' });
      return;
    }
    const dates = generateRecurringDates({ startDateISO, frequency, count });
    res.json({ ok: true, frequency, dates });
  });

  // Serve deduplicated .webp media assets extracted from business configs
  app.get('/api/media/:filename', (req, res) => {
    const safePath = resolveSafeMediaPath(String(req.params.filename ?? ''));
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(safePath);
  });

  // Standard RFC-5545 .ics calendar download powered by adamgibbons/ics
  app.get('/api/public/appointments/:token/calendar.ics', (req, res) => {
    const token = String(req.params.token ?? '').trim();
    const store = getTenantStore();
    const apt = store.appointments[token];
    if (!apt) {
      res.status(404).json({ error: 'Cita no encontrada.' });
      return;
    }
    const biz =
      findBusinessBySlug(apt.businessSlug) ??
      Object.values(store.businesses).find((b) => b.id === apt.businessId);
    if (!biz) {
      res.status(404).json({ error: 'Negocio no encontrado.' });
      return;
    }
    try {
      const magicPassUrl = `${getPublicBaseUrl(req)}/c/${encodeURIComponent(apt.token)}`;
      const icsBody = buildAppointmentIcs({
        appointment: apt,
        business: biz,
        magicPassUrl,
      });
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="turno-${biz.slug}-${apt.dateISO}.ics"`
      );
      res.status(200).send(icsBody);
    } catch {
      res.status(500).json({ error: 'No se pudo generar el archivo .ics.' });
    }
  });

  // Auto-Estudio IA: removes background with rembg (u2netp) + studio lighting/backdrop with Sharp
  app.post('/api/studio/enhance', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp, studioEnhanceRateBuckets, STUDIO_ENHANCE_MAX_REQUESTS)) {
      res.status(429).json({
        error: 'Demasiadas solicitudes de Auto-Estudio IA. Espera un minuto.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      imageDataUrl?: unknown;
      backdrop?: unknown;
      businessId?: unknown;
      businessSlug?: unknown;
    };
    const targetBizRef =
      (typeof body.businessId === 'string' && body.businessId.trim()) ||
      (typeof body.businessSlug === 'string' && body.businessSlug.trim()) ||
      extractHeaderString(req, 'x-business-id');
    const auth = verifyBusinessOwnerAccess(req, targetBizRef);
    if (!auth.ok) {
      res.status(auth.statusCode).json({ error: auth.error, code: auth.code });
      return;
    }

    if (typeof body.imageDataUrl !== 'string' || !body.imageDataUrl.startsWith('data:image/')) {
      res.status(400).json({ error: 'Debes enviar una imagen válida en base64.' });
      return;
    }
    if (body.imageDataUrl.length > 3_000_000) {
      res.status(413).json({
        error: 'La imagen es demasiado grande para Auto-Estudio IA.',
        code: 'PAYLOAD_TOO_LARGE',
      });
      return;
    }
    const allowedBackdrops: StudioBackdropStyle[] = [
      'dark-studio',
      'warm-ivory',
      'clean-white',
      'transparent',
    ];
    const backdrop: StudioBackdropStyle = allowedBackdrops.includes(
      body.backdrop as StudioBackdropStyle
    )
      ? (body.backdrop as StudioBackdropStyle)
      : 'dark-studio';

    try {
      const result = await enhanceProductPhotoInStudio(body.imageDataUrl, backdrop);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo procesar la imagen en Auto-Estudio.',
      });
    }
  });

  // Public Umami analytics config (loaded dynamically so no frontend rebuild is needed)
  app.get('/api/public/analytics-config', (_req, res) => {
    res.json({
      umamiScriptUrl: (process.env.UMAMI_SCRIPT_URL ?? '').trim() || undefined,
      umamiWebsiteId: (process.env.UMAMI_WEBSITE_ID ?? '').trim() || undefined,
    });
  });

  // Super Admin (/sistema) server-side passcode auth routes
  app.get('/api/system/auth/status', (req, res) => {
    res.json({
      mode: getSystemAuthMode(),
      authenticated: verifySystemBearerToken(req.headers.authorization),
      emailRequired: true,
    });
  });

  app.post('/api/system/auth/claim', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp, systemAuthRateBuckets, SYSTEM_AUTH_MAX_REQUESTS)) {
      res.status(429).json({
        error: 'Demasiados intentos seguidos. Espera un minuto.',
        code: 'RATE_LIMITED',
      });
      return;
    }
    const parsed = parseBodyOr400(systemAuthPasscodeSchema, req.body, res);
    if (!parsed) return;
    const result = claimInitialSystemPasscode(parsed.passcode ?? '', parsed.email);
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    res.json({ ok: true, token: result.token, mode: getSystemAuthMode() });
  });

  app.post('/api/system/auth/login', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp, systemAuthRateBuckets, SYSTEM_AUTH_MAX_REQUESTS)) {
      res.status(429).json({
        error: 'Demasiados intentos de acceso. Espera un minuto e intenta de nuevo.',
        code: 'RATE_LIMITED',
      });
      return;
    }
    const parsed = parseBodyOr400(systemAuthPasscodeSchema, req.body, res);
    if (!parsed) return;
    const result = authenticateSystemPasscode(parsed.passcode, parsed.email);
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    res.json({ ok: true, token: result.token, mode: getSystemAuthMode() });
  });

  app.post('/api/system/auth/logout', (req, res) => {
    revokeSystemBearerToken(req.headers.authorization);
    res.json({ ok: true });
  });

  // =========================================================================
  // PWA Background Web Push (VAPID) powered by web-push-libs/web-push
  // =========================================================================
  app.get('/api/push/vapid-public-key', (_req, res) => {
    res.json({ publicKey: getVapidPublicKey() });
  });

  app.post('/api/push/subscribe', (req, res) => {
    const rawBusinessId =
      typeof req.body?.businessId === 'string'
        ? req.body.businessId.trim()
        : extractHeaderString(req, 'x-business-id');
    const auth = verifyBusinessOwnerAccess(req, rawBusinessId);
    if (!auth.ok) {
      res.status(auth.statusCode).json({ error: auth.error, code: auth.code });
      return;
    }
    const parsed = parseBodyOr400(pushSubscribeSchema, req.body, res);
    if (!parsed) return;
    const result = subscribeBusinessPush(parsed.businessId, parsed.subscription);
    res.json({ ok: true, totalDevices: result.totalDevices });
  });

  app.post('/api/push/unsubscribe', (req, res) => {
    const rawBusinessId =
      typeof req.body?.businessId === 'string'
        ? req.body.businessId.trim()
        : extractHeaderString(req, 'x-business-id');
    const auth = verifyBusinessOwnerAccess(req, rawBusinessId);
    if (!auth.ok) {
      res.status(auth.statusCode).json({ error: auth.error, code: auth.code });
      return;
    }
    const parsed = parseBodyOr400(pushUnsubscribeSchema, req.body, res);
    if (!parsed) return;
    const result = unsubscribeBusinessPush(parsed.businessId, parsed.endpoint);
    res.json({ ok: true, totalDevices: result.totalDevices });
  });

  app.post('/api/push/test', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp, paymentRateBuckets, 10)) {
      res.status(429).json({
        error: 'Demasiadas pruebas de push seguidas. Espera un minuto.',
        code: 'RATE_LIMITED',
      });
      return;
    }
    const rawBusinessId =
      typeof req.body?.businessId === 'string'
        ? req.body.businessId.trim()
        : extractHeaderString(req, 'x-business-id');
    const auth = verifyBusinessOwnerAccess(req, rawBusinessId);
    if (!auth.ok) {
      res.status(auth.statusCode).json({ error: auth.error, code: auth.code });
      return;
    }
    const parsed = parseBodyOr400(pushTestSchema, req.body, res);
    if (!parsed) return;
    const title = parsed.title || 'Turno · Alerta de prueba';
    const text =
      parsed.body || 'Notificaciones Push en segundo plano activas en este dispositivo.';
    const result = await sendPushToBusiness(parsed.businessId, {
      title,
      body: text,
      url: '/admin',
      tag: 'turno-push-test',
    });
    res.json({ ok: true, ...result });
  });

  // =========================================================================
  // Native VPS Chat API (replaces Firestore chatThreads / messages)
  // =========================================================================
  app.get('/api/chat/threads', (req, res) => {
    const businessId = typeof req.query.businessId === 'string' ? req.query.businessId.trim() : undefined;
    const channelRaw = typeof req.query.channel === 'string' ? req.query.channel.trim() : undefined;
    const channel =
      channelRaw === 'owner_client' || channelRaw === 'owner_admin' ? channelRaw : undefined;

    if (verifySystemBearerToken(req.headers.authorization)) {
      res.json({ threads: listChatThreadsOnServer({ businessId, channel }) });
      return;
    }

    if (!businessId) {
      res.status(401).json({
        error: 'Autenticación requerida para listar conversaciones.',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    const auth = verifyBusinessOwnerAccess(req, businessId);
    if (!auth.ok) {
      res.status(auth.statusCode).json({ error: auth.error, code: auth.code });
      return;
    }

    res.json({
      threads: listChatThreadsOnServer({
        businessId: auth.business?.id ?? businessId,
        channel,
      }),
    });
  });

  app.get('/api/chat/threads/:threadId', (req, res) => {
    const threadId = String(req.params.threadId ?? '').trim();
    if (!threadId) {
      res.status(400).json({ error: 'threadId requerido.', code: 'BAD_REQUEST' });
      return;
    }

    const store = getChatStore();
    const isSuperAdmin = verifySystemBearerToken(req.headers.authorization);
    let authorized = isSuperAdmin;

    if (!authorized) {
      const ownership = resolveChatThreadOwnership(threadId);
      const headerBizId = extractHeaderString(req, 'x-business-id');
      const pin = extractBusinessPin(req);
      const aptToken = extractAppointmentToken(req);

      if (pin) {
        const candidateBizId =
          ownership.businessId ||
          (headerBizId && threadId === `support_${sanitizeChatIdFragment(headerBizId)}`
            ? headerBizId
            : '');
        if (candidateBizId) {
          const auth = verifyBusinessOwnerAccess(req, candidateBizId);
          if (!auth.ok) {
            res.status(auth.statusCode).json({ error: auth.error, code: auth.code });
            return;
          }
          authorized = true;
        }
      } else if (aptToken) {
        const apt = getTenantStore().appointments[aptToken];
        if (apt && threadId === `apt_${sanitizeChatIdFragment(apt.token)}`) {
          authorized = true;
        }
      }
    }

    if (!authorized) {
      res.status(401).json({
        error: 'No autorizado para leer esta conversación.',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    res.json({
      thread: store.threads[threadId] ?? null,
      messages: store.messages[threadId] ?? [],
    });
  });

  app.post('/api/chat/messages', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp, chatMessageRateBuckets, CHAT_MESSAGE_MAX_REQUESTS)) {
      res.status(429).json({
        error: 'Demasiados mensajes seguidos. Espera unos segundos.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const threadId = typeof body.threadId === 'string' ? body.threadId.trim() : '';
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const rawBusinessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const rawBusinessSlug = typeof body.businessSlug === 'string' ? body.businessSlug.trim() : '';
    const rawBusinessName = typeof body.businessName === 'string' ? body.businessName.trim() : 'Turno';
    const channel =
      body.channel === 'owner_client' || body.channel === 'owner_admin'
        ? body.channel
        : 'owner_client';
    const requestedRole =
      body.senderRole === 'client' ||
      body.senderRole === 'owner' ||
      body.senderRole === 'super_admin'
        ? body.senderRole
        : 'client';
    const senderName = typeof body.senderName === 'string' ? body.senderName : 'Usuario';

    if (!threadId || !text) {
      res.status(400).json({ error: 'threadId y text son obligatorios.', code: 'BAD_REQUEST' });
      return;
    }

    const tenantStore = getTenantStore();
    const ownership = resolveChatThreadOwnership(threadId);
    let verifiedRole: 'client' | 'owner' | 'super_admin';
    let businessId = rawBusinessId;
    let businessSlug = rawBusinessSlug;
    let businessName = rawBusinessName;
    let appointmentToken =
      typeof body.appointmentToken === 'string' ? body.appointmentToken.trim() : undefined;

    if (requestedRole === 'super_admin') {
      if (!verifySystemBearerToken(req.headers.authorization)) {
        res.status(401).json({
          error: 'Se requiere sesión de Super Admin para enviar como soporte.',
          code: 'UNAUTHORIZED',
        });
        return;
      }
      if (!businessId) {
        businessId = ownership.businessId ?? '';
      }
      if (!businessId) {
        res.status(400).json({ error: 'businessId es obligatorio.', code: 'BAD_REQUEST' });
        return;
      }
      verifiedRole = 'super_admin';
    } else if (requestedRole === 'owner') {
      const targetBizId = ownership.businessId || rawBusinessId || extractHeaderString(req, 'x-business-id');
      const auth = verifyBusinessOwnerAccess(req, targetBizId);
      if (!auth.ok) {
        res.status(auth.statusCode).json({ error: auth.error, code: auth.code });
        return;
      }
      const biz = auth.business;
      if (!biz) {
        res.status(404).json({ error: 'Negocio no encontrado.', code: 'NOT_FOUND' });
        return;
      }
      // Ensure owner can only post to threads belonging to their own business
      const expectedSupportId = `support_${sanitizeChatIdFragment(biz.id)}`;
      if (ownership.businessId && ownership.businessId !== biz.id) {
        res.status(403).json({ error: 'No puedes escribir en conversaciones de otro negocio.', code: 'FORBIDDEN' });
        return;
      }
      if (!ownership.businessId && threadId !== expectedSupportId) {
        const aptFromThread = threadId.startsWith('apt_')
          ? Object.values(tenantStore.appointments).find(
              (a) =>
                a.businessId === biz.id &&
                `apt_${sanitizeChatIdFragment(a.token)}` === threadId
            )
          : undefined;
        if (!aptFromThread) {
          res.status(403).json({ error: 'Hilo de conversación no autorizado para este negocio.', code: 'FORBIDDEN' });
          return;
        }
        appointmentToken = aptFromThread.token;
      }
      verifiedRole = 'owner';
      businessId = biz.id;
      businessSlug = biz.slug;
      businessName = biz.name;
    } else {
      // Client role: must present a valid existing appointment token matching apt_<token>
      const suppliedToken = extractAppointmentToken(req) || appointmentToken || '';
      const apt = suppliedToken ? tenantStore.appointments[suppliedToken] : undefined;
      if (
        channel !== 'owner_client' ||
        !apt ||
        threadId !== `apt_${sanitizeChatIdFragment(apt.token)}`
      ) {
        res.status(401).json({
          error: 'Se requiere un pase de reserva válido para enviar mensajes como cliente.',
          code: 'UNAUTHORIZED',
        });
        return;
      }
      const biz =
        (apt.businessId ? tenantStore.businesses[apt.businessId] : undefined) ??
        (apt.businessSlug ? findBusinessBySlug(apt.businessSlug) : undefined);
      verifiedRole = 'client';
      businessId = biz?.id ?? apt.businessId ?? rawBusinessId;
      businessSlug = biz?.slug ?? apt.businessSlug ?? rawBusinessSlug;
      businessName = biz?.name ?? rawBusinessName;
      appointmentToken = apt.token;
    }

    const result = appendChatMessageOnServer({
      id: typeof body.id === 'string' ? body.id : undefined,
      threadId,
      channel,
      businessId,
      businessSlug,
      businessName,
      appointmentToken,
      clientKey: typeof body.clientKey === 'string' ? body.clientKey : undefined,
      clientName: typeof body.clientName === 'string' ? body.clientName : undefined,
      clientWhatsapp: typeof body.clientWhatsapp === 'string' ? body.clientWhatsapp : undefined,
      senderRole: verifiedRole,
      senderName,
      text,
    });

    if (verifiedRole === 'client') {
      void sendPushToBusiness(businessId, {
        title: `Mensaje de ${senderName} · ${businessName}`,
        body: text.slice(0, 140),
        url: `/${businessSlug}/admin`,
        tag: `turno-chat-${threadId}`,
      });
    }

    res.status(201).json({ ok: true, ...result });
  });

  app.post('/api/chat/threads/:threadId/read', (req, res) => {
    const threadId = String(req.params.threadId ?? '').trim();
    const roleRaw = (req.body as Record<string, unknown> | undefined)?.role;
    const role =
      roleRaw === 'owner' || roleRaw === 'client' || roleRaw === 'super_admin'
        ? roleRaw
        : 'owner';

    const ownership = resolveChatThreadOwnership(threadId);
    let authorized = false;

    if (role === 'super_admin') {
      authorized = verifySystemBearerToken(req.headers.authorization);
    } else if (role === 'owner') {
      const targetBizId = ownership.businessId || extractHeaderString(req, 'x-business-id');
      const auth = verifyBusinessOwnerAccess(req, targetBizId);
      if (!auth.ok) {
        res.status(auth.statusCode).json({ error: auth.error, code: auth.code });
        return;
      }
      authorized = true;
    } else {
      const aptToken = extractAppointmentToken(req);
      const apt = aptToken ? getTenantStore().appointments[aptToken] : undefined;
      authorized = Boolean(apt && threadId === `apt_${sanitizeChatIdFragment(apt.token)}`);
    }

    if (!authorized) {
      res.status(401).json({
        error: 'No autorizado para marcar esta conversación como leída.',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    const thread = markChatThreadReadOnServer(threadId, role);
    res.json({ ok: true, thread });
  });

  // =========================================================================
  // Super Admin (/sistema) — Prospection Radar, 1-Click Demo Builder & CRM
  // =========================================================================
  const VALID_PROSPECT_STATUSES = new Set<ProspectStatus>([
    'new',
    'contacted',
    'negotiating',
    'closed',
    'discarded',
  ]);
  const VALID_PROSPECT_NICHES = new Set<BusinessNiche>([
    'barberia',
    'salon_unas',
    'estetica_pestanas',
    'salon_belleza',
    'spa_estetica',
    'clinica_salud',
    'fitness_entrenamiento',
    'tatuajes_arte',
  ]);
  const VALID_TEMPLATES = new Set<BusinessLandingTemplateId>([
    'basic',
    'editorial',
    'modern',
    'minimal',
    'bento',
    'luxe',
  ]);

  app.post('/api/system/prospects/radar', async (req, res) => {
    if (!verifySystemBearerToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Sesión de Super Admin requerida.' });
      return;
    }
    const parsed = parseBodyOr400(prospectRadarRequestSchema, req.body, res);
    if (!parsed) return;
    const { city, niche, language, onlyWithoutWebsite, limit } = parsed;

    try {
      const radar = await searchProspectsOnRadar({
        city,
        niche,
        language,
        onlyWithoutWebsite,
        limit,
      });
      const existing = getServerState().prospects;
      const existingByExternal = new Set(existing.map((p) => p.externalId).filter(Boolean));
      const existingByNameCity = new Set(
        existing.map((p) => `${p.name.toLowerCase()}|${p.city.toLowerCase()}`)
      );

      const enriched = radar.results.map((item) => {
        const alreadySaved =
          (item.externalId && existingByExternal.has(item.externalId)) ||
          existingByNameCity.has(`${item.name.toLowerCase()}|${item.city.toLowerCase()}`);
        return { ...item, alreadySaved };
      });

      res.json({
        ...radar,
        results: enriched,
        hasGooglePlacesKey: Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim()),
        hasGosomScraper: Boolean(process.env.GOSOM_SCRAPER_URL?.trim()),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al consultar el radar.';
      res.status(502).json({ error: msg });
    }
  });

  app.get('/api/system/prospects', (req, res) => {
    if (!verifySystemBearerToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Sesión de Super Admin requerida.' });
      return;
    }
    const state = getServerState();
    res.json({
      prospects: state.prospects,
      salesWhatsapp: state.prospectSalesWhatsapp ?? '',
      hasGooglePlacesKey: Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim()),
      hasGosomScraper: Boolean(process.env.GOSOM_SCRAPER_URL?.trim()),
    });
  });

  app.put('/api/system/prospects/settings', (req, res) => {
    if (!verifySystemBearerToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Sesión de Super Admin requerida.' });
      return;
    }
    const parsed = parseBodyOr400(prospectSettingsSchema, req.body, res);
    if (!parsed) return;
    const salesWhatsapp = cleanPhoneDigits(parsed.salesWhatsapp);
    const state = getServerState();
    state.prospectSalesWhatsapp = salesWhatsapp;
    scheduleStatePersist(true);
    res.json({ ok: true, salesWhatsapp });
  });

  app.post('/api/system/prospects', (req, res) => {
    if (!verifySystemBearerToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Sesión de Super Admin requerida.' });
      return;
    }
    const parsed = parseBodyOr400(prospectCreateRequestSchema, req.body, res);
    if (!parsed) return;
    const { name, city, niche, language, hasWebsite, rating, reviewCount, source } = parsed;
    const state = getServerState();
    const externalId = parsed.externalId;
    const existing = state.prospects.find(
      (p) =>
        (externalId && p.externalId === externalId) ||
        (p.name.toLowerCase() === name.toLowerCase() && p.city.toLowerCase() === city.toLowerCase())
    );
    if (existing) {
      res.json({ ok: true, prospect: existing, existed: true });
      return;
    }

    const now = new Date().toISOString();
    const phone = parsed.phone || undefined;
    const address = parsed.address || city;

    const lead: ProspectLead = {
      id:
        parsed.id && parsed.id.startsWith('pros_')
          ? parsed.id
          : `pros_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      externalId,
      name,
      niche,
      city,
      address,
      phone,
      hasWebsite,
      websiteUrl: parsed.websiteUrl || undefined,
      googleMapsUrl: parsed.googleMapsUrl || undefined,
      rating,
      reviewCount,
      openingHoursText: parsed.openingHoursText || undefined,
      parsedHours: parsed.parsedHours,
      instagramHandle: parsed.instagramHandle || undefined,
      photoUrl: parsed.photoUrl || undefined,
      galleryPhotos: parsed.galleryPhotos,
      description: parsed.description || undefined,
      extractedServices: parsed.extractedServices,
      phoneType: parsed.phoneType,
      isMobileWhatsapp: parsed.isMobileWhatsapp,
      websiteAudit: parsed.websiteAudit,
      brandAccentColor: parsed.brandAccentColor || undefined,
      opportunityScore:
        typeof parsed.opportunityScore === 'number'
          ? parsed.opportunityScore
          : computeOpportunityScore({ hasWebsite, phone, address, rating, reviewCount }),
      source,
      status: 'new',
      language,
      notes: parsed.notes || undefined,
      createdAt: now,
      updatedAt: now,
    };

    state.prospects.unshift(lead);
    scheduleStatePersist(true);
    res.status(201).json({ ok: true, prospect: lead, existed: false });
  });

  app.patch('/api/system/prospects/:id', (req, res) => {
    if (!verifySystemBearerToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Sesión de Super Admin requerida.' });
      return;
    }
    const state = getServerState();
    const lead = state.prospects.find((p) => p.id === req.params.id);
    if (!lead) {
      res.status(404).json({ error: 'Prospecto no encontrado.' });
      return;
    }
    const parsed = parseBodyOr400(prospectPatchRequestSchema, req.body, res);
    if (!parsed) return;
    if (parsed.status) {
      lead.status = parsed.status;
      if (lead.status === 'contacted' && !lead.lastContactedAt) {
        lead.lastContactedAt = new Date().toISOString();
      }
    }
    if (parsed.phone !== undefined) lead.phone = parsed.phone || undefined;
    if (parsed.notes !== undefined) lead.notes = parsed.notes || undefined;
    if (parsed.language) lead.language = parsed.language;
    if (parsed.markContacted === true) {
      lead.lastContactedAt = new Date().toISOString();
      if (lead.status === 'new') lead.status = 'contacted';
    }
    lead.updatedAt = new Date().toISOString();
    scheduleStatePersist(true);
    res.json({ ok: true, prospect: lead });
  });

  app.delete('/api/system/prospects/:id', (req, res) => {
    if (!verifySystemBearerToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Sesión de Super Admin requerida.' });
      return;
    }
    const state = getServerState();
    const idx = state.prospects.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Prospecto no encontrado.' });
      return;
    }
    const [removed] = state.prospects.splice(idx, 1);
    if (req.query.deleteDemo === 'true' && removed.demoBusinessId) {
      const tStore = getTenantStore();
      if (tStore.businesses[removed.demoBusinessId]?.isProspectDemo) {
        delete tStore.businesses[removed.demoBusinessId];
        scheduleTenantPersist(true);
      }
    }
    scheduleStatePersist(true);
    res.json({ ok: true });
  });

  app.post('/api/system/prospects/:id/create-demo', async (req, res) => {
    if (!verifySystemBearerToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Sesión de Super Admin requerida.' });
      return;
    }
    const state = getServerState();
    const lead = state.prospects.find((p) => p.id === req.params.id);
    if (!lead) {
      res.status(404).json({ error: 'Prospecto no encontrado.' });
      return;
    }

    const parsed = parseBodyOr400(prospectCreateDemoSchema, req.body, res);
    if (!parsed) return;
    const lang: AppLanguage = parsed.language ?? lead.language;
    const templateStyle = parsed.templateStyle;

    const tStore = getTenantStore();
    const baseUrl = getPublicBaseUrl(req);

    // Reuse existing demo if already generated and not forcing regenerate
    if (lead.demoBusinessId && tStore.businesses[lead.demoBusinessId] && parsed.regenerate !== true) {
      const existingBiz = tStore.businesses[lead.demoBusinessId];
      const demoUrl = `${baseUrl}/b/${existingBiz.slug}`;
      const pitch = buildWhatsAppPitchBundle(lead, demoUrl, lang);
      res.json({
        ok: true,
        prospect: lead,
        business: buildPublicBusinessProjection(existingBiz),
        demoUrl,
        pitch,
      });
      return;
    }

    // When regenerating, delete the previous prospect demo first so no orphan demo stays published
    // and the clean slug can be reused without a "-2" suffix.
    if (parsed.regenerate === true && lead.demoBusinessId) {
      const prevDemo = tStore.businesses[lead.demoBusinessId];
      if (prevDemo?.isProspectDemo) {
        delete tStore.businesses[lead.demoBusinessId];
      }
    }

    const existingSlugs = new Set(Object.values(tStore.businesses).map((b) => b.slug.toLowerCase()));
    const [extractedBrandColor, aiServices] = await Promise.all([
      lead.brandAccentColor
        ? Promise.resolve(lead.brandAccentColor)
        : extractBrandAccentColor(lead.photoUrl),
      generateLocalizedServicesWithAI(lead, lang),
    ]);
    if (extractedBrandColor) {
      lead.brandAccentColor = extractedBrandColor;
    }

    const demoBiz = buildProspectDemoBusiness(lead, {
      existingSlugs,
      language: lang,
      templateStyle,
      salesWhatsapp: state.prospectSalesWhatsapp,
      aiServices: aiServices ?? undefined,
      brandAccentColor: extractedBrandColor,
    });

    tStore.businesses[demoBiz.id] = demoBiz;
    scheduleTenantPersist(true);

    lead.demoSlug = demoBiz.slug;
    lead.demoBusinessId = demoBiz.id;
    lead.demoTemplateStyle = demoBiz.landingPage?.templateStyle;
    lead.language = lang;
    lead.updatedAt = new Date().toISOString();
    scheduleStatePersist(true);

    appendTenantLog({
      id: `log_${Date.now().toString(36)}`,
      category: 'business',
      severity: 'info',
      action: 'prospect_demo_created',
      summary: `Demo comercial creada: ${demoBiz.name} (/b/${demoBiz.slug} · ${demoBiz.niche})`,
      businessId: demoBiz.id,
      businessName: demoBiz.name,
      actor: 'super_admin',
      createdAt: new Date().toISOString(),
    });

    const demoUrl = `${baseUrl}/b/${demoBiz.slug}`;
    const pitch = buildWhatsAppPitchBundle(lead, demoUrl, lang);
    res.status(201).json({
      ok: true,
      prospect: lead,
      business: buildPublicBusinessProjection(demoBiz),
      demoUrl,
      pitch,
    });
  });

  app.post('/api/system/prospects/:id/convert', (req, res) => {
    if (!verifySystemBearerToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Sesión de Super Admin requerida.' });
      return;
    }
    const state = getServerState();
    const lead = state.prospects.find((p) => p.id === req.params.id);
    if (!lead || !lead.demoBusinessId) {
      res.status(404).json({ error: 'Primero genera una demo para este prospecto.' });
      return;
    }
    const tStore = getTenantStore();
    const biz = tStore.businesses[lead.demoBusinessId];
    if (!biz) {
      res.status(404).json({ error: 'El negocio demo asociado ya no existe.' });
      return;
    }
    const now = new Date();
    biz.isProspectDemo = false;
    biz.prospectDemoExpiresAt = undefined;
    biz.subscriptionStatus = 'trial';
    biz.trialEndsAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    biz.updatedAt = now.toISOString();
    scheduleTenantPersist(true);

    lead.status = 'closed';
    lead.updatedAt = now.toISOString();
    scheduleStatePersist(true);

    res.json({ ok: true, prospect: lead, business: buildPublicBusinessProjection(biz) });
  });

  app.post('/api/payments/mark-receipt-used', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Demasiadas solicitudes seguidas. Espera un momento.',
        code: 'RATE_LIMITED',
      });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const hash = typeof body.receiptHash === 'string' ? body.receiptHash : '';
    const pixEndToEndId =
      typeof body.pixEndToEndId === 'string' ? body.pixEndToEndId.slice(0, 48) : null;
    if (!/^[a-f0-9]{64}$/.test(hash)) {
      res.status(400).json({ error: 'Hash inválido.', code: 'BAD_REQUEST' });
      return;
    }
    registerUsedReceiptHash(hash, pixEndToEndId);
    res.json({ ok: true });
  });

  // Brazil (pt-BR) Real Mercado Pago Dynamic Pix creation
  app.get('/api/payments/mercadopago/config', (_req, res) => {
    res.json({ liveMode: isMercadoPagoConfigured() });
  });

  app.post('/api/payments/mercadopago/pix', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Muitas solicitações seguidas. Aguarde um minuto.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const amount = Number(body.amount);
    const description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 140) : 'Sinal de agendamento';
    const payerName =
      typeof body.payerName === 'string' ? body.payerName.trim().slice(0, 100) : 'Cliente';
    const payerEmail =
      typeof body.payerEmail === 'string' ? body.payerEmail.trim().slice(0, 120) : undefined;
    const holdId =
      typeof body.holdId === 'string' ? body.holdId.trim().slice(0, 64) : undefined;

    try {
      const result = await createMercadoPagoPixPayment({
        amount,
        description,
        payerName,
        payerEmail,
        holdId,
        expiresInMinutes: 10,
      });
      res.json(result);
    } catch (err: unknown) {
      if (err instanceof PaymentVerificationError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: 'Erro inesperado ao gerar Pix dinâmico no Mercado Pago.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  // Brazil (pt-BR) Authoritative Mercado Pago Pix status polling
  app.get('/api/payments/mercadopago/status/:paymentId', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp, paymentRateBuckets, 40)) {
      res.status(429).json({
        error: 'Muitas consultas seguidas. Aguarde alguns segundos.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const paymentId = typeof req.params.paymentId === 'string' ? req.params.paymentId : '';
    try {
      const result = await getMercadoPagoPixStatus(paymentId);
      res.json(result);
    } catch (err: unknown) {
      if (err instanceof PaymentVerificationError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: 'Erro ao consultar status do Pix.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  // Brazil (pt-BR) Verified Mercado Pago Webhook endpoint (configure in Mercado Pago panel -> https://tudominio.com/api/webhooks/mercadopago)
  app.post('/api/webhooks/mercadopago', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const bodyData = (body.data ?? {}) as Record<string, unknown>;
    const queryDataId =
      typeof req.query['data.id'] === 'string'
        ? req.query['data.id']
        : typeof req.query.id === 'string'
          ? req.query.id
          : '';
    const dataId =
      queryDataId ||
      (typeof bodyData.id === 'string' || typeof bodyData.id === 'number'
        ? String(bodyData.id)
        : '');

    if (!dataId) {
      res.status(200).json({ received: true });
      return;
    }

    try {
      const xSignature =
        typeof req.headers['x-signature'] === 'string' ? req.headers['x-signature'] : undefined;
      const xRequestId =
        typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'] : undefined;
      const result = await processMercadoPagoWebhook({ dataId, xSignature, xRequestId });
      res.status(200).json(result);
    } catch (err: unknown) {
      if (err instanceof PaymentVerificationError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({ error: 'Webhook processing error.' });
    }
  });

  // Stripe Live Checkout (Spanish / International Cards + optional Stripe Connect routing)
  app.get('/api/payments/stripe/config', (_req, res) => {
    res.json({ liveMode: isStripeConfigured() });
  });

  app.post('/api/payments/stripe/checkout-session', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Demasiadas solicitudes seguidas. Espera un minuto.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const amount = Number(body.amount);
    const rawCurrency = typeof body.currency === 'string' ? body.currency.toLowerCase() : 'usd';
    const currency: 'usd' | 'brl' | 'eur' | 'mxn' =
      rawCurrency === 'brl' || rawCurrency === 'eur' || rawCurrency === 'mxn' ? rawCurrency : 'usd';
    const description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 120) : 'Anticipo de cita';
    const businessName =
      typeof body.businessName === 'string' ? body.businessName.trim().slice(0, 80) : 'Turno';
    const businessSlug =
      typeof body.businessSlug === 'string' ? body.businessSlug.trim().slice(0, 96) : undefined;
    const customerName =
      typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 80) : undefined;
    const holdId = typeof body.holdId === 'string' ? body.holdId.trim().slice(0, 64) : undefined;
    const stripeConnectAccountId =
      typeof body.stripeConnectAccountId === 'string'
        ? body.stripeConnectAccountId.trim().slice(0, 40)
        : undefined;
    const hostHeader = req.get('host');
    const serverOrigin =
      hostHeader && /^[a-zA-Z0-9.\-:]{1,253}$/.test(hostHeader)
        ? `${req.protocol === 'https' ? 'https' : 'http'}://${hostHeader}`
        : undefined;

    try {
      const result = await createStripeCheckoutSession({
        amount,
        currency,
        description,
        businessName,
        businessSlug,
        customerName,
        holdId,
        stripeConnectAccountId,
        returnOrigin: serverOrigin,
      });
      res.json(result);
    } catch (err: unknown) {
      if (err instanceof PaymentVerificationError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: 'Error inesperado al crear la sesión de Stripe.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  app.get('/api/payments/stripe/status/:sessionId', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp, paymentRateBuckets, 40)) {
      res.status(429).json({
        error: 'Demasiadas consultas seguidas. Espera unos segundos.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const sessionId = typeof req.params.sessionId === 'string' ? req.params.sessionId : '';
    try {
      const result = await getStripeSessionStatus(sessionId);
      res.json(result);
    } catch (err: unknown) {
      if (err instanceof PaymentVerificationError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: 'Error al consultar el estado del pago en Stripe.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  // Super Admin authoritative SaaS base pricing update (protected by server Bearer token)
  app.post('/api/system/billing-pricing', (req, res) => {
    if (!verifySystemBearerToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Sesión de Super Admin requerida.', code: 'UNAUTHORIZED' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const usd = Number(body.monthlyPriceUsd);
    const brl = Number(body.monthlyPriceBrl);
    if (
      !Number.isFinite(usd) ||
      usd < 1 ||
      usd > 10_000 ||
      !Number.isFinite(brl) ||
      brl < 1 ||
      brl > 50_000
    ) {
      res.status(400).json({ error: 'Tarifas mensuales inválidas.', code: 'BAD_REQUEST' });
      return;
    }
    serverSubscriptionBasePrices = {
      usd: Math.round(usd * 100) / 100,
      brl: Math.round(brl * 100) / 100,
    };
    getServerState().subscriptionBasePrices = serverSubscriptionBasePrices;
    scheduleStatePersist(true);
    res.json({ ok: true, prices: serverSubscriptionBasePrices });
  });

  // SaaS Platform Subscription Stripe Checkout (Business Owner -> Platform Owner)
  app.post('/api/subscriptions/stripe/checkout-session', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Demasiadas solicitudes seguidas. Espera un minuto.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawCycle = body.billingCycle;
    const billingCycle: BillingCycleId =
      rawCycle === 'monthly' ||
      rawCycle === 'quarterly' ||
      rawCycle === 'semiannual' ||
      rawCycle === 'annual'
        ? rawCycle
        : 'monthly';
    const language = body.language === 'pt-BR' ? 'pt-BR' : 'es';
    const businessId =
      typeof body.businessId === 'string' && /^[a-zA-Z0-9_\-]{1,128}$/.test(body.businessId.trim())
        ? body.businessId.trim()
        : '';
    const businessSlug =
      typeof body.businessSlug === 'string' && /^[a-z0-9\-]{2,96}$/.test(body.businessSlug.trim())
        ? body.businessSlug.trim()
        : '';
    const businessName =
      typeof body.businessName === 'string' ? body.businessName.trim().slice(0, 80) : 'Negocio';

    if (!businessId || !businessSlug) {
      res.status(400).json({ error: 'Identificador del negocio inválido.', code: 'BAD_REQUEST' });
      return;
    }

    // Server-authoritative pricing calculation (never trusts client-supplied amounts)
    const authoritativeBase =
      language === 'pt-BR' ? serverSubscriptionBasePrices.brl : serverSubscriptionBasePrices.usd;
    const pricing = calculatePlanPricing(billingCycle, language, authoritativeBase);

    const hostHeader = req.get('host');
    const serverOrigin =
      hostHeader && /^[a-zA-Z0-9.\-:]{1,253}$/.test(hostHeader)
        ? `${req.protocol === 'https' ? 'https' : 'http'}://${hostHeader}`
        : undefined;

    try {
      const result = await createPlatformSubscriptionCheckoutSession({
        businessId,
        businessSlug,
        businessName,
        billingCycle,
        language,
        amount: pricing.periodTotal,
        returnOrigin: serverOrigin,
      });
      res.json({
        ...result,
        amount: pricing.periodTotal,
        currencyCode: pricing.currencyCode,
        billingCycle,
      });
    } catch (err: unknown) {
      if (err instanceof PaymentVerificationError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: 'Error inesperado al crear el pago de suscripción en Stripe.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  app.get('/api/subscriptions/stripe/status/:sessionId', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp, paymentRateBuckets, 40)) {
      res.status(429).json({
        error: 'Demasiadas consultas seguidas. Espera unos segundos.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const sessionId = typeof req.params.sessionId === 'string' ? req.params.sessionId : '';
    try {
      const result = await getStripeSessionStatus(sessionId);
      const isPlatformSub = result.metadata?.kind === 'platform_subscription';
      const paidSub = result.paid && isPlatformSub;
      if (paidSub) {
        const metaBizId = result.metadata?.businessId?.trim() || '';
        const metaSlug = result.metadata?.businessSlug?.trim() || '';
        const metaCycle = result.metadata?.billingCycle;
        const cycle: BillingCycleId =
          metaCycle === 'quarterly' || metaCycle === 'semiannual' || metaCycle === 'annual'
            ? metaCycle
            : 'monthly';
        const store = getTenantStore();
        const targetBiz =
          (metaBizId ? store.businesses[metaBizId] : undefined) ??
          (metaSlug ? findBusinessBySlug(metaSlug) : undefined);
        if (targetBiz) {
          const cycleDays: Record<BillingCycleId, number> = {
            monthly: 30,
            quarterly: 90,
            semiannual: 180,
            annual: 365,
          };
          const nowMs = Date.now();
          const currentPaidUntilMs = targetBiz.subscriptionPaidUntil
            ? Date.parse(targetBiz.subscriptionPaidUntil)
            : NaN;
          const baseMs =
            Number.isFinite(currentPaidUntilMs) && currentPaidUntilMs > nowMs
              ? currentPaidUntilMs
              : nowMs;
          const nextPaidUntil = new Date(
            baseMs + cycleDays[cycle] * 24 * 60 * 60 * 1000
          ).toISOString();
          if (
            targetBiz.subscriptionStatus !== 'active' ||
            targetBiz.status !== 'active' ||
            !targetBiz.subscriptionPaidUntil ||
            Date.parse(targetBiz.subscriptionPaidUntil) < nowMs
          ) {
            store.businesses[targetBiz.id] = {
              ...targetBiz,
              status: 'active',
              suspensionReason: undefined,
              subscriptionStatus: 'active',
              billingCycle: cycle,
              subscriptionPaidUntil: nextPaidUntil,
              updatedAt: new Date(nowMs).toISOString(),
            };
            scheduleTenantPersist(true);
          }
        }
      }
      res.json({
        sessionId: result.sessionId,
        paid: paidSub,
        status: result.status,
        paymentStatus: result.paymentStatus,
        gatewayRef: result.gatewayRef,
        verifiedAt: result.verifiedAt,
        businessId: result.metadata?.businessId,
        businessSlug: result.metadata?.businessSlug,
        billingCycle: result.metadata?.billingCycle,
      });
    } catch (err: unknown) {
      if (err instanceof PaymentVerificationError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: 'Error al verificar la suscripción en Stripe.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  app.post('/api/payments/gateway-confirm', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Demasiados intentos de pago seguidos. Espera un momento.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const amount = Number(body.amount);
    const currency = typeof body.currency === 'string' ? body.currency.slice(0, 6) : 'USD';
    const language = body.language === 'pt-BR' ? 'pt-BR' : 'es';
    const rawMethod = body.method;
    const method: PaymentMethodId =
      rawMethod === 'pix' || rawMethod === 'transfer' || rawMethod === 'cash' ? rawMethod : 'card';
    const holdId = typeof body.holdId === 'string' ? body.holdId.slice(0, 64) : undefined;

    try {
      const result = confirmGatewayPayment({ amount, currency, method, language, holdId });
      res.json(result);
    } catch (err: unknown) {
      if (err instanceof PaymentVerificationError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({ error: 'Error al confirmar la pasarela.', code: 'INTERNAL_ERROR' });
    }
  });

  // ==================== PERSISTENT MULTI-TENANT SAAS ROUTES ====================
  app.post('/api/public/businesses', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (
      isRateLimited(
        clientIp,
        businessSignupRateBuckets,
        SIGNUP_RATE_MAX_REQUESTS,
        SIGNUP_WINDOW_MS
      )
    ) {
      res.status(429).json({
        error: 'Demasiados registros desde esta red. Intenta de nuevo más tarde.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const incoming = (req.body?.business ?? req.body) as Partial<BusinessConfig> | undefined;
    if (
      !incoming ||
      typeof incoming.name !== 'string' ||
      incoming.name.trim().length < 2 ||
      typeof incoming.pin !== 'string' ||
      !/^\d{4}$/.test(incoming.pin)
    ) {
      res.status(400).json({ error: 'Datos de negocio inválidos.', code: 'BAD_REQUEST' });
      return;
    }

    const store = getTenantStore();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const baseSlug = (incoming.slug || `negocio-${nowMs.toString(36)}`)
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 72) || `negocio-${nowMs.toString(36)}`;

    let finalSlug = baseSlug;
    let suffix = 2;
    while (findBusinessBySlug(finalSlug)) {
      finalSlug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const id =
      typeof incoming.id === 'string' && incoming.id.trim() && !store.businesses[incoming.id]
        ? incoming.id.trim().slice(0, 64)
        : `biz-${nowMs}`;

    const saved: BusinessConfig = {
      ...(incoming as BusinessConfig),
      landingPage: sanitizeLandingConfig(incoming.landingPage),
      id,
      slug: finalSlug,
      name: incoming.name.trim().slice(0, 100),
      status: 'active',
      // Public self-signup always starts a fresh trial. Never trust billing
      // fields sent by the browser.
      subscriptionStatus: 'trial',
      trialEndsAt: new Date(nowMs + 7 * 24 * 60 * 60 * 1000).toISOString(),
      subscriptionPaidUntil: undefined,
      billingCycle: incoming.billingCycle,
      createdAt: incoming.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    store.businesses[id] = saved;
    scheduleTenantPersist(true);

    appendTenantLog({
      id: `log-srv-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
      category: 'business',
      severity: 'info',
      action: 'business_created_cloud',
      summary: `Nuevo negocio "${saved.name}" (/${saved.slug}) guardado en el servidor.`,
      businessId: saved.id,
      businessName: saved.name,
      actor: 'Registro público',
      createdAt: nowIso,
    });

    res.status(201).json({ ok: true, business: saved });
  });

  app.post('/api/public/translate-landing', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp, translateRateBuckets, TRANSLATE_RATE_MAX_REQUESTS, RATE_WINDOW_MS)) {
      res.status(429).json({ ok: false, code: 'RATE_LIMITED' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const targetLanguage = body.targetLanguage === 'pt-BR' ? 'pt-BR' : body.targetLanguage === 'es' ? 'es' : null;
    if (!targetLanguage) {
      res.status(400).json({ ok: false, code: 'INVALID_LANGUAGE' });
      return;
    }
    try {
      const translated = await translateLandingContent(body.payload, targetLanguage);
      if (!translated) {
        res.json({ ok: false });
        return;
      }
      res.json({ ok: true, translated });
    } catch {
      res.json({ ok: false });
    }
  });

  app.get('/api/public/businesses/:slug', (req, res) => {
    const biz = findBusinessBySlug(req.params.slug || '');
    if (!biz) {
      res.status(404).json({ error: 'Negocio no encontrado.', code: 'NOT_FOUND' });
      return;
    }
    pruneExpiredHolds();
    const store = getTenantStore();
    // Return non-PII slot occupancy and active holds so multi-device double-booking prevention works
    const occupiedSlots = Object.values(store.appointments)
      .filter((a) => a.businessId === biz.id && a.status !== 'cancelada')
      .map((a) => ({
        id: a.id,
        dateISO: a.dateISO,
        time: a.time,
        endTime: a.endTime,
        professionalName: a.professionalName,
        status: a.status,
      }));
    const activeHolds = Object.values(store.holds)
      .filter((h) => h.businessSlug.toLowerCase() === biz.slug.toLowerCase())
      .map((h) => ({
        id: h.id,
        businessId: h.businessId,
        businessSlug: h.businessSlug,
        dateISO: h.dateISO,
        time: h.time,
        endTime: h.endTime,
        durationMin: h.durationMin,
        professionalName: h.professionalName,
        createdAt: h.createdAt,
        expiresAt: h.expiresAt,
      }));
    res.json({
      ok: true,
      business: buildPublicBusinessProjection(biz),
      occupiedSlots,
      activeHolds,
    });
  });

  app.post('/api/public/holds', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp, paymentRateBuckets, 30)) {
      res.status(429).json({ error: 'Demasiadas retenciones seguidas.', code: 'RATE_LIMITED' });
      return;
    }
    const hold = (req.body?.hold ?? req.body) as Partial<PaymentHold> | undefined;
    if (
      !hold ||
      typeof hold.id !== 'string' ||
      !hold.id.trim() ||
      typeof hold.businessSlug !== 'string' ||
      typeof hold.dateISO !== 'string' ||
      typeof hold.time !== 'string' ||
      typeof hold.endTime !== 'string'
    ) {
      res.status(400).json({ error: 'Retención inválida.', code: 'BAD_REQUEST' });
      return;
    }
    const biz = findBusinessBySlug(hold.businessSlug);
    if (biz && !evaluateBusinessSubscription(biz).bookingAllowed) {
      res.status(402).json({
        error: 'La agenda de este negocio está pausada temporalmente.',
        code: 'SUBSCRIPTION_EXPIRED',
      });
      return;
    }
    const conflictCheck = checkSlotConflictOnServer({
      businessSlug: hold.businessSlug,
      dateISO: hold.dateISO,
      time: hold.time,
      endTime: hold.endTime,
      professionalName: hold.professionalName,
      ignoreHoldId: hold.id,
    });
    if (conflictCheck.conflict) {
      res.status(409).json({
        error: 'Ese horario acaba de ser tomado o retenido por otro cliente.',
        code: 'SLOT_TAKEN',
        reason: conflictCheck.reason,
      });
      return;
    }
    const store = getTenantStore();
    const savedHold: PaymentHold = {
      ...(hold as PaymentHold),
      businessId: biz?.id ?? hold.businessId ?? 'biz-unknown',
      businessSlug: biz?.slug ?? hold.businessSlug,
    };
    store.holds[savedHold.id] = savedHold;
    scheduleTenantPersist(true);
    res.status(201).json({ ok: true, hold: savedHold });
  });

  app.delete('/api/public/holds/:holdId', (req, res) => {
    const holdId = (req.params.holdId || '').trim();
    const store = getTenantStore();
    if (holdId && store.holds[holdId]) {
      delete store.holds[holdId];
      scheduleTenantPersist();
    }
    res.json({ ok: true });
  });

  app.post('/api/public/businesses/:slug/auth', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp, pinAuthRateBuckets, PIN_AUTH_MAX_REQUESTS)) {
      res.status(429).json({ error: 'Demasiados intentos de PIN. Espera un minuto.', code: 'RATE_LIMITED' });
      return;
    }
    const biz = findBusinessBySlug(req.params.slug || '');
    if (!biz) {
      res.status(404).json({ error: 'Negocio no encontrado.', code: 'NOT_FOUND' });
      return;
    }
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const isSuperAdmin = verifySystemBearerToken(req.headers.authorization);
    const isOwner = isSuperAdmin || (Boolean(pin) && pin === biz.pin);
    const matchedPro = !isOwner && pin && biz.hasProfessionals
      ? biz.professionals.find((p) => p.pin === pin)
      : undefined;

    if (!isOwner && !matchedPro) {
      res.status(401).json({ error: 'PIN incorrecto.', code: 'UNAUTHORIZED' });
      return;
    }

    const store = getTenantStore();
    const appointments = Object.values(store.appointments).filter(
      (a) =>
        a.businessId === biz.id &&
        (isOwner || !matchedPro || a.professionalName === matchedPro.name)
    );

    res.json({
      ok: true,
      role: isOwner ? 'owner' : 'professional',
      professionalId: matchedPro?.id,
      professionalName: matchedPro?.name,
      business: isOwner ? sanitizeBusinessForOwnerResponse(biz) : buildPublicBusinessProjection(biz),
      appointments,
    });
  });

  app.post('/api/public/businesses/:slug/sync', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp, panelSyncRateBuckets, PANEL_SYNC_MAX_REQUESTS)) {
      res.status(429).json({ error: 'Demasiadas consultas de sincronización.', code: 'RATE_LIMITED' });
      return;
    }
    const biz = findBusinessBySlug(req.params.slug || '');
    if (!biz) {
      res.status(404).json({ error: 'Negocio no encontrado.', code: 'NOT_FOUND' });
      return;
    }
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const isSuperAdmin = verifySystemBearerToken(req.headers.authorization);
    const isOwner = isSuperAdmin || (Boolean(pin) && pin === biz.pin);
    const matchedPro = !isOwner && pin && biz.hasProfessionals
      ? biz.professionals.find((p) => p.pin === pin)
      : undefined;

    if (!isOwner && !matchedPro) {
      // Count invalid PIN attempts against the strict brute-force bucket
      isRateLimited(clientIp, pinAuthRateBuckets, PIN_AUTH_MAX_REQUESTS);
      res.status(401).json({ error: 'PIN incorrecto.', code: 'UNAUTHORIZED' });
      return;
    }

    const store = getTenantStore();
    const appointments = Object.values(store.appointments).filter(
      (a) =>
        a.businessId === biz.id &&
        (isOwner || !matchedPro || a.professionalName === matchedPro.name)
    );

    res.json({
      ok: true,
      role: isOwner ? 'owner' : 'professional',
      professionalId: matchedPro?.id,
      professionalName: matchedPro?.name,
      business: isOwner ? sanitizeBusinessForOwnerResponse(biz) : buildPublicBusinessProjection(biz),
      appointments,
    });
  });

  app.put('/api/public/businesses/:slug', (req, res) => {
    const biz = findBusinessBySlug(req.params.slug || '');
    if (!biz) {
      res.status(404).json({ error: 'Negocio no encontrado.', code: 'NOT_FOUND' });
      return;
    }
    const isSuperAdmin = verifySystemBearerToken(req.headers.authorization);
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!isSuperAdmin && pin !== biz.pin) {
      res.status(401).json({ error: 'PIN de dueño requerido.', code: 'UNAUTHORIZED' });
      return;
    }
    // Immutable identity fields are never overwritten via PUT.
    const IMMUTABLE_FIELDS = ['id', 'slug', 'createdAt', 'updatedAt'] as const;
    // Owners may edit their profile and landing page, but NEVER server-managed
    // billing, suspension or invite fields. Verified Super Admin (/sistema) CAN.
    const ADMIN_ONLY_FIELDS = [
      'inviteToken',
      'ownerNote',
      'billingCycle',
      'subscriptionStatus',
      'trialEndsAt',
      'subscriptionPaidUntil',
      'status',
      'suspensionReason',
    ] as const;
    const patch = { ...((req.body?.business ?? {}) as Partial<BusinessConfig>) };
    for (const key of IMMUTABLE_FIELDS) {
      delete (patch as Record<string, unknown>)[key];
    }
    if (!isSuperAdmin) {
      for (const key of ADMIN_ONLY_FIELDS) {
        delete (patch as Record<string, unknown>)[key];
      }
    } else {
      // Validate admin-controlled enum fields before persisting
      if (
        patch.status !== undefined &&
        patch.status !== 'active' &&
        patch.status !== 'suspended'
      ) {
        delete patch.status;
      }
      if (
        patch.subscriptionStatus !== undefined &&
        patch.subscriptionStatus !== 'trial' &&
        patch.subscriptionStatus !== 'active' &&
        patch.subscriptionStatus !== 'expired'
      ) {
        delete patch.subscriptionStatus;
      }
      if (
        patch.billingCycle !== undefined &&
        patch.billingCycle !== 'monthly' &&
        patch.billingCycle !== 'quarterly' &&
        patch.billingCycle !== 'semiannual' &&
        patch.billingCycle !== 'annual'
      ) {
        delete patch.billingCycle;
      }
      // If Super Admin explicitly activates subscription or trial, ensure business is not stuck suspended
      if (
        (patch.subscriptionStatus === 'active' || patch.subscriptionStatus === 'trial') &&
        patch.status === undefined &&
        biz.status === 'suspended'
      ) {
        patch.status = 'active';
        patch.suspensionReason = undefined;
      }
    }
    const effectiveForLanding: BusinessConfig = {
      ...biz,
      ...patch,
    };
    if (patch.landingPage !== undefined) {
      const allowPremium =
        evaluateBusinessSubscription(effectiveForLanding).biz.subscriptionStatus === 'active';
      patch.landingPage = sanitizeLandingConfig(patch.landingPage, allowPremium);
    }
    delete patch.collectClientEmail;
    const nextAutomations =
      patch.automations !== undefined
        ? mergeEncryptedAutomations(biz.automations, patch.automations)
        : biz.automations;
    const updated: BusinessConfig = {
      ...biz,
      ...patch,
      ...(nextAutomations ? { automations: nextAutomations } : {}),
      id: biz.id,
      slug: biz.slug,
      createdAt: biz.createdAt,
      updatedAt: new Date().toISOString(),
    };
    const store = getTenantStore();
    store.businesses[biz.id] = updated;
    scheduleTenantPersist(true);
    res.json({ ok: true, business: sanitizeBusinessForOwnerResponse(updated) });
  });

  app.post('/api/public/businesses/:slug/automations/status', (req, res) => {
    const biz = findBusinessBySlug(req.params.slug || '');
    if (!biz) {
      res.status(404).json({ error: 'Negocio no encontrado.', code: 'NOT_FOUND' });
      return;
    }
    const isSuperAdmin = verifySystemBearerToken(req.headers.authorization);
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!isSuperAdmin && pin !== biz.pin) {
      res.status(401).json({ error: 'PIN de dueño requerido.', code: 'UNAUTHORIZED' });
      return;
    }
    res.json({
      ok: true,
      n8nVpsConfigured: isN8nVpsConfigured(),
      logs: getAutomationLogs(biz.id),
    });
  });

  app.post('/api/public/businesses/:slug/automations/test', async (req, res) => {
    const biz = findBusinessBySlug(req.params.slug || '');
    if (!biz) {
      res.status(404).json({ error: 'Negocio no encontrado.', code: 'NOT_FOUND' });
      return;
    }
    const isSuperAdmin = verifySystemBearerToken(req.headers.authorization);
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!isSuperAdmin && pin !== biz.pin) {
      res.status(401).json({ error: 'PIN de dueño requerido.', code: 'UNAUTHORIZED' });
      return;
    }
    const flowId = String(req.body?.flowId ?? '') as AutomationFlowId;
    const validFlows: AutomationFlowId[] = [
      'whatsapp_meta',
      'email_resend',
      'google_review',
      'client_reactivation',
      'custom_webhook',
    ];
    if (!validFlows.includes(flowId)) {
      res.status(400).json({ error: 'Flujo inválido.', code: 'BAD_REQUEST' });
      return;
    }
    const testTarget =
      req.body?.testTarget && typeof req.body.testTarget === 'object'
        ? {
            clientWhatsapp:
              typeof req.body.testTarget.clientWhatsapp === 'string'
                ? req.body.testTarget.clientWhatsapp
                : undefined,
            clientEmail:
              typeof req.body.testTarget.clientEmail === 'string'
                ? req.body.testTarget.clientEmail
                : undefined,
          }
        : undefined;
    const result = await testAutomationFlow(biz, flowId, testTarget);
    res.json({
      ...result,
      n8nVpsConfigured: isN8nVpsConfigured(),
      logs: getAutomationLogs(biz.id),
    });
  });

  app.post('/api/public/businesses/:slug/automations/reactivation-run', async (req, res) => {
    const biz = findBusinessBySlug(req.params.slug || '');
    if (!biz) {
      res.status(404).json({ error: 'Negocio no encontrado.', code: 'NOT_FOUND' });
      return;
    }
    const isSuperAdmin = verifySystemBearerToken(req.headers.authorization);
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!isSuperAdmin && pin !== biz.pin) {
      res.status(401).json({ error: 'PIN de dueño requerido.', code: 'UNAUTHORIZED' });
      return;
    }
    const store = getTenantStore();
    const appointments = Object.values(store.appointments).filter((a) => a.businessId === biz.id);
    const result = await runClientReactivationCampaign(biz, appointments);
    if (result.sentCount > 0 && biz.automations?.flows?.client_reactivation) {
      biz.automations.flows.client_reactivation.lastRunAt = new Date().toISOString();
      scheduleTenantPersist(true);
    }
    res.json({
      ...result,
      logs: getAutomationLogs(biz.id),
    });
  });

  app.post('/api/public/appointments', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp, paymentRateBuckets, 24)) {
      res.status(429).json({ error: 'Demasiadas reservas seguidas.', code: 'RATE_LIMITED' });
      return;
    }
    const apt = (req.body?.appointment ?? req.body) as Partial<Appointment> | undefined;
    if (!apt || typeof apt.token !== 'string' || !apt.token.trim() || typeof apt.businessSlug !== 'string') {
      res.status(400).json({ error: 'Cita inválida.', code: 'BAD_REQUEST' });
      return;
    }
    const biz = findBusinessBySlug(apt.businessSlug);
    if (biz && !evaluateBusinessSubscription(biz).bookingAllowed) {
      res.status(402).json({
        error: 'La agenda de este negocio está pausada temporalmente.',
        code: 'SUBSCRIPTION_EXPIRED',
      });
      return;
    }
    const store = getTenantStore();
    if (store.appointments[apt.token.trim()]) {
      res.status(409).json({
        error: 'Este token de reserva ya existe.',
        code: 'DUPLICATE_TOKEN',
      });
      return;
    }
    const ignoreHoldId =
      typeof req.body?.ignoreHoldId === 'string' ? req.body.ignoreHoldId.trim() : undefined;

    if (apt.dateISO && apt.time && apt.endTime) {
      const conflictCheck = checkSlotConflictOnServer({
        businessSlug: apt.businessSlug,
        dateISO: apt.dateISO,
        time: apt.time,
        endTime: apt.endTime,
        professionalName: apt.professionalName,
        ignoreHoldId,
        ignoreToken: apt.token,
      });
      if (conflictCheck.conflict) {
        res.status(409).json({
          error: 'Ese horario acaba de ser reservado por otra persona.',
          code: 'SLOT_TAKEN',
          reason: conflictCheck.reason,
        });
        return;
      }
    }

    const saved: Appointment = {
      ...(apt as Appointment),
      businessId: biz?.id ?? apt.businessId ?? 'biz-unknown',
      businessSlug: biz?.slug ?? apt.businessSlug,
      createdAt: apt.createdAt ?? new Date().toISOString(),
    };
    store.appointments[saved.token] = saved;
    if (ignoreHoldId && store.holds[ignoreHoldId]) {
      delete store.holds[ignoreHoldId];
    }
    scheduleTenantPersist(true);
    if (biz) {
      void dispatchAutomationEvent('appointment.created', biz, saved);
    }
    res.status(201).json({ ok: true, appointment: saved });
  });

  app.get('/api/public/appointments/:token', (req, res) => {
    const token = (req.params.token || '').trim();
    const store = getTenantStore();
    const apt = store.appointments[token];
    if (!apt) {
      res.status(404).json({ error: 'Cita no encontrada.', code: 'NOT_FOUND' });
      return;
    }
    const biz =
      (apt.businessId ? store.businesses[apt.businessId] : undefined) ??
      findBusinessBySlug(apt.businessSlug);
    res.json({
      ok: true,
      appointment: apt,
      business: biz ? buildPublicBusinessProjection(biz) : null,
    });

    if (biz) {
      const isPt = biz.language === 'pt-BR';
      const needsReview = apt.paymentStatus === 'pending_review';
      void sendPushToBusiness(biz.id, {
        title: needsReview
          ? isPt
            ? `Comprovante para revisar · ${biz.name}`
            : `Comprobante por revisar · ${biz.name}`
          : isPt
            ? `Novo agendamento · ${biz.name}`
            : `Nueva cita · ${biz.name}`,
        body: `${apt.clientName} · ${apt.serviceName} (${apt.dateISO} ${apt.time})`,
        url: `/${biz.slug}/admin`,
        tag: `turno-apt-${apt.token}`,
      });
    }
  });

  app.patch('/api/public/appointments/:token', (req, res) => {
    const token = (req.params.token || '').trim();
    const store = getTenantStore();
    const existing = store.appointments[token];
    if (!existing) {
      res.status(404).json({ error: 'Cita no encontrada.', code: 'NOT_FOUND' });
      return;
    }
    const rawPatch = (req.body?.appointment ?? req.body) as Partial<Appointment>;
    const isSuperAdmin = verifySystemBearerToken(req.headers.authorization);
    const biz =
      (existing.businessId ? store.businesses[existing.businessId] : undefined) ??
      findBusinessBySlug(existing.businessSlug);
    const suppliedPin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const isStaffOrOwner =
      isSuperAdmin ||
      (Boolean(biz && suppliedPin) &&
        (suppliedPin === biz!.pin ||
          (biz!.hasProfessionals && biz!.professionals.some((p) => p.pin === suppliedPin))));

    // Public Magic Pass callers can only reschedule, cancel, or adjust reserved products;
    // they can NEVER tamper with price, paidAmount, paymentStatus, or AI verification fields.
    const patch: Partial<Appointment> = isStaffOrOwner
      ? { ...rawPatch }
      : {
          ...(rawPatch.dateISO !== undefined ? { dateISO: rawPatch.dateISO } : {}),
          ...(rawPatch.time !== undefined ? { time: rawPatch.time } : {}),
          ...(rawPatch.endTime !== undefined ? { endTime: rawPatch.endTime } : {}),
          ...(rawPatch.previousDateISO !== undefined
            ? { previousDateISO: rawPatch.previousDateISO }
            : {}),
          ...(rawPatch.previousTime !== undefined ? { previousTime: rawPatch.previousTime } : {}),
          ...(rawPatch.professionalName !== undefined
            ? { professionalName: rawPatch.professionalName }
            : {}),
          ...(rawPatch.clientName !== undefined ? { clientName: rawPatch.clientName } : {}),
          ...(rawPatch.clientWhatsapp !== undefined
            ? { clientWhatsapp: rawPatch.clientWhatsapp }
            : {}),
          ...(rawPatch.reservedProducts !== undefined
            ? { reservedProducts: rawPatch.reservedProducts }
            : {}),
          ...(rawPatch.productsTotal !== undefined ? { productsTotal: rawPatch.productsTotal } : {}),
          ...(rawPatch.status === 'cancelada' || rawPatch.status === 'reagendada'
            ? { status: rawPatch.status }
            : {}),
        };
    const nextDate = patch.dateISO ?? existing.dateISO;
    const nextTime = patch.time ?? existing.time;
    const nextEnd = patch.endTime ?? existing.endTime;
    const nextPro = patch.professionalName ?? existing.professionalName;
    const nextStatus = patch.status ?? existing.status;

    if (
      nextStatus !== 'cancelada' &&
      (patch.dateISO !== undefined || patch.time !== undefined || patch.endTime !== undefined)
    ) {
      const conflictCheck = checkSlotConflictOnServer({
        businessSlug: existing.businessSlug,
        dateISO: nextDate,
        time: nextTime,
        endTime: nextEnd,
        professionalName: nextPro,
        ignoreToken: existing.token,
      });
      if (conflictCheck.conflict) {
        res.status(409).json({
          error: 'El nuevo horario ya fue ocupado por otra reserva.',
          code: 'SLOT_TAKEN',
          reason: conflictCheck.reason,
        });
        return;
      }
    }

    const updated: Appointment = {
      ...existing,
      ...patch,
      id: existing.id,
      token: existing.token,
      businessId: existing.businessId,
      businessSlug: existing.businessSlug,
      createdAt: existing.createdAt,
    };
    store.appointments[token] = updated;
    scheduleTenantPersist(true);
    if (biz) {
      if (existing.status !== 'cancelada' && updated.status === 'cancelada') {
        void dispatchAutomationEvent('appointment.cancelled', biz, updated);
      } else if (existing.status !== 'completada' && updated.status === 'completada') {
        void dispatchAutomationEvent('appointment.completed', biz, updated);
      } else if (
        updated.status === 'reagendada' ||
        existing.dateISO !== updated.dateISO ||
        existing.time !== updated.time
      ) {
        void dispatchAutomationEvent('appointment.rescheduled', biz, updated);
      }
    }
    res.json({ ok: true, appointment: updated });
  });

  app.get('/api/system/tenants', (req, res) => {
    if (!verifySystemBearerToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Sesión de Super Admin requerida.', code: 'UNAUTHORIZED' });
      return;
    }
    const store = getTenantStore();
    const businesses = Object.values(store.businesses).map(
      (b) => evaluateBusinessSubscription(b).biz
    );
    res.json({
      ok: true,
      businesses,
      appointments: Object.values(store.appointments),
      logs: store.logs,
    });
  });

  app.delete('/api/system/businesses/:id', (req, res) => {
    if (!verifySystemBearerToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Sesión de Super Admin requerida.', code: 'UNAUTHORIZED' });
      return;
    }
    const targetId = decodeURIComponent((req.params.id || '').trim());
    if (!targetId) {
      res.status(400).json({ error: 'ID de negocio requerido.', code: 'BAD_REQUEST' });
      return;
    }

    const store = getTenantStore();
    const targetBiz =
      store.businesses[targetId] ??
      Object.values(store.businesses).find((b) => b.slug === targetId);

    if (!targetBiz) {
      res.status(404).json({ error: 'Negocio no encontrado en el servidor.', code: 'NOT_FOUND' });
      return;
    }

    delete store.businesses[targetBiz.id];

    let deletedAppointments = 0;
    for (const [token, apt] of Object.entries(store.appointments)) {
      if (apt.businessId === targetBiz.id || apt.businessSlug === targetBiz.slug) {
        delete store.appointments[token];
        deletedAppointments += 1;
      }
    }

    let deletedHolds = 0;
    for (const [holdId, hold] of Object.entries(store.holds)) {
      if (hold.businessId === targetBiz.id) {
        delete store.holds[holdId];
        deletedHolds += 1;
      }
    }

    store.logs.unshift({
      id: `log-del-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: 'business',
      severity: 'warning',
      action: 'business_deleted',
      summary: `Negocio "${targetBiz.name}" (${targetBiz.slug}) eliminado de raíz (${deletedAppointments} citas y ${deletedHolds} bloqueos borrados).`,
      businessId: targetBiz.id,
      businessName: targetBiz.name,
      actor: 'Super Admin',
      createdAt: new Date().toISOString(),
    });
    if (store.logs.length > 500) {
      store.logs = store.logs.slice(0, 500);
    }

    scheduleTenantPersist(true);
    res.json({
      ok: true,
      deletedBusinessId: targetBiz.id,
      deletedSlug: targetBiz.slug,
      deletedAppointments,
      deletedHolds,
    });
  });

  // ==================== PWA MANIFEST, ICONS & SERVICE WORKER ====================
  const iconPngCache = new Map<number, Buffer>();
  const getPwaIconPng = async (size: 192 | 512): Promise<Buffer> => {
    const cached = iconPngCache.get(size);
    if (cached) return cached;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="112" fill="#090A0F"/>
      <rect x="16" y="16" width="480" height="480" rx="96" fill="none" stroke="#E5B96F" stroke-opacity="0.45" stroke-width="10"/>
      <text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="290" fill="#E5B96F">T</text>
    </svg>`;
    const buf = await sharp(Buffer.from(svg)).png().toBuffer();
    iconPngCache.set(size, buf);
    return buf;
  };

  app.get('/icon-192.png', async (_req, res) => {
    try {
      res.type('image/png').set('Cache-Control', 'public, max-age=604800').send(await getPwaIconPng(192));
    } catch {
      res.status(500).end();
    }
  });

  app.get('/icon-512.png', async (_req, res) => {
    try {
      res.type('image/png').set('Cache-Control', 'public, max-age=604800').send(await getPwaIconPng(512));
    } catch {
      res.status(500).end();
    }
  });

  app.get('/manifest.webmanifest', (req, res) => {
    const rawStart = typeof req.query.start === 'string' ? req.query.start.trim() : '/';
    const safeStart = rawStart.startsWith('/') && !rawStart.startsWith('//') ? rawStart.slice(0, 160) : '/';
    const rawName = typeof req.query.name === 'string' ? req.query.name.trim() : '';
    const appName = rawName ? rawName.slice(0, 48) : 'Turno';
    res.type('application/manifest+json').set('Cache-Control', 'no-store').json({
      id: safeStart,
      name: appName,
      short_name: appName.slice(0, 20),
      description: 'Agenda automática 24/7, reservas y panel de gestión.',
      start_url: safeStart,
      scope: '/',
      display: 'standalone',
      orientation: 'portrait',
      background_color: '#090A0F',
      theme_color: '#090A0F',
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
      ],
    });
  });

  app.get('/sw.js', (_req, res) => {
    res
      .type('application/javascript')
      .set('Cache-Control', 'no-store')
      .send(`self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request));
});
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = { title: 'Turno · Nueva notificación', body: 'Tienes una actualización en tu agenda.', url: '/', tag: 'turno-alert' };
  try { payload = Object.assign(payload, event.data.json()); } catch { payload.body = event.data.text(); }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag || 'turno-alert',
      renotify: true,
      vibrate: [180, 90, 180],
      data: { url: payload.url || '/' },
    })
  );
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if ('focus' in client) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});`);
  });

  // ==================== PUBLIC SEO ROUTES ====================
  const distDir = path.resolve(__dirname, 'dist');
  let cachedIndexHtml: string | null = null;
  const readIndexHtml = (): string | null => {
    if (cachedIndexHtml) return cachedIndexHtml;
    try {
      cachedIndexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
      return cachedIndexHtml;
    } catch {
      return null;
    }
  };

  app.get('/robots.txt', (req, res) => {
    res
      .type('text/plain')
      .set('Cache-Control', 'public, max-age=3600')
      .send(renderRobotsTxt(getPublicBaseUrl(req)));
  });

  app.get('/sitemap.xml', (req, res) => {
    const store = getTenantStore();
    const list = Object.values(store.businesses)
      .map((biz) => evaluateBusinessSubscription(biz).biz)
      .filter((biz) => biz.status !== 'suspended' && biz.subscriptionStatus !== 'expired');
    res
      .type('application/xml')
      .set('Cache-Control', 'public, max-age=600')
      .send(renderSitemapXml(list, getPublicBaseUrl(req)));
  });

  app.get('/og/:file', async (req, res) => {
    const file = String(req.params.file || '');
    if (!file.toLowerCase().endsWith('.jpg')) {
      res.status(404).end();
      return;
    }
    const biz = findBusinessBySlug(decodeURIComponent(file.slice(0, -4)));
    if (!biz) {
      res.status(404).end();
      return;
    }
    try {
      const image = await buildBusinessOgImage(evaluateBusinessSubscription(biz).biz, distDir);
      res
        .type('image/jpeg')
        .set('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800')
        .send(image);
    } catch {
      res.status(500).end();
    }
  });

  app.get('/b/:slug', (req, res, next) => {
    if (!IS_PROD) {
      next();
      return;
    }
    const biz = findBusinessBySlug(decodeURIComponent(req.params.slug || ''));
    const baseUrl = getPublicBaseUrl(req);
    const html = readIndexHtml();
    if (!biz) {
      // Allow client-side demo (/b/negocio-demo) and Firestore-only businesses to hydrate in the SPA;
      // unknown slugs will render the in-app "Negócio não encontrado" screen.
      if (!html) {
        next();
        return;
      }
      res.type('html').set('Cache-Control', 'no-store').send(html);
      return;
    }
    if (!html) {
      // Dev without a build: let Vite serve its default HTML.
      res.status(503).type('text/plain').send('Build no disponible.');
      return;
    }
    const evaluated = evaluateBusinessSubscription(biz).biz;
    const hasReschedule = typeof req.query.reagendar === 'string' && req.query.reagendar.length > 0;
    const directBooking = req.query.agendar === '1';
    const mode: SeoPageMode = hasReschedule
      ? 'reschedule'
      : directBooking || !evaluated.landingPage?.enabled
        ? 'booking'
        : 'landing';
    const noindex =
      evaluated.status === 'suspended' || evaluated.subscriptionStatus === 'expired';
    const head = renderBusinessHead(evaluated, { mode, baseUrl, noindex });
    res
      .type('html')
      .set('Cache-Control', 'public, max-age=0, must-revalidate')
      .send(injectSeoIntoHtml(html, head, evaluated.language ?? 'pt-BR'));
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Global Express error shield: return clean JSON on malformed JSON / oversized payloads
  app.use(
    (
      err: { status?: number; statusCode?: number; type?: string; message?: string },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      const status = err.statusCode || err.status || 500;
      if (err.type === 'entity.too.large' || status === 413) {
        res.status(413).json({
          error: 'La imagen o archivo enviado es demasiado grande. Intenta con uno más ligero.',
          code: 'PAYLOAD_TOO_LARGE',
        });
        return;
      }
      if (err instanceof SyntaxError || err.type === 'entity.parse.failed') {
        res.status(400).json({ error: 'Formato JSON inválido.', code: 'BAD_REQUEST' });
        return;
      }
      console.error('[express-error]', err.message || err);
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: 'Error interno del servidor.',
        code: 'INTERNAL_ERROR',
      });
    }
  );

  const server = app.listen(PORT, '0.0.0.0', () => {
    logger.info({ port: PORT, env: IS_PROD ? 'production' : 'development', storage: getSqliteHealthInfo() }, `Turno server listening on http://0.0.0.0:${PORT}`);
    startReminderScheduler();

    // Automatically externalize any legacy base64 business images into deduplicated .webp files on disk
    void (async () => {
      try {
        const tStore = getTenantStore();
        let totalConverted = 0;
        for (const [id, biz] of Object.entries(tStore.businesses)) {
          const { business: cleaned, convertedCount } = await externalizeBusinessImages(biz);
          if (convertedCount > 0) {
            tStore.businesses[id] = cleaned;
            totalConverted += convertedCount;
          }
        }
        if (totalConverted > 0) {
          scheduleTenantPersist(true);
          logger.info({ totalConverted }, 'Migrated embedded base64 business images to .webp files on disk');
        }
      } catch (err) {
        logger.warn({ err }, 'Startup media migration skipped');
      }
    })();
  });

  const gracefulShutdown = (signal: string) => {
    console.log(`[shutdown] Received ${signal}, flushing state to disk...`);
    stopReminderScheduler();
    scheduleStatePersist(true);
    scheduleTenantPersist(true);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[uncaughtException]', err);
  scheduleStatePersist(true);
  scheduleTenantPersist(true);
});

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
