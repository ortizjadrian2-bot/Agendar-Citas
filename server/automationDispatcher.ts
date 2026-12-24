import crypto from 'crypto';
import type {
  Appointment,
  AutomationDeliveryLog,
  AutomationEventType,
  AutomationFlowId,
  BusinessConfig,
} from '../src/types';
import { decryptSecret } from './automationCrypto';
import { logger } from './logger';

const REQUEST_TIMEOUT_MS = 8000;
const MAX_LOGS_PER_BUSINESS = 20;
const deliveryLogsByBusiness = new Map<string, AutomationDeliveryLog[]>();

export function getN8nWebhookBaseUrl(): string {
  const raw = process.env.N8N_WEBHOOK_BASE_URL?.trim() || '';
  return raw.replace(/\/+$/, '');
}

export function isN8nVpsConfigured(): boolean {
  return Boolean(getN8nWebhookBaseUrl());
}

function getAppBaseUrl(): string {
  const raw = process.env.APP_URL?.trim() || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function computeHmacSignature(payloadJson: string, secret: string): string {
  const hex = crypto.createHmac('sha256', secret).update(payloadJson, 'utf8').digest('hex');
  return `sha256=${hex}`;
}

export function validateCustomWebhookUrl(rawUrl: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { ok: false, error: 'URL de webhook vacía.' };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'URL de webhook inválida.' };
  }

  const isProd = process.env.NODE_ENV === 'production';
  if (parsed.protocol !== 'https:' && (isProd || parsed.protocol !== 'http:')) {
    return { ok: false, error: 'La URL del webhook debe usar HTTPS.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^fc|^fd|^fe80:/i.test(host)
  ) {
    return { ok: false, error: 'No se permiten direcciones locales o IP privadas por seguridad (SSRF).' };
  }

  return { ok: true, url: parsed.toString() };
}

function recordDeliveryLog(entry: Omit<AutomationDeliveryLog, 'id' | 'createdAt'>): AutomationDeliveryLog {
  const full: AutomationDeliveryLog = {
    ...entry,
    id: `alog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  const list = deliveryLogsByBusiness.get(entry.businessId) ?? [];
  list.unshift(full);
  if (list.length > MAX_LOGS_PER_BUSINESS) {
    list.length = MAX_LOGS_PER_BUSINESS;
  }
  deliveryLogsByBusiness.set(entry.businessId, list);
  return full;
}

export function getAutomationLogs(businessId: string): AutomationDeliveryLog[] {
  return [...(deliveryLogsByBusiness.get(businessId) ?? [])];
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function buildAppointmentPayload(biz: BusinessConfig, apt: Appointment) {
  const baseUrl = getAppBaseUrl();
  return {
    token: apt.token,
    status: apt.status,
    dateISO: apt.dateISO,
    time: apt.time,
    endTime: apt.endTime,
    previousDateISO: apt.previousDateISO,
    previousTime: apt.previousTime,
    serviceName: apt.serviceName,
    durationMin: apt.durationMin,
    price: apt.price,
    professionalName: apt.professionalName || '',
    clientName: apt.clientName,
    clientWhatsapp: apt.clientWhatsapp,
    clientWhatsappDigits: apt.clientWhatsapp.replace(/\D/g, ''),
    clientEmail: apt.clientEmail || '',
    magicPassUrl: `${baseUrl}/cita/${encodeURIComponent(apt.token)}`,
    icsUrl: `${baseUrl}/api/public/appointments/${encodeURIComponent(apt.token)}/calendar.ics`,
    bookingUrl: `${baseUrl}/${encodeURIComponent(biz.slug)}`,
  };
}

function buildBusinessPayload(biz: BusinessConfig) {
  return {
    id: biz.id,
    slug: biz.slug,
    name: biz.name,
    language: biz.language ?? 'es',
    timezone: biz.timezone,
    address: biz.address,
    whatsapp: biz.whatsapp,
    googleMapsUrl: biz.landingPage?.googleMapsUrl || '',
  };
}

async function postToN8nVps(
  flowSlug: string,
  event: AutomationEventType,
  body: Record<string, unknown>
): Promise<{ ok: boolean; statusCode?: number; message: string }> {
  const base = getN8nWebhookBaseUrl();
  const url = `${base}/${flowSlug}`;
  const payloadJson = JSON.stringify(body);
  const sharedSecret = process.env.N8N_SHARED_SECRET?.trim() || '';
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Turno-Event': event,
  };
  if (sharedSecret) {
    headers['X-Turno-Secret'] = sharedSecret;
    headers['X-Turno-Signature'] = computeHmacSignature(payloadJson, sharedSecret);
  }

  try {
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers,
      body: payloadJson,
    });
    if (!res.ok) {
      const text = (await res.text().catch(() => '')).slice(0, 200);
      return {
        ok: false,
        statusCode: res.status,
        message: text || `n8n respondió HTTP ${res.status}`,
      };
    }
    return { ok: true, statusCode: res.status, message: 'Enviado al flujo n8n del VPS.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Error de red conectando con n8n VPS.',
    };
  }
}

export function buildMetaTemplateRequest(input: {
  toDigits: string;
  templateName: string;
  languageCode: string;
  bodyParams: string[];
}): Record<string, unknown> {
  return {
    messaging_product: 'whatsapp',
    to: input.toDigits,
    type: 'template',
    template: {
      name: input.templateName,
      language: { code: input.languageCode },
      components: [
        {
          type: 'body',
          parameters: input.bodyParams.map((text) => ({ type: 'text', text: text || '-' })),
        },
      ],
    },
  };
}

async function sendDirectMetaWhatsApp(input: {
  phoneNumberId: string;
  accessToken: string;
  toDigits: string;
  templateName: string;
  languageCode: string;
  bodyParams: string[];
}): Promise<{ ok: boolean; statusCode?: number; message: string }> {
  if (!input.phoneNumberId || !input.accessToken) {
    return { ok: false, message: 'Faltan Phone Number ID o Access Token de Meta.' };
  }
  if (!input.toDigits || input.toDigits.length < 8) {
    return { ok: false, message: 'Número de WhatsApp destino inválido.' };
  }
  const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(input.phoneNumberId)}/messages`;
  const payload = buildMetaTemplateRequest({
    toDigits: input.toDigits,
    templateName: input.templateName,
    languageCode: input.languageCode,
    bodyParams: input.bodyParams,
  });

  try {
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = (await res.text().catch(() => '')).slice(0, 220);
      return { ok: false, statusCode: res.status, message: text || `Meta API HTTP ${res.status}` };
    }
    return { ok: true, statusCode: res.status, message: 'Plantilla oficial enviada vía Meta Cloud API.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Error conectando con Meta Cloud API.',
    };
  }
}

function buildEmailHtml(
  event: AutomationEventType,
  biz: BusinessConfig,
  aptPayload: ReturnType<typeof buildAppointmentPayload>
): { subject: string; html: string } {
  const isPt = biz.language === 'pt-BR';
  const titles: Record<AutomationEventType, { es: string; pt: string }> = {
    'appointment.created': {
      es: `Cita confirmada en ${biz.name}`,
      pt: `Agendamento confirmado em ${biz.name}`,
    },
    'appointment.rescheduled': {
      es: `Tu cita en ${biz.name} fue reagendada`,
      pt: `Seu agendamento em ${biz.name} foi reagendado`,
    },
    'appointment.cancelled': {
      es: `Cita cancelada en ${biz.name}`,
      pt: `Agendamento cancelado em ${biz.name}`,
    },
    'appointment.completed': {
      es: `Gracias por visitar ${biz.name}`,
      pt: `Obrigado por visitar ${biz.name}`,
    },
    'appointment.reminder_2h': {
      es: `Recordatorio: tu cita en ${biz.name} es hoy a las ${aptPayload.time}`,
      pt: `Lembrete: seu horário em ${biz.name} é hoje às ${aptPayload.time}`,
    },
    'client.reactivation': {
      es: `¡Te extrañamos en ${biz.name}!`,
      pt: `Sentimos sua falta em ${biz.name}!`,
    },
    'turno.test': {
      es: `Prueba de conexión · ${biz.name}`,
      pt: `Teste de conexão · ${biz.name}`,
    },
  };
  const subject = isPt ? titles[event].pt : titles[event].es;
  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#0f1115;color:#f4f4f5;border-radius:16px;">
      <h2 style="margin:0 0 12px;color:#ffffff;">${subject}</h2>
      <p style="margin:0 0 16px;color:#d4d4d8;">${isPt ? 'Olá' : 'Hola'} <strong>${aptPayload.clientName}</strong>,</p>
      <div style="background:#18181b;border:1px solid #27272a;border-radius:12px;padding:16px;margin-bottom:18px;">
        <p style="margin:0 0 6px;"><strong>${isPt ? 'Serviço' : 'Servicio'}:</strong> ${aptPayload.serviceName}</p>
        <p style="margin:0 0 6px;"><strong>${isPt ? 'Data' : 'Fecha'}:</strong> ${aptPayload.dateISO} · ${aptPayload.time}</p>
        ${biz.address ? `<p style="margin:0;"><strong>${isPt ? 'Endereço' : 'Dirección'}:</strong> ${biz.address}</p>` : ''}
      </div>
      <p style="margin:0 0 12px;">
        <a href="${aptPayload.magicPassUrl}" style="display:inline-block;padding:10px 18px;background:#10b981;color:#04130d;font-weight:700;border-radius:10px;text-decoration:none;">
          ${isPt ? 'Abrir meu Passe Mágico' : 'Abrir mi Pase Mágico'}
        </a>
        &nbsp;
        <a href="${aptPayload.icsUrl}" style="display:inline-block;padding:10px 14px;background:#27272a;color:#e4e4e7;font-weight:600;border-radius:10px;text-decoration:none;">
          ${isPt ? 'Adicionar ao Calendário (.ics)' : 'Agregar al Calendario (.ics)'}
        </a>
      </p>
    </div>
  `.trim();
  return { subject, html };
}

async function sendDirectResendEmail(input: {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  html: string;
}): Promise<{ ok: boolean; statusCode?: number; message: string }> {
  if (!input.apiKey || !input.from) {
    return { ok: false, message: 'Faltan API Key o correo remitente de Resend.' };
  }
  if (!input.to || !input.to.includes('@')) {
    return { ok: false, message: 'El cliente no tiene correo electrónico registrado.' };
  }
  try {
    const res = await fetchWithTimeout('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: input.from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
      }),
    });
    if (!res.ok) {
      const text = (await res.text().catch(() => '')).slice(0, 220);
      return { ok: false, statusCode: res.status, message: text || `Resend HTTP ${res.status}` };
    }
    return { ok: true, statusCode: res.status, message: 'Correo enviado vía Resend API.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Error conectando con Resend.',
    };
  }
}

async function dispatchWhatsAppMeta(
  event: AutomationEventType,
  biz: BusinessConfig,
  apt: Appointment
): Promise<void> {
  const cfg = biz.automations?.flows?.whatsapp_meta;
  if (!cfg?.enabled) return;

  if (event === 'appointment.created' && cfg.sendOnCreated === false) return;
  if (event === 'appointment.reminder_2h' && cfg.sendReminder2h === false) return;
  if (event === 'appointment.cancelled' && cfg.sendOnCancelled !== true) return;
  if (
    event !== 'appointment.created' &&
    event !== 'appointment.reminder_2h' &&
    event !== 'appointment.cancelled' &&
    event !== 'turno.test'
  ) {
    return;
  }

  const accessToken = decryptSecret(cfg.accessToken);
  const phoneNumberId = cfg.phoneNumberId?.trim() || '';
  const aptPayload = buildAppointmentPayload(biz, apt);
  const templateName =
    event === 'appointment.reminder_2h'
      ? cfg.templateReminder || 'turno_recordatorio'
      : event === 'appointment.cancelled'
        ? cfg.templateCancellation || 'turno_cancelacion'
        : cfg.templateConfirmation || 'turno_confirmacion';
  const languageCode = cfg.templateLanguageCode || (biz.language === 'pt-BR' ? 'pt_BR' : 'es');

  const bodyParams = [
    aptPayload.clientName,
    biz.name,
    aptPayload.serviceName,
    `${aptPayload.dateISO} ${aptPayload.time}`,
    aptPayload.magicPassUrl,
  ];

  if (isN8nVpsConfigured()) {
    const res = await postToN8nVps('turno-whatsapp-meta', event, {
      event,
      flowId: 'whatsapp_meta',
      business: buildBusinessPayload(biz),
      appointment: aptPayload,
      credentials: {
        phoneNumberId,
        accessToken,
        templateName,
        languageCode,
        bodyParams,
      },
    });
    recordDeliveryLog({
      businessId: biz.id,
      flowId: 'whatsapp_meta',
      event,
      mode: 'n8n_vps',
      ok: res.ok,
      statusCode: res.statusCode,
      message: res.message,
      targetSummary: aptPayload.clientWhatsappDigits,
    });
    return;
  }

  const res = await sendDirectMetaWhatsApp({
    phoneNumberId,
    accessToken,
    toDigits: aptPayload.clientWhatsappDigits,
    templateName,
    languageCode,
    bodyParams,
  });
  recordDeliveryLog({
    businessId: biz.id,
    flowId: 'whatsapp_meta',
    event,
    mode: 'direct_api',
    ok: res.ok,
    statusCode: res.statusCode,
    message: res.message,
    targetSummary: aptPayload.clientWhatsappDigits,
  });
}

async function dispatchEmailResend(
  event: AutomationEventType,
  biz: BusinessConfig,
  apt: Appointment
): Promise<void> {
  const cfg = biz.automations?.flows?.email_resend;
  if (!cfg?.enabled) return;

  if (event === 'appointment.created' && cfg.sendOnCreated === false) return;
  if (event === 'appointment.rescheduled' && cfg.sendOnRescheduled === false) return;
  if (event === 'appointment.cancelled' && cfg.sendOnCancelled === false) return;
  if (event === 'appointment.reminder_2h' && cfg.sendReminder2h === false) return;
  if (
    event !== 'appointment.created' &&
    event !== 'appointment.rescheduled' &&
    event !== 'appointment.cancelled' &&
    event !== 'appointment.reminder_2h' &&
    event !== 'turno.test'
  ) {
    return;
  }

  const toEmail = apt.clientEmail?.trim() || '';
  if (!toEmail) return;

  const apiKey = decryptSecret(cfg.apiKey);
  const fromEmail = cfg.fromEmail?.trim() || '';
  const from = cfg.fromName?.trim() ? `${cfg.fromName.trim()} <${fromEmail}>` : fromEmail;
  const aptPayload = buildAppointmentPayload(biz, apt);
  const { subject, html } = buildEmailHtml(event, biz, aptPayload);

  if (isN8nVpsConfigured()) {
    const res = await postToN8nVps('turno-email-resend', event, {
      event,
      flowId: 'email_resend',
      business: buildBusinessPayload(biz),
      appointment: aptPayload,
      email: { to: toEmail, from, subject, html },
      credentials: { apiKey, fromEmail, fromName: cfg.fromName || biz.name },
    });
    recordDeliveryLog({
      businessId: biz.id,
      flowId: 'email_resend',
      event,
      mode: 'n8n_vps',
      ok: res.ok,
      statusCode: res.statusCode,
      message: res.message,
      targetSummary: toEmail,
    });
    return;
  }

  const res = await sendDirectResendEmail({ apiKey, from, to: toEmail, subject, html });
  recordDeliveryLog({
    businessId: biz.id,
    flowId: 'email_resend',
    event,
    mode: 'direct_api',
    ok: res.ok,
    statusCode: res.statusCode,
    message: res.message,
    targetSummary: toEmail,
  });
}

async function dispatchGoogleReview(
  event: AutomationEventType,
  biz: BusinessConfig,
  apt: Appointment
): Promise<void> {
  if (event !== 'appointment.completed' && event !== 'turno.test') return;
  const cfg = biz.automations?.flows?.google_review;
  if (!cfg?.enabled) return;

  const reviewUrl = cfg.googleReviewUrl?.trim() || biz.landingPage?.googleMapsUrl || '';
  if (!reviewUrl) return;

  const channel = cfg.channel === 'email_resend' ? 'email_resend' : 'whatsapp_meta';
  const aptPayload = buildAppointmentPayload(biz, apt);
  const channelCreds =
    channel === 'email_resend'
      ? {
          apiKey: decryptSecret(biz.automations?.flows?.email_resend?.apiKey),
          fromEmail: biz.automations?.flows?.email_resend?.fromEmail || '',
        }
      : {
          phoneNumberId: biz.automations?.flows?.whatsapp_meta?.phoneNumberId || '',
          accessToken: decryptSecret(biz.automations?.flows?.whatsapp_meta?.accessToken),
          templateLanguageCode:
            biz.automations?.flows?.whatsapp_meta?.templateLanguageCode ||
            (biz.language === 'pt-BR' ? 'pt_BR' : 'es'),
        };

  if (isN8nVpsConfigured()) {
    const res = await postToN8nVps('turno-google-review', event, {
      event,
      flowId: 'google_review',
      business: buildBusinessPayload(biz),
      appointment: aptPayload,
      review: {
        googleReviewUrl: reviewUrl,
        delayMinutes: cfg.delayMinutes ?? 60,
        channel,
        customMessage: cfg.customMessage || '',
      },
      credentials: channelCreds,
    });
    recordDeliveryLog({
      businessId: biz.id,
      flowId: 'google_review',
      event,
      mode: 'n8n_vps',
      ok: res.ok,
      statusCode: res.statusCode,
      message: res.message,
      targetSummary: channel === 'email_resend' ? aptPayload.clientEmail : aptPayload.clientWhatsappDigits,
    });
    return;
  }

  recordDeliveryLog({
    businessId: biz.id,
    flowId: 'google_review',
    event,
    mode: 'n8n_vps',
    ok: false,
    message: 'Configura N8N_WEBHOOK_BASE_URL en .env para ejecutar esperas post-visita en tu VPS.',
  });
}

async function dispatchCustomWebhook(
  event: AutomationEventType,
  biz: BusinessConfig,
  apt: Appointment
): Promise<void> {
  const cfg = biz.automations?.flows?.custom_webhook;
  if (!cfg?.enabled) return;

  if (event !== 'turno.test' && cfg.events && cfg.events[event] === false) return;

  const check = validateCustomWebhookUrl(cfg.url || '');
  if (!check.ok) {
    recordDeliveryLog({
      businessId: biz.id,
      flowId: 'custom_webhook',
      event,
      mode: 'custom_webhook',
      ok: false,
      message: check.error,
    });
    return;
  }

  const secret = decryptSecret(cfg.secret);
  const payloadJson = JSON.stringify({
    event,
    timestamp: new Date().toISOString(),
    business: buildBusinessPayload(biz),
    appointment: buildAppointmentPayload(biz, apt),
  });
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Turno-Event': event,
  };
  if (secret) {
    headers['X-Turno-Signature'] = computeHmacSignature(payloadJson, secret);
  }

  try {
    const res = await fetchWithTimeout(check.url, {
      method: 'POST',
      headers,
      body: payloadJson,
    });
    recordDeliveryLog({
      businessId: biz.id,
      flowId: 'custom_webhook',
      event,
      mode: 'custom_webhook',
      ok: res.ok,
      statusCode: res.status,
      message: res.ok ? `Webhook entregó HTTP ${res.status}.` : `Webhook respondió HTTP ${res.status}.`,
      targetSummary: new URL(check.url).host,
    });
  } catch (err) {
    recordDeliveryLog({
      businessId: biz.id,
      flowId: 'custom_webhook',
      event,
      mode: 'custom_webhook',
      ok: false,
      message: err instanceof Error ? err.message : 'Error enviando al webhook.',
    });
  }
}

export async function dispatchAutomationEvent(
  event: AutomationEventType,
  biz: BusinessConfig | undefined,
  apt: Appointment
): Promise<void> {
  if (!biz?.automations?.flows) return;
  const tasks = [
    dispatchWhatsAppMeta(event, biz, apt),
    dispatchEmailResend(event, biz, apt),
    dispatchGoogleReview(event, biz, apt),
    dispatchCustomWebhook(event, biz, apt),
  ];
  const results = await Promise.allSettled(tasks);
  for (const r of results) {
    if (r.status === 'rejected') {
      logger.warn({ err: r.reason, event, businessId: biz.id }, 'Automation dispatch failed');
    }
  }
}

export async function testAutomationFlow(
  biz: BusinessConfig,
  flowId: AutomationFlowId,
  testTarget?: { clientWhatsapp?: string; clientEmail?: string }
): Promise<{ ok: boolean; mode: string; statusCode?: number; message: string }> {
  const sampleApt: Appointment = {
    id: 'apt-test',
    token: 'DEMO-TEST',
    businessId: biz.id,
    businessSlug: biz.slug,
    serviceId: biz.services[0]?.id || 'srv-test',
    serviceIds: [biz.services[0]?.id || 'srv-test'],
    serviceName: biz.services[0]?.name || 'Servicio de Prueba',
    serviceNames: [biz.services[0]?.name || 'Servicio de Prueba'],
    durationMin: biz.services[0]?.durationMin || 30,
    price: biz.services[0]?.price || 25,
    dateISO: new Date().toISOString().slice(0, 10),
    time: '15:00',
    endTime: '15:30',
    clientName: 'Cliente de Prueba',
    clientWhatsapp: testTarget?.clientWhatsapp?.trim() || biz.whatsapp,
    clientEmail: testTarget?.clientEmail?.trim() || '',
    paymentStatus: 'none',
    status: 'confirmada',
    createdAt: new Date().toISOString(),
  };

  if (flowId === 'whatsapp_meta') {
    const cfg = biz.automations?.flows?.whatsapp_meta;
    if (!cfg?.phoneNumberId || !decryptSecret(cfg.accessToken)) {
      return { ok: false, mode: 'direct_api', message: 'Completa Phone Number ID y Access Token de Meta primero.' };
    }
    const prevEnabled = cfg.enabled;
    const tempBiz: BusinessConfig = {
      ...biz,
      automations: {
        ...biz.automations,
        flows: { ...biz.automations?.flows, whatsapp_meta: { ...cfg, enabled: true } },
      },
    };
    await dispatchWhatsAppMeta('turno.test', tempBiz, sampleApt);
    const latest = getAutomationLogs(biz.id)[0];
    void prevEnabled;
    return {
      ok: latest?.ok ?? false,
      mode: latest?.mode ?? 'direct_api',
      statusCode: latest?.statusCode,
      message: latest?.message ?? 'Sin respuesta.',
    };
  }

  if (flowId === 'email_resend') {
    const cfg = biz.automations?.flows?.email_resend;
    if (!cfg?.fromEmail || !decryptSecret(cfg.apiKey)) {
      return { ok: false, mode: 'direct_api', message: 'Completa API Key de Resend y correo remitente primero.' };
    }
    if (!sampleApt.clientEmail) {
      return { ok: false, mode: 'direct_api', message: 'Indica un correo de destino para recibir la prueba.' };
    }
    const tempBiz: BusinessConfig = {
      ...biz,
      automations: {
        ...biz.automations,
        flows: { ...biz.automations?.flows, email_resend: { ...cfg, enabled: true } },
      },
    };
    await dispatchEmailResend('turno.test', tempBiz, sampleApt);
    const latest = getAutomationLogs(biz.id)[0];
    return {
      ok: latest?.ok ?? false,
      mode: latest?.mode ?? 'direct_api',
      statusCode: latest?.statusCode,
      message: latest?.message ?? 'Sin respuesta.',
    };
  }

  if (flowId === 'google_review') {
    const cfg = biz.automations?.flows?.google_review;
    const reviewUrl = cfg?.googleReviewUrl?.trim() || biz.landingPage?.googleMapsUrl || '';
    if (!reviewUrl) {
      return { ok: false, mode: 'n8n_vps', message: 'Agrega el enlace de reseñas de Google Maps primero.' };
    }
    const tempBiz: BusinessConfig = {
      ...biz,
      automations: {
        ...biz.automations,
        flows: {
          ...biz.automations?.flows,
          google_review: { ...cfg, enabled: true, googleReviewUrl: reviewUrl },
        },
      },
    };
    await dispatchGoogleReview('turno.test', tempBiz, sampleApt);
    const latest = getAutomationLogs(biz.id)[0];
    return {
      ok: latest?.ok ?? false,
      mode: latest?.mode ?? 'n8n_vps',
      statusCode: latest?.statusCode,
      message: latest?.message ?? 'Sin respuesta.',
    };
  }

  if (flowId === 'client_reactivation') {
    if (!isN8nVpsConfigured()) {
      return {
        ok: false,
        mode: 'n8n_vps',
        message: 'Configura N8N_WEBHOOK_BASE_URL en .env para probar la reactivación vía n8n VPS.',
      };
    }
    const cfg = biz.automations?.flows?.client_reactivation;
    const res = await postToN8nVps('turno-reactivation', 'turno.test', {
      event: 'turno.test',
      flowId: 'client_reactivation',
      business: buildBusinessPayload(biz),
      client: {
        name: sampleApt.clientName,
        whatsapp: sampleApt.clientWhatsapp,
        whatsappDigits: sampleApt.clientWhatsapp.replace(/\D/g, ''),
        email: sampleApt.clientEmail,
        daysSinceLastVisit: cfg?.inactiveDays ?? 30,
      },
      campaign: {
        channel: cfg?.channel ?? 'whatsapp_meta',
        customMessage: cfg?.customMessage || '',
      },
    });
    recordDeliveryLog({
      businessId: biz.id,
      flowId: 'client_reactivation',
      event: 'turno.test',
      mode: 'n8n_vps',
      ok: res.ok,
      statusCode: res.statusCode,
      message: res.message,
    });
    return { ok: res.ok, mode: 'n8n_vps', statusCode: res.statusCode, message: res.message };
  }

  // custom_webhook
  const cfg = biz.automations?.flows?.custom_webhook;
  const check = validateCustomWebhookUrl(cfg?.url || '');
  if (!check.ok) {
    return { ok: false, mode: 'custom_webhook', message: check.error };
  }
  const tempBiz: BusinessConfig = {
    ...biz,
    automations: {
      ...biz.automations,
      flows: { ...biz.automations?.flows, custom_webhook: { ...cfg, enabled: true } },
    },
  };
  await dispatchCustomWebhook('turno.test', tempBiz, sampleApt);
  const latest = getAutomationLogs(biz.id)[0];
  return {
    ok: latest?.ok ?? false,
    mode: 'custom_webhook',
    statusCode: latest?.statusCode,
    message: latest?.message ?? 'Sin respuesta.',
  };
}

export interface InactiveClientSummary {
  clientName: string;
  clientWhatsapp: string;
  clientWhatsappDigits: string;
  clientEmail?: string;
  lastVisitISO: string;
  daysInactive: number;
}

export function findInactiveClientsForReactivation(
  businessId: string,
  appointments: Appointment[],
  inactiveDays: number,
  nowMs = Date.now()
): InactiveClientSummary[] {
  const byClient = new Map<
    string,
    { latestMs: number; hasUpcoming: boolean; apt: Appointment }
  >();

  for (const apt of appointments) {
    if (apt.businessId !== businessId) continue;
    if (apt.status === 'cancelada') continue;
    const digits = apt.clientWhatsapp.replace(/\D/g, '');
    const key = digits || apt.clientName.trim().toLowerCase();
    if (!key) continue;

    const aptMs = Date.parse(`${apt.dateISO}T${apt.time || '12:00'}:00`);
    if (!Number.isFinite(aptMs)) continue;

    const prev = byClient.get(key);
    const isUpcoming = aptMs > nowMs;
    if (!prev) {
      byClient.set(key, { latestMs: aptMs, hasUpcoming: isUpcoming, apt });
    } else {
      byClient.set(key, {
        latestMs: Math.max(prev.latestMs, aptMs),
        hasUpcoming: prev.hasUpcoming || isUpcoming,
        apt: aptMs >= prev.latestMs ? apt : prev.apt,
      });
    }
  }

  const thresholdMs = inactiveDays * 24 * 60 * 60 * 1000;
  const inactive: InactiveClientSummary[] = [];
  for (const entry of byClient.values()) {
    if (entry.hasUpcoming) continue;
    const diffMs = nowMs - entry.latestMs;
    if (diffMs >= thresholdMs) {
      inactive.push({
        clientName: entry.apt.clientName,
        clientWhatsapp: entry.apt.clientWhatsapp,
        clientWhatsappDigits: entry.apt.clientWhatsapp.replace(/\D/g, ''),
        clientEmail: entry.apt.clientEmail,
        lastVisitISO: entry.apt.dateISO,
        daysInactive: Math.floor(diffMs / (24 * 60 * 60 * 1000)),
      });
    }
  }

  return inactive.sort((a, b) => b.daysInactive - a.daysInactive).slice(0, 50);
}

export async function runClientReactivationCampaign(
  biz: BusinessConfig,
  appointments: Appointment[]
): Promise<{ ok: boolean; targetedCount: number; sentCount: number; message: string }> {
  const cfg = biz.automations?.flows?.client_reactivation;
  if (!cfg?.enabled) {
    return {
      ok: false,
      targetedCount: 0,
      sentCount: 0,
      message: 'Enciende primero el flujo de Reactivación de Clientes.',
    };
  }
  const inactiveDays = cfg.inactiveDays ?? 30;
  const targets = findInactiveClientsForReactivation(biz.id, appointments, inactiveDays);
  if (targets.length === 0) {
    return {
      ok: true,
      targetedCount: 0,
      sentCount: 0,
      message: `No se encontraron clientes inactivos con más de ${inactiveDays} días.`,
    };
  }

  if (!isN8nVpsConfigured()) {
    return {
      ok: false,
      targetedCount: targets.length,
      sentCount: 0,
      message: `Se detectaron ${targets.length} clientes inactivos, pero falta configurar N8N_WEBHOOK_BASE_URL en el VPS.`,
    };
  }

  const channel = cfg.channel === 'email_resend' ? 'email_resend' : 'whatsapp_meta';
  const channelCreds =
    channel === 'email_resend'
      ? {
          apiKey: decryptSecret(biz.automations?.flows?.email_resend?.apiKey),
          fromEmail: biz.automations?.flows?.email_resend?.fromEmail || '',
        }
      : {
          phoneNumberId: biz.automations?.flows?.whatsapp_meta?.phoneNumberId || '',
          accessToken: decryptSecret(biz.automations?.flows?.whatsapp_meta?.accessToken),
          templateLanguageCode:
            biz.automations?.flows?.whatsapp_meta?.templateLanguageCode ||
            (biz.language === 'pt-BR' ? 'pt_BR' : 'es'),
        };

  let sentCount = 0;
  for (const client of targets) {
    const res = await postToN8nVps('turno-reactivation', 'client.reactivation', {
      event: 'client.reactivation',
      flowId: 'client_reactivation',
      business: buildBusinessPayload(biz),
      client,
      campaign: {
        channel,
        inactiveDays,
        customMessage: cfg.customMessage || '',
        bookingUrl: `${getAppBaseUrl()}/${encodeURIComponent(biz.slug)}`,
      },
      credentials: channelCreds,
    });
    if (res.ok) sentCount += 1;
  }

  recordDeliveryLog({
    businessId: biz.id,
    flowId: 'client_reactivation',
    event: 'client.reactivation',
    mode: 'n8n_vps',
    ok: sentCount > 0,
    message: `Campaña disparada: ${sentCount}/${targets.length} clientes enviados a n8n.`,
  });

  return {
    ok: sentCount > 0,
    targetedCount: targets.length,
    sentCount,
    message: `Se enviaron ${sentCount} de ${targets.length} clientes inactivos al flujo n8n.`,
  };
}
