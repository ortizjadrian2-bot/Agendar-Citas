import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  confirmGatewayPayment,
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
import { BASE_MONTHLY_PRICE, calculatePlanPricing } from './src/config/pricing';
import type { BillingCycleId, PaymentMethodId } from './src/types';

// Authoritative server-side monthly base prices (modifiable ONLY by verified Super Admin)
let serverSubscriptionBasePrices = {
  usd: BASE_MONTHLY_PRICE.es.amount,
  brl: BASE_MONTHLY_PRICE['pt-BR'].amount,
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Per-IP sliding window rate limiter for payment & AI receipt verification endpoints (12 req / minute)
const paymentRateBuckets = new Map<string, number[]>();
const systemAuthRateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const PAYMENT_RATE_MAX_REQUESTS = 12;
const SYSTEM_AUTH_MAX_REQUESTS = 6;

function isRateLimited(
  ip: string,
  buckets = paymentRateBuckets,
  maxRequests = PAYMENT_RATE_MAX_REQUESTS
): boolean {
  const now = Date.now();
  const timestamps = (buckets.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (timestamps.length >= maxRequests) {
    buckets.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  buckets.set(ip, timestamps);
  return false;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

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

  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Super Admin (/sistema) server-side passcode auth routes
  app.get('/api/system/auth/status', (req, res) => {
    res.json({
      mode: getSystemAuthMode(),
      authenticated: verifySystemBearerToken(req.headers.authorization),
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
    const body = (req.body ?? {}) as Record<string, unknown>;
    const passcode = typeof body.passcode === 'string' ? body.passcode : '';
    const result = claimInitialSystemPasscode(passcode);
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
    const body = (req.body ?? {}) as Record<string, unknown>;
    const passcode = typeof body.passcode === 'string' ? body.passcode : '';
    const result = authenticateSystemPasscode(passcode);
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
      res.json({
        sessionId: result.sessionId,
        paid: result.paid && isPlatformSub,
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Turno server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
