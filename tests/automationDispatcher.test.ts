import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptSecret,
  encryptSecret,
  isEncryptedSecret,
  maskBusinessAutomationsForOwner,
  mergeEncryptedAutomations,
} from '../server/automationCrypto';
import {
  buildMetaTemplateRequest,
  computeHmacSignature,
  findInactiveClientsForReactivation,
  validateCustomWebhookUrl,
} from '../server/automationDispatcher';
import { buildPublicBusinessProjection } from '../server/tenantStore';
import type { Appointment, BusinessConfig } from '../src/types';

test('automationCrypto encrypts, decrypts, masks, and preserves secrets on masked re-save', () => {
  const plain = 'EAAG_super_secret_meta_token_9876';
  const encrypted = encryptSecret(plain);
  assert.ok(isEncryptedSecret(encrypted));
  assert.notEqual(encrypted, plain);
  assert.equal(decryptSecret(encrypted), plain);

  const saved = mergeEncryptedAutomations(undefined, {
    flows: {
      whatsapp_meta: {
        enabled: true,
        phoneNumberId: '1234567890',
        accessToken: plain,
      },
    },
  });
  assert.ok(saved?.flows.whatsapp_meta?.accessToken);
  assert.ok(isEncryptedSecret(saved!.flows.whatsapp_meta!.accessToken));

  const masked = maskBusinessAutomationsForOwner(saved);
  assert.equal(masked?.flows.whatsapp_meta?.accessToken, '••••9876');
  assert.equal(masked?.flows.whatsapp_meta?.hasAccessToken, true);

  // Re-saving with masked value must NOT overwrite the real encrypted token
  const reSaved = mergeEncryptedAutomations(saved, {
    flows: {
      whatsapp_meta: {
        enabled: true,
        phoneNumberId: '1234567890',
        accessToken: '••••9876',
        templateConfirmation: 'mi_plantilla_v2',
      },
    },
  });
  assert.equal(decryptSecret(reSaved?.flows.whatsapp_meta?.accessToken), plain);
  assert.equal(reSaved?.flows.whatsapp_meta?.templateConfirmation, 'mi_plantilla_v2');
});

test('buildPublicBusinessProjection strips automations and derives collectClientEmail safely', () => {
  const biz = {
    id: 'biz-test',
    slug: 'barber-test',
    niche: 'barberia',
    name: 'Barber Test',
    category: 'Barbería',
    address: 'Calle 1',
    whatsappCountryCode: '+52',
    whatsappNumber: '5512345678',
    whatsapp: '+52 5512345678',
    timezone: 'America/Mexico_City',
    pin: '1234',
    cancelLimitHours: 2,
    hasProfessionals: false,
    professionals: [],
    hasBreak: false,
    breaks: [],
    blockedSlots: [],
    payment: { policy: 'none', fixedAmount: 0, percentAmount: 0, acceptedMethods: ['cash'] },
    coverImage: '',
    detailImage: '',
    hours: [],
    services: [],
    automations: {
      flows: {
        email_resend: {
          enabled: true,
          apiKey: encryptSecret('re_secret_12345'),
          fromEmail: 'citas@barber.com',
        },
      },
    },
  } as BusinessConfig;

  const pub = buildPublicBusinessProjection(biz);
  assert.equal('automations' in pub, false);
  assert.equal(pub.collectClientEmail, true);

  biz.automations!.flows.email_resend!.enabled = false;
  const pubOff = buildPublicBusinessProjection(biz);
  assert.equal(pubOff.collectClientEmail, false);
});

test('validateCustomWebhookUrl blocks SSRF private/local targets and allows valid HTTPS', () => {
  assert.equal(validateCustomWebhookUrl('http://127.0.0.1:5678/webhook').ok, false);
  assert.equal(validateCustomWebhookUrl('http://localhost:3000/api').ok, false);
  assert.equal(validateCustomWebhookUrl('https://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateCustomWebhookUrl('https://192.168.1.50/hook').ok, false);
  assert.equal(validateCustomWebhookUrl('https://10.0.0.5/hook').ok, false);

  const valid = validateCustomWebhookUrl('https://n8n.example.com/webhook/turno');
  assert.equal(valid.ok, true);
});

test('computeHmacSignature and buildMetaTemplateRequest format payloads accurately', () => {
  const sig = computeHmacSignature('{"event":"turno.test"}', 'my-secret');
  assert.ok(sig.startsWith('sha256='));
  assert.equal(sig.length, 7 + 64);

  const req = buildMetaTemplateRequest({
    toDigits: '525512345678',
    templateName: 'turno_confirmacion',
    languageCode: 'es',
    bodyParams: ['Juan', 'Barber Test', 'Corte', '2026-12-22 15:00', 'https://turno.app/cita/ABC'],
  });
  assert.equal(req.messaging_product, 'whatsapp');
  assert.equal(req.to, '525512345678');
  assert.equal(req.type, 'template');
});

test('findInactiveClientsForReactivation finds only clients past threshold without upcoming bookings', () => {
  const nowMs = Date.parse('2026-12-22T12:00:00Z');
  const mkApt = (partial: Partial<Appointment>): Appointment => ({
    id: 'id',
    token: 'tok',
    businessId: 'biz-1',
    businessSlug: 'biz-1',
    serviceId: 's1',
    serviceIds: ['s1'],
    serviceName: 'Corte',
    serviceNames: ['Corte'],
    durationMin: 30,
    price: 20,
    dateISO: '2026-10-01',
    time: '10:00',
    endTime: '10:30',
    clientName: 'Ana',
    clientWhatsapp: '+52 5511112222',
    paymentStatus: 'none',
    status: 'completada',
    createdAt: '2026-10-01T10:00:00Z',
    ...partial,
  });

  const appointments: Appointment[] = [
    mkApt({ clientName: 'Ana Vieja', clientWhatsapp: '+52 5511110001', dateISO: '2026-10-15' }),
    mkApt({ clientName: 'Luis Reciente', clientWhatsapp: '+52 5511110002', dateISO: '2026-12-10' }),
    mkApt({ clientName: 'Carlos Con Futura', clientWhatsapp: '+52 5511110003', dateISO: '2026-10-01' }),
    mkApt({ clientName: 'Carlos Con Futura', clientWhatsapp: '+52 5511110003', dateISO: '2026-12-28', status: 'confirmada' }),
  ];

  const inactive = findInactiveClientsForReactivation('biz-1', appointments, 30, nowMs);
  assert.equal(inactive.length, 1);
  assert.equal(inactive[0].clientName, 'Ana Vieja');
  assert.ok(inactive[0].daysInactive >= 60);
});
