import crypto from 'crypto';
import { PaymentVerificationError } from './paymentVerifierService';
import { getServerState, scheduleStatePersist } from './stateStore';

const MERCADOPAGO_API_BASE = 'https://api.mercadopago.com';
const MP_REQUEST_TIMEOUT_MS = 18_000;
const PAYMENT_ID_PATTERN = /^\d{4,24}$/;

interface CachedMpPaymentRecord {
  paymentId: string;
  status: string;
  statusDetail: string;
  approved: boolean;
  externalReference: string | null;
  verifiedAt: string;
  updatedAtMs: number;
}

// Authoritative server-side cache updated by Mercado Pago webhooks and direct API polling (persisted)
const mpPaymentCache = new Map<string, CachedMpPaymentRecord>(
  Object.entries(getServerState().mpPayments) as unknown as [string, CachedMpPaymentRecord][]
);
const MAX_CACHED_PAYMENTS = 2000;

function getConfiguredEnv(name: string): string | null {
  const raw = process.env[name]?.trim();
  if (!raw) return null;
  if (raw.startsWith('MY_') && raw.endsWith('_KEY')) return null;
  return raw;
}

export function isMercadoPagoConfigured(): boolean {
  return Boolean(getConfiguredEnv('MERCADOPAGO_ACCESS_TOKEN'));
}

function getWebhookNotificationUrl(): string | undefined {
  const appUrl = getConfiguredEnv('APP_URL');
  if (!appUrl) return undefined;
  try {
    const parsed = new URL(appUrl);
    if (parsed.protocol !== 'https:') return undefined;
    if (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname.endsWith('.local')
    ) {
      return undefined;
    }
    return `${parsed.origin}/api/webhooks/mercadopago`;
  } catch {
    return undefined;
  }
}

function cacheMpRecord(record: CachedMpPaymentRecord): void {
  const persisted = getServerState();
  if (mpPaymentCache.size >= MAX_CACHED_PAYMENTS) {
    const oldest = mpPaymentCache.keys().next().value;
    if (oldest) {
      mpPaymentCache.delete(oldest);
      delete persisted.mpPayments[oldest];
    }
  }
  mpPaymentCache.set(record.paymentId, record);
  persisted.mpPayments[record.paymentId] = record as unknown as Record<string, unknown>;
  scheduleStatePersist();
}

export interface CreateMpPixInput {
  amount: number;
  description: string;
  payerName: string;
  payerEmail?: string;
  holdId?: string;
  expiresInMinutes?: number;
}

export interface CreateMpPixResult {
  liveMode: boolean;
  paymentId?: string;
  status?: string;
  qrCode?: string;
  qrCodeBase64?: string;
  ticketUrl?: string;
  expiresAt?: string;
  gatewayRef?: string;
}

export async function createMercadoPagoPixPayment(
  input: CreateMpPixInput
): Promise<CreateMpPixResult> {
  if (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 1_000_000) {
    throw new PaymentVerificationError(
      'INVALID_AMOUNT',
      'O valor do Pix deve ser maior que zero.',
      400
    );
  }

  const accessToken = getConfiguredEnv('MERCADOPAGO_ACCESS_TOKEN');
  if (!accessToken) {
    return { liveMode: false };
  }

  const expiresMin = Math.min(30, Math.max(5, Math.round(input.expiresInMinutes ?? 10)));
  const expiresAtDate = new Date(Date.now() + expiresMin * 60_000);
  const dateOfExpiration = expiresAtDate.toISOString();

  const cleanNameParts = input.payerName
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .filter(Boolean);
  const firstName = (cleanNameParts[0] || 'Cliente').slice(0, 60);
  const lastName = (cleanNameParts.slice(1).join(' ') || 'Turno').slice(0, 60);

  const safeEmail =
    input.payerEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.payerEmail.trim())
      ? input.payerEmail.trim().slice(0, 120)
      : `cliente.${crypto.randomBytes(4).toString('hex')}@pagamentos.turno.app`;

  const idempotencyKey =
    input.holdId && /^[a-zA-Z0-9_\-]{4,64}$/.test(input.holdId)
      ? `turno-pix-${input.holdId}`
      : `turno-pix-${crypto.randomUUID()}`;

  const notificationUrl = getWebhookNotificationUrl();

  const payload: Record<string, unknown> = {
    transaction_amount: Math.round(input.amount * 100) / 100,
    description: input.description.trim().slice(0, 140) || 'Sinal de agendamento',
    payment_method_id: 'pix',
    date_of_expiration: dateOfExpiration,
    external_reference: input.holdId ? input.holdId.slice(0, 64) : undefined,
    notification_url: notificationUrl,
    payer: {
      email: safeEmail,
      first_name: firstName,
      last_name: lastName,
    },
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), MP_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${MERCADOPAGO_API_BASE}/v1/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        'X-Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => null)) as {
      id?: number | string;
      status?: string;
      status_detail?: string;
      external_reference?: string | null;
      message?: string;
      point_of_interaction?: {
        transaction_data?: {
          qr_code?: string;
          qr_code_base64?: string;
          ticket_url?: string;
        };
      };
    } | null;

    if (!response.ok || !data?.id) {
      throw new PaymentVerificationError(
        'MERCADOPAGO_CREATE_ERROR',
        data?.message
          ? `Mercado Pago: ${data.message}`
          : 'Não foi possível gerar o Pix dinâmico no Mercado Pago.',
        response.status >= 400 && response.status < 500 ? 400 : 502
      );
    }

    const paymentId = String(data.id);
    const txData = data.point_of_interaction?.transaction_data;
    const rawBase64 = txData?.qr_code_base64?.replace(/\s+/g, '') || '';
    const safeBase64 = /^[A-Za-z0-9+/=]+$/.test(rawBase64) ? rawBase64 : undefined;
    const status = typeof data.status === 'string' ? data.status : 'pending';
    const approved = status === 'approved';

    cacheMpRecord({
      paymentId,
      status,
      statusDetail: typeof data.status_detail === 'string' ? data.status_detail : '',
      approved,
      externalReference: typeof data.external_reference === 'string' ? data.external_reference : null,
      verifiedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    });

    return {
      liveMode: true,
      paymentId,
      status,
      qrCode: typeof txData?.qr_code === 'string' ? txData.qr_code : undefined,
      qrCodeBase64: safeBase64,
      ticketUrl:
        typeof txData?.ticket_url === 'string' && txData.ticket_url.startsWith('https://')
          ? txData.ticket_url
          : undefined,
      expiresAt: dateOfExpiration,
      gatewayRef: `MP-PIX-${paymentId}`,
    };
  } catch (err: unknown) {
    if (err instanceof PaymentVerificationError) throw err;
    throw new PaymentVerificationError(
      'MERCADOPAGO_NETWORK_ERROR',
      'Tempo esgotado ao conectar com o Mercado Pago. Use a Chave Pix com verificação por IA.',
      502
    );
  } finally {
    clearTimeout(timeout);
  }
}

export interface MpPixStatusResult {
  paymentId: string;
  status: string;
  statusDetail: string;
  approved: boolean;
  gatewayRef: string;
  verifiedAt: string;
}

export async function getMercadoPagoPixStatus(paymentId: string): Promise<MpPixStatusResult> {
  const cleanId = paymentId.trim();
  if (!PAYMENT_ID_PATTERN.test(cleanId)) {
    throw new PaymentVerificationError('INVALID_PAYMENT_ID', 'ID de pagamento inválido.', 400);
  }

  // If already confirmed via verified webhook, return immediately
  const cached = mpPaymentCache.get(cleanId);
  if (cached?.approved) {
    return {
      paymentId: cached.paymentId,
      status: cached.status,
      statusDetail: cached.statusDetail,
      approved: true,
      gatewayRef: `MP-PIX-${cached.paymentId}`,
      verifiedAt: cached.verifiedAt,
    };
  }

  const accessToken = getConfiguredEnv('MERCADOPAGO_ACCESS_TOKEN');
  if (!accessToken) {
    throw new PaymentVerificationError(
      'MERCADOPAGO_NOT_CONFIGURED',
      'Mercado Pago não configurado no servidor.',
      503
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), MP_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${MERCADOPAGO_API_BASE}/v1/payments/${cleanId}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => null)) as {
      id?: number | string;
      status?: string;
      status_detail?: string;
      external_reference?: string | null;
    } | null;

    if (!response.ok || !data?.id) {
      throw new PaymentVerificationError(
        'MERCADOPAGO_STATUS_ERROR',
        'Não foi possível consultar o status do Pix no Mercado Pago.',
        502
      );
    }

    const status = typeof data.status === 'string' ? data.status : 'pending';
    const statusDetail = typeof data.status_detail === 'string' ? data.status_detail : '';
    const approved = status === 'approved';
    const verifiedAt = new Date().toISOString();

    cacheMpRecord({
      paymentId: cleanId,
      status,
      statusDetail,
      approved,
      externalReference: typeof data.external_reference === 'string' ? data.external_reference : null,
      verifiedAt,
      updatedAtMs: Date.now(),
    });

    return {
      paymentId: cleanId,
      status,
      statusDetail,
      approved,
      gatewayRef: `MP-PIX-${cleanId}`,
      verifiedAt,
    };
  } catch (err: unknown) {
    if (err instanceof PaymentVerificationError) throw err;
    throw new PaymentVerificationError(
      'MERCADOPAGO_NETWORK_ERROR',
      'Erro temporário ao consultar status do Mercado Pago.',
      502
    );
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Verifies Mercado Pago's `x-signature` HMAC-SHA256 header when MERCADOPAGO_WEBHOOK_SECRET is configured.
 * Manifest format per Mercado Pago docs: `id:[data.id];request-id:[x-request-id];ts:[ts];`
 */
export function verifyMercadoPagoWebhookSignature(params: {
  xSignature?: string;
  xRequestId?: string;
  dataId: string;
}): boolean {
  const secret = getConfiguredEnv('MERCADOPAGO_WEBHOOK_SECRET');
  if (!secret) {
    // When webhook secret isn't set, we still never trust the payload — we always re-query Mercado Pago API directly
    return true;
  }
  if (!params.xSignature) return false;

  const parts = params.xSignature.split(',');
  let ts = '';
  let v1 = '';
  for (const part of parts) {
    const [k, v] = part.split('=').map((s) => s.trim());
    if (k === 'ts' && v) ts = v;
    if (k === 'v1' && v) v1 = v;
  }
  if (!ts || !v1 || !/^[a-f0-9]{64}$/i.test(v1)) return false;

  const manifest = `id:${params.dataId.toLowerCase()};request-id:${(params.xRequestId || '').trim()};ts:${ts};`;
  const expectedHex = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

  try {
    return crypto.timingSafeEqual(
      Buffer.from(v1.toLowerCase(), 'hex'),
      Buffer.from(expectedHex.toLowerCase(), 'hex')
    );
  } catch {
    return false;
  }
}

export async function processMercadoPagoWebhook(params: {
  dataId: string;
  xSignature?: string;
  xRequestId?: string;
}): Promise<{ ok: boolean; status?: string; approved?: boolean }> {
  const cleanId = params.dataId.trim();
  if (!PAYMENT_ID_PATTERN.test(cleanId)) {
    return { ok: false };
  }

  const sigOk = verifyMercadoPagoWebhookSignature({
    xSignature: params.xSignature,
    xRequestId: params.xRequestId,
    dataId: cleanId,
  });
  if (!sigOk) {
    throw new PaymentVerificationError('INVALID_WEBHOOK_SIGNATURE', 'Assinatura de webhook inválida.', 401);
  }

  if (!isMercadoPagoConfigured()) {
    return { ok: true };
  }

  // Always verify authoritatively with Mercado Pago's own API (never trust webhook body alone)
  const verified = await getMercadoPagoPixStatus(cleanId);
  return {
    ok: true,
    status: verified.status,
    approved: verified.approved,
  };
}
