import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAppointmentIcs } from '../server/calendarIcsService';
import { parseReceiptTextWithHeuristics } from '../server/ocrFallbackService';
import { enhanceProductPhotoInStudio } from '../server/photoStudioService';
import {
  auditProspectWebsiteHtml,
  classifyProspectPhone,
} from '../server/prospectEnrichmentService';
import { generateRecurringDates } from '../server/recurrenceService';
import {
  buildProspectDemoBusiness,
  buildWhatsAppPitchBundle,
  computeOpportunityScore,
  extractInstagramHandle,
  parseOpeningHoursToSchedule,
  slugifyBusinessName,
} from '../server/prospectRadarService';
import { getVapidPublicKey } from '../server/webPushService';
import type { ProspectLead } from '../src/types';

test('computeOpportunityScore prioritizes businesses without website + with phone and address', () => {
  const hot = computeOpportunityScore({
    hasWebsite: false,
    phone: '+55 15 99999-1234',
    address: 'Rua Barão de Tatuí 420, Sorocaba',
    rating: 4.8,
  });
  const warm = computeOpportunityScore({
    hasWebsite: false,
    address: 'Sorocaba',
  });
  const cold = computeOpportunityScore({
    hasWebsite: true,
    phone: '+55 15 99999-1234',
    address: 'Rua Barão de Tatuí 420, Sorocaba',
  });

  assert.equal(hot, 100);
  assert.ok(warm > cold, `Expected without-website lead (${warm}) > with-website lead (${cold})`);
  assert.ok(cold <= 50);
});

test('buildProspectDemoBusiness generates unique slug, enabled landing page, and niche services', () => {
  const lead: ProspectLead = {
    id: 'pros_test_1',
    name: 'Studio Bella Unhas',
    niche: 'salon_unas',
    city: 'Sorocaba, SP',
    address: 'Av. Barão de Tatuí 350, Sorocaba',
    phone: '+55 15 98888-1122',
    hasWebsite: false,
    opportunityScore: 95,
    source: 'osm',
    status: 'new',
    language: 'pt-BR',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const existing = new Set<string>(['studio-bella-unhas']);
  const biz = buildProspectDemoBusiness(lead, {
    existingSlugs: existing,
    language: 'pt-BR',
    templateStyle: 'editorial',
    salesWhatsapp: '+55 15 99999-0000',
  });

  assert.equal(biz.slug, 'studio-bella-unhas-2');
  assert.equal(biz.isProspectDemo, true);
  assert.equal(biz.landingPage?.enabled, true);
  assert.equal(biz.landingPage?.templateStyle, 'editorial');
  assert.equal(biz.prospectSalesWhatsapp, '5515999990000');
  assert.ok(biz.services.length >= 3);
  assert.equal(slugifyBusinessName('  Barbearia São João!  '), 'barbearia-sao-joao');
});

test('buildWhatsAppPitchBundle interpolates business name, city, and demo URL in PT-BR and ES', () => {
  const lead = { name: 'Barbearia Real', city: 'Sorocaba, SP', niche: 'barberia' as const };
  const url = 'https://turno.app/barbearia-real';

  const pt = buildWhatsAppPitchBundle(lead, url, 'pt-BR');
  assert.equal(pt.scripts.length, 3);
  assert.equal(pt.objections.length, 3);
  assert.ok(pt.scripts[0].body.includes('Barbearia Real'));
  assert.ok(pt.scripts[0].body.includes(url));

  const es = buildWhatsAppPitchBundle(lead, url, 'es');
  assert.equal(es.scripts.length, 3);
  assert.ok(es.scripts[0].body.includes('Barbearia Real'));
  assert.ok(es.scripts[0].body.includes(url));
});

test('buildAppointmentIcs creates valid RFC-5545 calendar event with 30m reminder', () => {
  const ics = buildAppointmentIcs({
    appointment: {
      token: 'tok-abc123',
      serviceName: 'Unhas em Gel',
      dateISO: '2026-12-22',
      time: '15:30',
      durationMin: 90,
      professionalName: 'Camila',
      clientName: 'Ana',
    },
    business: {
      name: 'Studio Bella Unhas',
      address: 'Av. Barão de Tatuí 350, Sorocaba',
      slug: 'studio-bella-unhas',
      language: 'pt-BR',
    },
    magicPassUrl: 'https://turno.app/c/tok-abc123',
  });

  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('BEGIN:VEVENT'));
  assert.ok(ics.includes('SUMMARY:Unhas em Gel · Studio Bella Unhas'));
  assert.ok(ics.includes('BEGIN:VALARM'));
  assert.ok(ics.includes('END:VCALENDAR'));
});

test('getVapidPublicKey auto-provisions non-empty URL-safe VAPID key', () => {
  const key = getVapidPublicKey();
  assert.ok(typeof key === 'string' && key.length >= 60);
});

test('generateRecurringDates produces weekly, biweekly, and monthly ISO dates via rrule', () => {
  const weekly = generateRecurringDates({
    startDateISO: '2026-12-21',
    frequency: 'weekly',
    count: 4,
  });
  assert.deepEqual(weekly, ['2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11']);

  const biweekly = generateRecurringDates({
    startDateISO: '2026-12-21',
    frequency: 'biweekly',
    count: 3,
  });
  assert.deepEqual(biweekly, ['2026-12-21', '2027-01-04', '2027-01-18']);

  const monthly = generateRecurringDates({
    startDateISO: '2026-01-15',
    frequency: 'monthly',
    count: 3,
  });
  assert.deepEqual(monthly, ['2026-01-15', '2026-02-15', '2026-03-15']);
});

test('parseOpeningHoursToSchedule & buildProspectDemoBusiness inject real hours, photo, instagram and rating', () => {
  const osmHours = parseOpeningHoursToSchedule('Mo-Fr 09:00-19:30; Sa 09:00-15:00');
  assert.ok(osmHours);
  assert.equal(osmHours.find((d) => d.key === 'lun')?.open, '09:00');
  assert.equal(osmHours.find((d) => d.key === 'lun')?.close, '19:30');
  assert.equal(osmHours.find((d) => d.key === 'sab')?.close, '15:00');
  assert.equal(osmHours.find((d) => d.key === 'dom')?.enabled, false);

  const gmapsHours = parseOpeningHoursToSchedule(
    JSON.stringify({ Monday: ['10:00–20:00'], Sunday: ['Closed'] })
  );
  assert.ok(gmapsHours);
  assert.equal(gmapsHours.find((d) => d.key === 'lun')?.open, '10:00');
  assert.equal(gmapsHours.find((d) => d.key === 'dom')?.enabled, false);
  assert.equal(extractInstagramHandle('https://www.instagram.com/barbearia.sorocaba/'), 'barbearia.sorocaba');

  const biz = buildProspectDemoBusiness(
    {
      id: 'pros_wow_1',
      name: 'Barbearia Dom Pedro',
      niche: 'barberia',
      city: 'Sorocaba, SP',
      address: 'Av. General Carneiro 800, Sorocaba',
      phone: '+55 15 99123-4567',
      hasWebsite: false,
      rating: 4.9,
      reviewCount: 214,
      openingHoursText: 'Mo-Sa 09:00-19:30',
      instagramHandle: 'barbeariadompedro',
      photoUrl: 'https://example.com/foto-real.jpg',
      opportunityScore: 100,
      source: 'gosom',
      status: 'new',
      language: 'pt-BR',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    { existingSlugs: new Set(), language: 'pt-BR' }
  );

  assert.equal(biz.hours.find((d) => d.key === 'lun')?.close, '19:30');
  assert.equal(biz.landingPage?.heroImage, 'https://example.com/foto-real.jpg');
  assert.equal(biz.landingPage?.instagramHandle, 'barbeariadompedro');
  assert.ok(biz.landingPage?.highlights?.some((h) => h.includes('4.9') && h.includes('214')));
  assert.ok(biz.landingPage?.aboutText?.includes('Regras'));
});

test('enhanceProductPhotoInStudio processes base64 PNG into 800x600 studio WebP cleanly', async () => {
  const { default: sharp } = await import('sharp');
  const pngBuf = await sharp({
    create: { width: 64, height: 64, channels: 4, background: { r: 229, g: 185, b: 111, alpha: 1 } },
  })
    .png()
    .toBuffer();
  const samplePngBase64 = `data:image/png;base64,${pngBuf.toString('base64')}`;
  const result = await enhanceProductPhotoInStudio(samplePngBase64, 'dark-studio');
  assert.ok(result.enhancedDataUrl.startsWith('data:image/webp;base64,'));
  assert.ok(result.engine === 'sharp-only' || result.engine === 'rembg+sharp');
});

test('parseReceiptTextWithHeuristics validates real Pix text and rejects scheduled Pix', () => {
  const validPixText = `
    Nubank - Comprovante de transferência Pix realizada
    Valor: R$ 50,00
    Data: 20/12/2026
    Destinatário: Studio Bella Unhas
    ID da transação: E18236120202612201530s0123456789
  `;
  const ok = parseReceiptTextWithHeuristics(validPixText, {
    expectedAmount: 50,
    currencySymbol: 'R$',
    businessName: 'Studio Bella Unhas',
    language: 'pt-BR',
  });
  assert.equal(ok.verdict, 'verified');
  assert.equal(ok.detectedAmount, 50);
  assert.equal(ok.detectedBankOrApp, 'Nubank');
  assert.equal(ok.pixEndToEndId, 'E18236120202612201530s0123456789');

  const scheduledPix = `
    Itaú - Comprovante de agendamento Pix agendado para 25/12/2026
    Valor: R$ 50,00
  `;
  const rejected = parseReceiptTextWithHeuristics(scheduledPix, {
    expectedAmount: 50,
    currencySymbol: 'R$',
    businessName: 'Studio Bella Unhas',
    language: 'pt-BR',
  });
  assert.equal(rejected.verdict, 'rejected');
  assert.ok(rejected.redFlags.length >= 1);
});

test('classifyProspectPhone distinguishes BR mobile WhatsApp vs landline and auditProspectWebsiteHtml detects Linktree / no-booking', () => {
  const mobile = classifyProspectPhone('(15) 99123-4567', 'pt-BR');
  assert.equal(mobile.phoneType, 'mobile');
  assert.equal(mobile.isMobileWhatsapp, true);
  assert.equal(mobile.e164, '+5515991234567');

  const landline = classifyProspectPhone('(15) 3211-4567', 'pt-BR');
  assert.equal(landline.phoneType, 'landline');
  assert.equal(landline.isMobileWhatsapp, false);

  const linktree = auditProspectWebsiteHtml('https://linktr.ee/barbearia', '<html></html>', 'pt-BR');
  assert.equal(linktree.status, 'linktree_only');

  const noBooking = auditProspectWebsiteHtml(
    'https://barbeariaexemplo.com.br',
    '<html><title>Barbearia Exemplo</title><body>Cortes masculinos em Sorocaba</body></html>',
    'pt-BR'
  );
  assert.equal(noBooking.status, 'no_booking');

  const withBooking = auditProspectWebsiteHtml(
    'https://barbeariaexemplo.com.br',
    '<html><body><a href="/agendar">Agendar horário online</a></body></html>',
    'pt-BR'
  );
  assert.equal(withBooking.status, 'has_booking');
});
