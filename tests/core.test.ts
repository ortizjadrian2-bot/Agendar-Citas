import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

// Point tenantStore to an isolated temp directory before importing it
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'turno-test-'));
process.env.SERVER_DATA_DIR = tmpDir;

const { calculatePlanPricing } = await import('../src/config/pricing');
const {
  buildPublicBusinessProjection,
  checkSlotConflictOnServer,
  evaluateBusinessSubscription,
  getTenantStore,
  pruneExpiredHolds,
  sanitizeLandingConfig,
} = await import('../server/tenantStore');
import type { Appointment, BusinessConfig, PaymentHold } from '../src/types';

function makeBusiness(overrides: Partial<BusinessConfig> = {}): BusinessConfig {
  return {
    id: 'biz-test-1',
    slug: 'barberia-test',
    name: 'Barbería Test',
    category: 'Barbería',
    niche: 'barberia',
    status: 'active',
    pin: '1234',
    whatsapp: '+5515999999999',
    address: 'Rua Teste 100',
    timezone: 'America/Sao_Paulo',
    language: 'pt-BR',
    cancelLimitHours: 2,
    hasProfessionals: true,
    professionals: [
      { id: 'pro-1', name: 'Carlos', role: 'Barbero', pin: '5678', active: true } as never,
    ],
    hasBreak: false,
    breaks: [],
    blockedSlots: [],
    hours: [],
    services: [],
    ownerNote: 'Nota privada interna',
    clientNotes: { '+5515999999999': 'VIP privado' } as never,
    subscriptionStatus: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  } as BusinessConfig;
}

test('calculatePlanPricing computes exact cycle discounts for BRL and USD', () => {
  const monthlyBrl = calculatePlanPricing('monthly', 'pt-BR');
  assert.equal(monthlyBrl.currencyCode, 'BRL');
  assert.equal(monthlyBrl.effectiveMonthly, 49.9);
  assert.equal(monthlyBrl.totalSavings, 0);

  const annualBrl = calculatePlanPricing('annual', 'pt-BR');
  assert.equal(annualBrl.plan.discountPercent, 35);
  assert.equal(annualBrl.effectiveMonthly, Math.round(49.9 * 0.65 * 100) / 100);
  assert.ok(annualBrl.totalSavings > 200);

  const customUsd = calculatePlanPricing('quarterly', 'es', 100);
  assert.equal(customUsd.effectiveMonthly, 85);
  assert.equal(customUsd.periodTotal, 255);
  assert.equal(customUsd.totalSavings, 45);
});

test('evaluateBusinessSubscription respects 24h grace period and blocks expired/suspended', () => {
  const now = Date.parse('2026-06-10T12:00:00.000Z');

  const suspended = makeBusiness({ id: 'biz-susp', status: 'suspended' });
  assert.equal(evaluateBusinessSubscription(suspended, now).bookingAllowed, false);

  // Within 24h grace window -> still allowed
  const inGrace = makeBusiness({
    id: 'biz-grace',
    subscriptionStatus: 'active',
    subscriptionPaidUntil: '2026-06-09T18:00:00.000Z',
  });
  const rGrace = evaluateBusinessSubscription(inGrace, now);
  assert.equal(rGrace.bookingAllowed, true);
  assert.equal(rGrace.changed, false);

  // Past 24h grace window -> expired & blocked
  const expired = makeBusiness({
    id: 'biz-exp',
    subscriptionStatus: 'active',
    subscriptionPaidUntil: '2026-06-08T10:00:00.000Z',
  });
  const rExp = evaluateBusinessSubscription(expired, now);
  assert.equal(rExp.bookingAllowed, false);
  assert.equal(rExp.changed, true);
  assert.equal(rExp.biz.subscriptionStatus, 'expired');
});

test('checkSlotConflictOnServer detects appointments, active holds, and prunes expired holds', () => {
  const store = getTenantStore();
  const biz = makeBusiness({ id: 'biz-slot', slug: 'studio-slots' });
  store.businesses[biz.id] = biz;

  store.appointments['apt-1'] = {
    id: 'apt-1',
    token: 'tok-1',
    businessSlug: 'studio-slots',
    dateISO: '2026-07-01',
    time: '10:00',
    endTime: '10:45',
    professionalName: 'Carlos',
    status: 'confirmada',
  } as Appointment;

  store.appointments['apt-cancel'] = {
    id: 'apt-cancel',
    token: 'tok-2',
    businessSlug: 'studio-slots',
    dateISO: '2026-07-01',
    time: '11:00',
    endTime: '11:45',
    professionalName: 'Carlos',
    status: 'cancelada',
  } as Appointment;

  // Overlapping active appointment -> conflict
  const c1 = checkSlotConflictOnServer({
    businessSlug: 'studio-slots',
    dateISO: '2026-07-01',
    time: '10:30',
    endTime: '11:00',
    professionalName: 'Carlos',
  });
  assert.equal(c1.conflict, true);
  if (c1.conflict) assert.equal(c1.reason, 'APPOINTMENT_EXISTS');

  // Cancelled appointment slot -> free
  const c2 = checkSlotConflictOnServer({
    businessSlug: 'studio-slots',
    dateISO: '2026-07-01',
    time: '11:00',
    endTime: '11:30',
    professionalName: 'Carlos',
  });
  assert.equal(c2.conflict, false);

  // Active hold blocks others, allows self via ignoreHoldId
  store.holds['hold-live'] = {
    id: 'hold-live',
    businessSlug: 'studio-slots',
    dateISO: '2026-07-01',
    time: '14:00',
    endTime: '14:45',
    professionalName: 'Carlos',
    expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
  } as PaymentHold;

  const c3 = checkSlotConflictOnServer({
    businessSlug: 'studio-slots',
    dateISO: '2026-07-01',
    time: '14:15',
    endTime: '15:00',
    professionalName: 'Carlos',
  });
  assert.equal(c3.conflict, true);
  if (c3.conflict) assert.equal(c3.reason, 'HOLD_ACTIVE');

  const c4 = checkSlotConflictOnServer({
    businessSlug: 'studio-slots',
    dateISO: '2026-07-01',
    time: '14:15',
    endTime: '15:00',
    professionalName: 'Carlos',
    ignoreHoldId: 'hold-live',
  });
  assert.equal(c4.conflict, false);

  // Expired hold gets pruned automatically
  store.holds['hold-old'] = {
    id: 'hold-old',
    businessSlug: 'studio-slots',
    dateISO: '2026-07-01',
    time: '16:00',
    endTime: '16:45',
    professionalName: 'Carlos',
    expiresAt: new Date(Date.now() - 60_000).toISOString(),
  } as PaymentHold;
  assert.equal(pruneExpiredHolds(), true);
  assert.equal(store.holds['hold-old'], undefined);
});

test('public business projection strips PINs/notes and sanitizeLandingConfig blocks unsafe URLs', () => {
  const biz = makeBusiness();
  const pub = buildPublicBusinessProjection(biz);
  assert.equal(pub.pin, '');
  assert.equal(pub.ownerNote, undefined);
  assert.equal(pub.clientNotes, undefined);

  const sanitized = sanitizeLandingConfig(
    {
      enabled: true,
      templateStyle: 'editorial',
      googleMapsUrl: 'javascript:alert(1)',
      heroImage: 'http://insecure.example/img.jpg',
    },
    false
  );
  assert.equal(sanitized?.templateStyle, 'basic');
  assert.equal(sanitized?.googleMapsUrl, undefined);
  assert.equal(sanitized?.heroImage, undefined);
});

test('SQLite WAL relational tables persist businesses, appointments, holds, logs and prospects atomically', async () => {
  const {
    getSqliteHealthInfo,
    loadProspectsTableFromSqlite,
    loadTenantTablesFromSqlite,
    syncProspectsTableToSqlite,
    syncTenantTablesToSqlite,
  } = await import('../server/sqliteDb');

  const bizA = makeBusiness({ id: 'biz-sql-1', slug: 'barbearia-sql-1', name: 'Barbearia SQL 1' });
  const bizB = makeBusiness({ id: 'biz-sql-2', slug: 'barbearia-sql-2', name: 'Barbearia SQL 2' });
  const apt: Appointment = {
    id: 'apt-sql-1',
    token: 'tok-sql-1',
    businessId: bizA.id,
    businessSlug: bizA.slug,
    serviceId: 'srv-1',
    serviceIds: ['srv-1'],
    serviceName: 'Corte',
    serviceNames: ['Corte'],
    durationMin: 30,
    price: 50,
    dateISO: '2026-12-22',
    time: '10:00',
    endTime: '10:30',
    clientName: 'João',
    clientWhatsapp: '+5515999990001',
    paymentStatus: 'none',
    status: 'confirmada',
    createdAt: new Date().toISOString(),
  };
  const hold: PaymentHold = {
    id: 'hold-sql-1',
    businessId: bizA.id,
    businessSlug: bizA.slug,
    dateISO: '2026-12-22',
    time: '11:00',
    endTime: '11:30',
    durationMin: 30,
    clientName: 'Maria',
    clientWhatsapp: '+5515999990002',
    serviceName: 'Corte',
    price: 50,
    dueNow: 25,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 300_000).toISOString(),
  };

  assert.equal(
    syncTenantTablesToSqlite({
      businesses: { [bizA.id]: bizA, [bizB.id]: bizB },
      appointments: { [apt.token]: apt },
      holds: { [hold.id]: hold },
      logs: [
        {
          id: 'log-sql-1',
          category: 'business',
          severity: 'info',
          action: 'test_sql',
          summary: 'SQL test log',
          businessId: bizA.id,
          actor: 'test',
          createdAt: new Date().toISOString(),
        },
      ],
    }),
    true
  );

  assert.equal(
    syncProspectsTableToSqlite([
      {
        id: 'pros-sql-1',
        name: 'Studio SQL',
        niche: 'salon_unas',
        city: 'Sorocaba, SP',
        address: 'Rua SQL 10',
        hasWebsite: false,
        opportunityScore: 98,
        source: 'gosom',
        status: 'new',
        language: 'pt-BR',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]),
    true
  );

  const health = getSqliteHealthInfo();
  assert.equal(health.enabled, true);
  assert.equal(health.tables.businesses, 2);
  assert.equal(health.tables.appointments, 1);
  assert.equal(health.tables.paymentHolds, 1);
  assert.equal(health.tables.systemLogs, 1);
  assert.equal(health.tables.prospectLeads, 1);

  const reloaded = loadTenantTablesFromSqlite();
  assert.ok(reloaded);
  assert.equal(reloaded.businesses['biz-sql-1']?.name, 'Barbearia SQL 1');
  assert.equal(reloaded.appointments['tok-sql-1']?.clientName, 'João');
  assert.equal(reloaded.holds['hold-sql-1']?.clientName, 'Maria');
  assert.equal(reloaded.logs.length, 1);

  const reloadedProspects = loadProspectsTableFromSqlite();
  assert.ok(reloadedProspects);
  assert.equal(reloadedProspects.length, 1);
  assert.equal(reloadedProspects[0]?.name, 'Studio SQL');

  // Verify deleting a business atomically removes its row from the businesses SQL table
  assert.equal(
    syncTenantTablesToSqlite({
      businesses: { [bizA.id]: bizA },
      appointments: { [apt.token]: apt },
      holds: {},
      logs: reloaded.logs,
    }),
    true
  );
  const afterDelete = getSqliteHealthInfo();
  assert.equal(afterDelete.tables.businesses, 1);
  assert.equal(afterDelete.tables.paymentHolds, 0);
});

test.after(async () => {
  const { closeSqliteDb } = await import('../server/sqliteDb');
  closeSqliteDb();
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    // Ignore transient Windows WAL lock in temp dir cleanup
  }
});
