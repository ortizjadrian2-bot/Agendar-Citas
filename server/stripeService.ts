import crypto from 'crypto';
import { PaymentVerificationError } from './paymentVerifierService';
import { getServerState, scheduleStatePersist } from './stateStore';

const STRIPE_API_BASE = 'https://api.stripe.com/v1';
const STRIPE_REQUEST_TIMEOUT_MS = 18_000;
const SESSION_ID_PATTERN = /^cs_(test|live)_[a-zA-Z0-9]{16,120}$/;
const CONNECT_ACCOUNT_PATTERN = /^acct_[a-zA-Z0-9]{8,32}$/;
const WEBHOOK_TOLERANCE_SECONDS = 300; // 5-minute replay window

interface CachedStripeSessionRecord {
  sessionId: string;
  status: string;
  paymentStatus: string;
  paid: boolean;
  gatewayRef: string;
  verifiedAt: string;
  updatedAtMs: number;
  metadata?: StripeSessionMetadata;
}

// Authoritative server-side cache updated by verified Stripe webhooks and direct Stripe API polling (persisted)
const stripeSessionCache = new Map<string, CachedStripeSessionRecord>(
  Object.entries(getServerState().stripeSessions) as unknown as [string, CachedStripeSessionRecord][]
);
const MAX_CACHED_SESSIONS = 2000;

function getConfiguredEnv(name: string): string | null {
  const raw = process.env[name]?.trim();
  if (!raw) return null;
  if (raw.startsWith('MY_') && raw.endsWith('_KEY')) return null;
  return raw;
}

export function isStripeConfigured(): boolean {
  const key = getConfiguredEnv('STRIPE_SECRET_KEY');
  return Boolean(key && (key.startsWith('sk_live_') || key.startsWith('sk_test_') || key.startsWith('rk_')));
}

export function normalizeStripeConnectAccountId(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!CONNECT_ACCOUNT_PATTERN.test(trimmed)) return undefined;
  return trimmed;
}

function resolveSafeReturnOrigin(fallbackOrigin?: string): string {
  const candidates = [getConfiguredEnv('APP_URL'), fallbackOrigin];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // ignore invalid URL
    }
  }
  return 'http://localhost:3000';
}

function cacheStripeRecord(record: CachedStripeSessionRecord): void {
  const persisted = getServerState();
  if (stripeSessionCache.size >= MAX_CACHED_SESSIONS) {
    const oldest = stripeSessionCache.keys().next().value;
    if (oldest) {
      stripeSessionCache.delete(oldest);
      delete persisted.stripeSessions[oldest];
    }
  }
  stripeSessionCache.set(record.sessionId, record);
  persisted.stripeSessions[record.sessionId] = record as unknown as Record<string, unknown>;
  scheduleStatePersist();
}

function formatGatewayRef(sessionId: string): string {
  const suffix = sessionId.slice(-10).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return `STR-${suffix || 'LIVE'}`;
}

export interface CreateStripeSessionInput {
  amount: number;
  currency: 'usd' | 'brl' | 'eur' | 'mxn';
  description: string;
  businessName: string;
  businessSlug?: string;
  customerName?: string;
  holdId?: string;
  stripeConnectAccountId?: string;
  returnOrigin?: string;
}

export interface CreateStripeSessionResult {
  liveMode: boolean;
  sessionId?: string;
  checkoutUrl?: string;
  expiresAt?: string;
  gatewayRef?: string;
  connectedAccountRouted?: boolean;
}

export async function createStripeCheckoutSession(
  input: CreateStripeSessionInput
): Promise<CreateStripeSessionResult> {
  if (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 1_000_000) {
    throw new PaymentVerificationError(
      'INVALID_AMOUNT',
      'El monto del pago debe ser mayor que cero.',
      400
    );
  }

  const secretKey = getConfiguredEnv('STRIPE_SECRET_KEY');
  if (!secretKey || !isStripeConfigured()) {
    return { liveMode: false };
  }

  const unitAmount = Math.round(input.amount * 100);
  if (unitAmount < 50) {
    throw new PaymentVerificationError(
      'AMOUNT_TOO_SMALL',
      'El monto mínimo para pagos con tarjeta en Stripe es 0.50.',
      400
    );
  }

  const origin = resolveSafeReturnOrigin(input.returnOrigin);
  const safeSlug =
    input.businessSlug && /^[a-z0-9\-]{2,96}$/.test(input.businessSlug)
      ? input.businessSlug
      : '';
  const baseReturnPath = safeSlug ? `/b/${safeSlug}` : '/';
  const successUrl = `${origin}${baseReturnPath}?stripe_status=success&stripe_session_id={CHECKOUT_SESSION_ID}`;
  const cancelUrl = `${origin}${baseReturnPath}?stripe_status=cancel`;

  // Stripe requires expires_at to be at least 30 minutes from now
  const expiresAtUnix = Math.floor(Date.now() / 1000) + 1860;
  const expiresAtIso = new Date(expiresAtUnix * 1000).toISOString();

  const productName = `${input.businessName.trim().slice(0, 60) || 'Turno'} · ${
    input.description.trim().slice(0, 90) || 'Anticipo de cita'
  }`;

  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set('payment_method_types[0]', 'card');
  form.set('line_items[0][quantity]', '1');
  form.set('line_items[0][price_data][currency]', input.currency);
  form.set('line_items[0][price_data][unit_amount]', String(unitAmount));
  form.set('line_items[0][price_data][product_data][name]', productName);
  form.set('success_url', successUrl);
  form.set('cancel_url', cancelUrl);
  form.set('expires_at', String(expiresAtUnix));

  if (input.holdId && /^[a-zA-Z0-9_\-]{4,64}$/.test(input.holdId)) {
    form.set('client_reference_id', input.holdId);
    form.set('metadata[holdId]', input.holdId);
  }
  if (safeSlug) {
    form.set('metadata[businessSlug]', safeSlug);
  }
  if (input.customerName?.trim()) {
    form.set('metadata[customerName]', input.customerName.trim().slice(0, 80));
  }

  const connectAcct = normalizeStripeConnectAccountId(input.stripeConnectAccountId);
  if (connectAcct) {
    form.set('payment_intent_data[transfer_data][destination]', connectAcct);
  }

  const idempotencyKey =
    input.holdId && /^[a-zA-Z0-9_\-]{4,64}$/.test(input.holdId)
      ? `turno-stripe-${input.holdId}-${unitAmount}`
      : `turno-stripe-${crypto.randomUUID()}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), STRIPE_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${STRIPE_API_BASE}/checkout/sessions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Idempotency-Key': idempotencyKey,
      },
      body: form.toString(),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => null)) as {
      id?: string;
      url?: string;
      status?: string;
      payment_status?: string;
      error?: { message?: string };
    } | null;

    if (!response.ok || !data?.id || !data?.url || !data.url.startsWith('https://')) {
      throw new PaymentVerificationError(
        'STRIPE_CREATE_ERROR',
        data?.error?.message
          ? `Stripe: ${data.error.message}`
          : 'No pudimos crear la sesión de pago en Stripe.',
        response.status >= 400 && response.status < 500 ? 400 : 502
      );
    }

    const sessionId = data.id;
    const gatewayRef = formatGatewayRef(sessionId);
    const paymentStatus = typeof data.payment_status === 'string' ? data.payment_status : 'unpaid';
    const status = typeof data.status === 'string' ? data.status : 'open';

    cacheStripeRecord({
      sessionId,
      status,
      paymentStatus,
      paid: paymentStatus === 'paid',
      gatewayRef,
      verifiedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    });

    return {
      liveMode: true,
      sessionId,
      checkoutUrl: data.url,
      expiresAt: expiresAtIso,
      gatewayRef,
      connectedAccountRouted: Boolean(connectAcct),
    };
  } catch (err: unknown) {
    if (err instanceof PaymentVerificationError) throw err;
    throw new PaymentVerificationError(
      'STRIPE_NETWORK_ERROR',
      'No pudimos conectar con Stripe en este momento. Intenta de nuevo o usa transferencia.',
      502
    );
  } finally {
    clearTimeout(timeout);
  }
}

export interface StripeSessionMetadata {
  kind?: string;
  businessId?: string;
  businessSlug?: string;
  billingCycle?: string;
}

export interface CreatePlatformSubscriptionSessionInput {
  businessId: string;
  businessSlug: string;
  businessName: string;
  billingCycle: 'monthly' | 'quarterly' | 'semiannual' | 'annual';
  language: 'es' | 'pt-BR';
  amount: number;
  returnOrigin?: string;
}

export async function createPlatformSubscriptionCheckoutSession(
  input: CreatePlatformSubscriptionSessionInput
): Promise<CreateStripeSessionResult> {
  if (!Number.isFinite(input.amount) || input.amount < 1 || input.amount > 100_000) {
    throw new PaymentVerificationError(
      'INVALID_AMOUNT',
      'El monto de la suscripción no es válido.',
      400
    );
  }

  const secretKey = getConfiguredEnv('STRIPE_SECRET_KEY');
  if (!secretKey || !isStripeConfigured()) {
    return { liveMode: false };
  }

  const unitAmount = Math.round(input.amount * 100);
  const currency = input.language === 'pt-BR' ? 'brl' : 'usd';
  const origin = resolveSafeReturnOrigin(input.returnOrigin);
  const safeSlug = /^[a-z0-9\-]{2,96}$/.test(input.businessSlug) ? input.businessSlug : '';
  const safeBizId = /^[a-zA-Z0-9_\-]{1,128}$/.test(input.businessId) ? input.businessId : 'biz';
  const slugParam = safeSlug ? `slug=${encodeURIComponent(safeSlug)}&` : '';
  const successUrl = `${origin}/admin?${slugParam}sub_stripe_status=success&sub_stripe_session_id={CHECKOUT_SESSION_ID}`;
  const cancelUrl = `${origin}/admin?${slugParam}sub_stripe_status=cancel`;

  const cycleNames: Record<CreatePlatformSubscriptionSessionInput['billingCycle'], string> = {
    monthly: input.language === 'pt-BR' ? 'Plano Mensal (1 mês)' : 'Plan Mensual (1 mes)',
    quarterly: input.language === 'pt-BR' ? 'Plano Trimestral (3 meses)' : 'Plan Trimestral (3 meses)',
    semiannual: input.language === 'pt-BR' ? 'Plano Semestral (6 meses)' : 'Plan Semestral (6 meses)',
    annual: input.language === 'pt-BR' ? 'Plano Anual (12 meses)' : 'Plan Anual (12 meses)',
  };

  const expiresAtUnix = Math.floor(Date.now() / 1000) + 1860;
  const expiresAtIso = new Date(expiresAtUnix * 1000).toISOString();
  const productName = `Turno Pro · ${cycleNames[input.billingCycle]} · ${input.businessName.trim().slice(0, 60)}`;

  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set('payment_method_types[0]', 'card');
  form.set('line_items[0][quantity]', '1');
  form.set('line_items[0][price_data][currency]', currency);
  form.set('line_items[0][price_data][unit_amount]', String(unitAmount));
  form.set('line_items[0][price_data][product_data][name]', productName);
  form.set('success_url', successUrl);
  form.set('cancel_url', cancelUrl);
  form.set('expires_at', String(expiresAtUnix));
  form.set('client_reference_id', safeBizId);
  form.set('metadata[kind]', 'platform_subscription');
  form.set('metadata[businessId]', safeBizId);
  form.set('metadata[businessSlug]', safeSlug);
  form.set('metadata[billingCycle]', input.billingCycle);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), STRIPE_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${STRIPE_API_BASE}/checkout/sessions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Idempotency-Key': `turno-sub-${safeBizId}-${input.billingCycle}-${Math.floor(Date.now() / 30000)}`,
      },
      body: form.toString(),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => null)) as {
      id?: string;
      url?: string;
      status?: string;
      payment_status?: string;
      error?: { message?: string };
    } | null;

    if (!response.ok || !data?.id || !data?.url || !data.url.startsWith('https://')) {
      throw new PaymentVerificationError(
        'STRIPE_CREATE_ERROR',
        data?.error?.message
          ? `Stripe: ${data.error.message}`
          : 'No pudimos crear la sesión de pago de suscripción en Stripe.',
        response.status >= 400 && response.status < 500 ? 400 : 502
      );
    }

    const sessionId = data.id;
    const gatewayRef = formatGatewayRef(sessionId);
    const paymentStatus = typeof data.payment_status === 'string' ? data.payment_status : 'unpaid';
    const status = typeof data.status === 'string' ? data.status : 'open';

    cacheStripeRecord({
      sessionId,
      status,
      paymentStatus,
      paid: paymentStatus === 'paid',
      gatewayRef,
      verifiedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
      metadata: {
        kind: 'platform_subscription',
        businessId: safeBizId,
        businessSlug: safeSlug,
        billingCycle: input.billingCycle,
      },
    });

    return {
      liveMode: true,
      sessionId,
      checkoutUrl: data.url,
      expiresAt: expiresAtIso,
      gatewayRef,
    };
  } catch (err: unknown) {
    if (err instanceof PaymentVerificationError) throw err;
    throw new PaymentVerificationError(
      'STRIPE_NETWORK_ERROR',
      'No pudimos conectar con Stripe en este momento. Intenta de nuevo o usa transferencia.',
      502
    );
  } finally {
    clearTimeout(timeout);
  }
}

export interface StripeSessionStatusResult {
  sessionId: string;
  status: string;
  paymentStatus: string;
  paid: boolean;
  gatewayRef: string;
  verifiedAt: string;
  metadata?: StripeSessionMetadata;
}

export async function getStripeSessionStatus(
  sessionId: string
): Promise<StripeSessionStatusResult> {
  const cleanId = sessionId.trim();
  if (!SESSION_ID_PATTERN.test(cleanId)) {
    throw new PaymentVerificationError('INVALID_SESSION_ID', 'ID de sesión Stripe inválido.', 400);
  }

  // Return immediately if already authoritatively confirmed via webhook or prior poll
  const cached = stripeSessionCache.get(cleanId);
  if (cached?.paid) {
    return {
      sessionId: cached.sessionId,
      status: cached.status,
      paymentStatus: cached.paymentStatus,
      paid: true,
      gatewayRef: cached.gatewayRef,
      verifiedAt: cached.verifiedAt,
      metadata: cached.metadata,
    };
  }

  const secretKey = getConfiguredEnv('STRIPE_SECRET_KEY');
  if (!secretKey || !isStripeConfigured()) {
    throw new PaymentVerificationError(
      'STRIPE_NOT_CONFIGURED',
      'Stripe no está configurado en el servidor.',
      503
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), STRIPE_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${STRIPE_API_BASE}/checkout/sessions/${cleanId}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
      },
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => null)) as {
      id?: string;
      status?: string;
      payment_status?: string;
      metadata?: Record<string, unknown>;
    } | null;

    if (!response.ok || !data?.id) {
      throw new PaymentVerificationError(
        'STRIPE_STATUS_ERROR',
        'No pudimos consultar el estado del pago en Stripe.',
        502
      );
    }

    const status = typeof data.status === 'string' ? data.status : 'open';
    const paymentStatus = typeof data.payment_status === 'string' ? data.payment_status : 'unpaid';
    const paid = paymentStatus === 'paid';
    const gatewayRef = formatGatewayRef(cleanId);
    const verifiedAt = new Date().toISOString();
    const rawMeta = data.metadata ?? {};
    const metadata: StripeSessionMetadata = {
      kind: typeof rawMeta.kind === 'string' ? rawMeta.kind : undefined,
      businessId: typeof rawMeta.businessId === 'string' ? rawMeta.businessId : undefined,
      businessSlug: typeof rawMeta.businessSlug === 'string' ? rawMeta.businessSlug : undefined,
      billingCycle: typeof rawMeta.billingCycle === 'string' ? rawMeta.billingCycle : undefined,
    };

    cacheStripeRecord({
      sessionId: cleanId,
      status,
      paymentStatus,
      paid,
      gatewayRef,
      verifiedAt,
      updatedAtMs: Date.now(),
      metadata,
    });

    return {
      sessionId: cleanId,
      status,
      paymentStatus,
      paid,
      gatewayRef,
      verifiedAt,
      metadata,
    };
  } catch (err: unknown) {
    if (err instanceof PaymentVerificationError) throw err;
    throw new PaymentVerificationError(
      'STRIPE_NETWORK_ERROR',
      'Error temporal al consultar el estado de Stripe.',
      502
    );
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Verifies Stripe's `Stripe-Signature` HMAC-SHA256 header over the exact raw request payload.
 */
export function verifyStripeWebhookSignature(params: {
  rawBody: string;
  stripeSignature?: string;
}): boolean {
  const webhookSecret = getConfiguredEnv('STRIPE_WEBHOOK_SECRET');
  if (!webhookSecret) {
    // When STRIPE_WEBHOOK_SECRET is not set, we never trust the payload — we always re-query Stripe API directly.
    return true;
  }
  if (!params.stripeSignature) return false;

  const parts = params.stripeSignature.split(',');
  let timestampStr = '';
  const signatures: string[] = [];

  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key === 't' && /^\d+$/.test(val)) {
      timestampStr = val;
    } else if (key === 'v1' && /^[a-f0-9]{64}$/i.test(val)) {
      signatures.push(val.toLowerCase());
    }
  }

  if (!timestampStr || signatures.length === 0) return false;

  const timestampSec = Number(timestampStr);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(timestampSec) || Math.abs(nowSec - timestampSec) > WEBHOOK_TOLERANCE_SECONDS) {
    return false;
  }

  const signedPayload = `${timestampStr}.${params.rawBody}`;
  const expectedHex = crypto
    .createHmac('sha256', webhookSecret)
    .update(signedPayload, 'utf8')
    .digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  for (const sig of signatures) {
    try {
      const candidateBuf = Buffer.from(sig, 'hex');
      if (
        candidateBuf.length === expectedBuf.length &&
        crypto.timingSafeEqual(candidateBuf, expectedBuf)
      ) {
        return true;
      }
    } catch {
      // continue checking remaining signatures
    }
  }

  return false;
}

export async function processStripeWebhook(params: {
  rawBody: string;
  stripeSignature?: string;
}): Promise<{ ok: boolean; sessionId?: string; paid?: boolean }> {
  const sigOk = verifyStripeWebhookSignature({
    rawBody: params.rawBody,
    stripeSignature: params.stripeSignature,
  });

  if (!sigOk) {
    throw new PaymentVerificationError(
      'INVALID_WEBHOOK_SIGNATURE',
      'Firma de webhook de Stripe inválida.',
      401
    );
  }

  let parsedEvent: {
    type?: string;
    data?: { object?: { id?: string } };
  } | null = null;

  try {
    parsedEvent = JSON.parse(params.rawBody) as {
      type?: string;
      data?: { object?: { id?: string } };
    };
  } catch {
    throw new PaymentVerificationError('INVALID_WEBHOOK_JSON', 'Cuerpo de webhook inválido.', 400);
  }

  const eventType = parsedEvent?.type;
  const sessionId = parsedEvent?.data?.object?.id;

  if (
    (eventType === 'checkout.session.completed' ||
      eventType === 'checkout.session.async_payment_succeeded') &&
    typeof sessionId === 'string' &&
    SESSION_ID_PATTERN.test(sessionId.trim())
  ) {
    if (!isStripeConfigured()) {
      return { ok: true };
    }
    // Always verify authoritatively with Stripe's own API (never trust webhook body alone)
    const verified = await getStripeSessionStatus(sessionId.trim());
    return {
      ok: true,
      sessionId: verified.sessionId,
      paid: verified.paid,
    };
  }

  return { ok: true };
}
