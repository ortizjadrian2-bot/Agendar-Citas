import crypto from 'crypto';
import type {
  AutomationDeliveryChannel,
  BusinessAutomationConfig,
  BusinessConfig,
  ClientReactivationFlowConfig,
  CustomWebhookFlowConfig,
  EmailResendFlowConfig,
  GoogleReviewFlowConfig,
  WhatsAppMetaFlowConfig,
} from '../src/types';

const ENC_PREFIX = 'enc:v1:';
const MASK_PREFIX = '••••';

function getEncryptionKey(): Buffer {
  const secret =
    process.env.SESSION_SECRET?.trim() ||
    process.env.N8N_SHARED_SECRET?.trim() ||
    process.env.SUPER_ADMIN_PASSCODE?.trim() ||
    'turno2-local-dev-automation-key';
  return crypto.createHash('sha256').update(`turno2-auto-v1:${secret}`).digest();
}

export function isEncryptedSecret(value: unknown): boolean {
  return typeof value === 'string' && value.startsWith(ENC_PREFIX);
}

export function isMaskedSecret(value: unknown): boolean {
  return typeof value === 'string' && value.startsWith(MASK_PREFIX);
}

export function encryptSecret(plainText: string): string {
  const clean = plainText.trim();
  if (!clean) return '';
  if (isEncryptedSecret(clean)) return clean;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(stored: string | undefined): string {
  if (!stored) return '';
  if (!isEncryptedSecret(stored)) return stored.trim();
  try {
    const body = stored.slice(ENC_PREFIX.length);
    const [ivB64, tagB64, dataB64] = body.split(':');
    if (!ivB64 || !tagB64 || !dataB64) return '';
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(),
      Buffer.from(ivB64, 'base64')
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]);
    return plain.toString('utf8');
  } catch {
    return '';
  }
}

export function maskSecret(stored: string | undefined): string {
  const plain = decryptSecret(stored);
  if (!plain) return '';
  const tail = plain.length >= 4 ? plain.slice(-4) : plain.slice(-2);
  return `${MASK_PREFIX}${tail}`;
}

function resolveSecretField(
  incoming: unknown,
  existingEncrypted: string | undefined
): string | undefined {
  if (incoming === undefined) return existingEncrypted;
  if (typeof incoming !== 'string') return existingEncrypted;
  const trimmed = incoming.trim();
  if (!trimmed) return undefined;
  if (isMaskedSecret(trimmed)) return existingEncrypted;
  return encryptSecret(trimmed);
}

function cleanStr(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : undefined;
}

function cleanChannel(val: unknown): AutomationDeliveryChannel {
  return val === 'email_resend' ? 'email_resend' : 'whatsapp_meta';
}

export function mergeEncryptedAutomations(
  existing: BusinessAutomationConfig | undefined,
  incoming: Partial<BusinessAutomationConfig> | undefined
): BusinessAutomationConfig | undefined {
  if (!incoming) return existing;
  const prevFlows = existing?.flows ?? {};
  const nextFlows = incoming.flows ?? {};

  const prevWa = prevFlows.whatsapp_meta;
  const inWa = nextFlows.whatsapp_meta;
  const whatsapp_meta: WhatsAppMetaFlowConfig | undefined =
    inWa !== undefined
      ? {
          enabled: Boolean(inWa.enabled),
          phoneNumberId: cleanStr(inWa.phoneNumberId, 64),
          accessToken: resolveSecretField(inWa.accessToken, prevWa?.accessToken),
          templateConfirmation: cleanStr(inWa.templateConfirmation, 100) || 'turno_confirmacion',
          templateReminder: cleanStr(inWa.templateReminder, 100) || 'turno_recordatorio',
          templateCancellation: cleanStr(inWa.templateCancellation, 100) || 'turno_cancelacion',
          templateLanguageCode: cleanStr(inWa.templateLanguageCode, 16) || 'es',
          sendOnCreated: inWa.sendOnCreated !== false,
          sendReminder2h: inWa.sendReminder2h !== false,
          sendOnCancelled: inWa.sendOnCancelled === true,
        }
      : prevWa;

  const prevEmail = prevFlows.email_resend;
  const inEmail = nextFlows.email_resend;
  const email_resend: EmailResendFlowConfig | undefined =
    inEmail !== undefined
      ? {
          enabled: Boolean(inEmail.enabled),
          apiKey: resolveSecretField(inEmail.apiKey, prevEmail?.apiKey),
          fromEmail: cleanStr(inEmail.fromEmail, 160),
          fromName: cleanStr(inEmail.fromName, 100),
          sendOnCreated: inEmail.sendOnCreated !== false,
          sendOnRescheduled: inEmail.sendOnRescheduled !== false,
          sendOnCancelled: inEmail.sendOnCancelled !== false,
          sendReminder2h: inEmail.sendReminder2h !== false,
        }
      : prevEmail;

  const prevRev = prevFlows.google_review;
  const inRev = nextFlows.google_review;
  const google_review: GoogleReviewFlowConfig | undefined =
    inRev !== undefined
      ? {
          enabled: Boolean(inRev.enabled),
          googleReviewUrl: cleanStr(inRev.googleReviewUrl, 400),
          delayMinutes: Math.min(1440, Math.max(5, Number(inRev.delayMinutes) || 60)),
          channel: cleanChannel(inRev.channel),
          customMessage: cleanStr(inRev.customMessage, 400),
        }
      : prevRev;

  const prevReact = prevFlows.client_reactivation;
  const inReact = nextFlows.client_reactivation;
  const client_reactivation: ClientReactivationFlowConfig | undefined =
    inReact !== undefined
      ? {
          enabled: Boolean(inReact.enabled),
          inactiveDays: Math.min(180, Math.max(7, Number(inReact.inactiveDays) || 30)),
          channel: cleanChannel(inReact.channel),
          customMessage: cleanStr(inReact.customMessage, 400),
          lastRunAt: prevReact?.lastRunAt,
        }
      : prevReact;

  const prevWh = prevFlows.custom_webhook;
  const inWh = nextFlows.custom_webhook;
  const custom_webhook: CustomWebhookFlowConfig | undefined =
    inWh !== undefined
      ? {
          enabled: Boolean(inWh.enabled),
          url: cleanStr(inWh.url, 400),
          secret: resolveSecretField(inWh.secret, prevWh?.secret),
          events: inWh.events ?? prevWh?.events ?? {
            'appointment.created': true,
            'appointment.rescheduled': true,
            'appointment.cancelled': true,
            'appointment.completed': true,
            'appointment.reminder_2h': true,
          },
        }
      : prevWh;

  return {
    flows: {
      ...(whatsapp_meta ? { whatsapp_meta } : {}),
      ...(email_resend ? { email_resend } : {}),
      ...(google_review ? { google_review } : {}),
      ...(client_reactivation ? { client_reactivation } : {}),
      ...(custom_webhook ? { custom_webhook } : {}),
    },
    updatedAt: new Date().toISOString(),
  };
}

export function maskBusinessAutomationsForOwner(
  automations: BusinessAutomationConfig | undefined
): BusinessAutomationConfig | undefined {
  if (!automations) return undefined;
  const f = automations.flows ?? {};
  return {
    updatedAt: automations.updatedAt,
    flows: {
      ...(f.whatsapp_meta
        ? {
            whatsapp_meta: {
              ...f.whatsapp_meta,
              accessToken: f.whatsapp_meta.accessToken
                ? maskSecret(f.whatsapp_meta.accessToken)
                : '',
              hasAccessToken: Boolean(decryptSecret(f.whatsapp_meta.accessToken)),
            },
          }
        : {}),
      ...(f.email_resend
        ? {
            email_resend: {
              ...f.email_resend,
              apiKey: f.email_resend.apiKey ? maskSecret(f.email_resend.apiKey) : '',
              hasApiKey: Boolean(decryptSecret(f.email_resend.apiKey)),
            },
          }
        : {}),
      ...(f.google_review ? { google_review: { ...f.google_review } } : {}),
      ...(f.client_reactivation ? { client_reactivation: { ...f.client_reactivation } } : {}),
      ...(f.custom_webhook
        ? {
            custom_webhook: {
              ...f.custom_webhook,
              secret: f.custom_webhook.secret ? maskSecret(f.custom_webhook.secret) : '',
              hasSecret: Boolean(decryptSecret(f.custom_webhook.secret)),
            },
          }
        : {}),
    },
  };
}

export function sanitizeBusinessForOwnerResponse(biz: BusinessConfig): BusinessConfig {
  return {
    ...biz,
    collectClientEmail: Boolean(biz.automations?.flows?.email_resend?.enabled),
    ...(biz.automations
      ? { automations: maskBusinessAutomationsForOwner(biz.automations) }
      : {}),
  };
}
