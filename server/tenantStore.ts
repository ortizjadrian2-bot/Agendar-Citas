import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { LANDING_PHOTO_LIMITS, limitLandingGalleryPhotos } from '../src/types';
import type {
  Appointment,
  BusinessConfig,
  BusinessLandingConfig, PaymentHold, SystemLogEntry } from '../src/types';
import {
  loadTenantTablesFromSqlite,
  readKvSnapshotFromSqlite,
  syncTenantTablesToSqlite,
} from './sqliteDb';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface TenantStoreData {
  version: number;
  businesses: Record<string, BusinessConfig>;
  appointments: Record<string, Appointment>;
  holds: Record<string, PaymentHold>;
  logs: SystemLogEntry[];
}

const DEFAULT_TENANT_DATA: TenantStoreData = {
  version: 1,
  businesses: {},
  appointments: {},
  holds: {},
  logs: [],
};

const DATA_DIR = process.env.SERVER_DATA_DIR?.trim() || path.resolve(__dirname, '..', 'data');
const TENANT_FILE = path.join(DATA_DIR, 'tenant-store.json');

let cachedTenantData: TenantStoreData | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function normalizeTenantSnapshot(raw: Partial<TenantStoreData>): TenantStoreData {
  return {
    version: 1,
    businesses: raw.businesses && typeof raw.businesses === 'object' ? raw.businesses : {},
    appointments: raw.appointments && typeof raw.appointments === 'object' ? raw.appointments : {},
    holds: raw.holds && typeof raw.holds === 'object' ? raw.holds : {},
    logs: Array.isArray(raw.logs) ? raw.logs.slice(0, 500) : [],
  };
}

function loadTenantData(): TenantStoreData {
  try {
    // 1. Primary source: real relational SQLite tables (businesses, appointments, payment_holds, system_logs)
    const fromTables = loadTenantTablesFromSqlite();
    if (fromTables) {
      return {
        version: 1,
        ...fromTables,
      };
    }

    // 2. Automatic one-time migration from legacy kv_store blob
    const fromLegacyKv = readKvSnapshotFromSqlite<Partial<TenantStoreData>>('tenant_store');
    if (
      fromLegacyKv &&
      ((fromLegacyKv.businesses && Object.keys(fromLegacyKv.businesses).length > 0) ||
        (fromLegacyKv.appointments && Object.keys(fromLegacyKv.appointments).length > 0) ||
        (Array.isArray(fromLegacyKv.logs) && fromLegacyKv.logs.length > 0))
    ) {
      const migrated = normalizeTenantSnapshot(fromLegacyKv);
      syncTenantTablesToSqlite(migrated);
      return migrated;
    }

    // 3. Automatic one-time migration from JSON backup file
    if (!fs.existsSync(TENANT_FILE)) {
      return structuredClone(DEFAULT_TENANT_DATA);
    }
    const raw = fs.readFileSync(TENANT_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<TenantStoreData>;
    const hydrated = normalizeTenantSnapshot(parsed);
    syncTenantTablesToSqlite(hydrated);
    return hydrated;
  } catch (err) {
    console.warn('[tenantStore] Failed to load tenant store, starting fresh:', err);
    return structuredClone(DEFAULT_TENANT_DATA);
  }
}

function flushTenantData(): void {
  if (!cachedTenantData) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (cachedTenantData.logs.length > 500) {
      cachedTenantData.logs = cachedTenantData.logs.slice(0, 500);
    }
    syncTenantTablesToSqlite(cachedTenantData);
    const tmpFile = `${TENANT_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(cachedTenantData, null, 2), 'utf8');
    fs.renameSync(tmpFile, TENANT_FILE);
  } catch (err) {
    console.error('[tenantStore] Failed to flush tenant store:', err);
  }
}

export function getTenantStore(): TenantStoreData {
  if (!cachedTenantData) {
    cachedTenantData = loadTenantData();
  }
  return cachedTenantData;
}

export function scheduleTenantPersist(immediate = false): void {
  if (immediate) {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    flushTenantData();
    return;
  }
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushTenantData();
  }, 200);
}

const SUBSCRIPTION_GRACE_PERIOD_MS = 24 * 60 * 60 * 1000; // 24h extra free grace period before pausing new public bookings

export function evaluateBusinessSubscription(
  biz: BusinessConfig,
  nowMs = Date.now()
): { biz: BusinessConfig; bookingAllowed: boolean; changed: boolean } {
  if (biz.id === 'biz-demo') {
    return { biz, bookingAllowed: true, changed: false };
  }
  if (biz.status === 'suspended') {
    return { biz, bookingAllowed: false, changed: false };
  }

  const subStatus = biz.subscriptionStatus ?? 'trial';

  if (subStatus === 'expired') {
    return { biz, bookingAllowed: false, changed: false };
  }

  if (subStatus === 'active') {
    if (biz.subscriptionPaidUntil) {
      const paidUntilMs = Date.parse(biz.subscriptionPaidUntil);
      if (Number.isFinite(paidUntilMs) && paidUntilMs + SUBSCRIPTION_GRACE_PERIOD_MS < nowMs) {
        const updated: BusinessConfig = {
          ...biz,
          subscriptionStatus: 'expired',
          updatedAt: new Date(nowMs).toISOString(),
        };
        const store = getTenantStore();
        store.businesses[biz.id] = updated;
        scheduleTenantPersist();
        return { biz: updated, bookingAllowed: false, changed: true };
      }
    }
    return { biz, bookingAllowed: true, changed: false };
  }

  // Trial period check (+ 48h grace window)
  if (biz.trialEndsAt) {
    const trialEndMs = Date.parse(biz.trialEndsAt);
    if (Number.isFinite(trialEndMs) && trialEndMs + SUBSCRIPTION_GRACE_PERIOD_MS < nowMs) {
      const updated: BusinessConfig = {
        ...biz,
        subscriptionStatus: 'expired',
        updatedAt: new Date(nowMs).toISOString(),
      };
      const store = getTenantStore();
      store.businesses[biz.id] = updated;
      scheduleTenantPersist();
      return { biz: updated, bookingAllowed: false, changed: true };
    }
  }

  return { biz, bookingAllowed: true, changed: false };
}

export function findBusinessBySlug(slug: string): BusinessConfig | null {
  const clean = slug.trim().toLowerCase();
  if (!clean) return null;
  const store = getTenantStore();
  for (const biz of Object.values(store.businesses)) {
    if (biz.slug.toLowerCase() === clean) {
      return evaluateBusinessSubscription(biz).biz;
    }
  }
  return null;
}

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

function cleanImage(value: unknown, maxLength = 400_000): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed.length > maxLength) return undefined;
  if (trimmed.startsWith('data:image/')) return trimmed;
  return /^https:\/\//i.test(trimmed) ? trimmed : undefined;
}

/** Keep only safe, bounded landing-page content. Prevents payload abuse. */
const LANDING_TEMPLATES = ['basic', 'editorial', 'modern', 'minimal', 'bento', 'luxe'] as const;
type LandingTemplate = (typeof LANDING_TEMPLATES)[number];

function normalizeTemplate(value: unknown, allowPremium: boolean): LandingTemplate {
  const id = typeof value === 'string' ? value : '';
  const template = (LANDING_TEMPLATES as readonly string[]).includes(id)
    ? (id as LandingTemplate)
    : 'basic';
  if (!allowPremium && template !== 'basic') return 'basic';
  return template;
}

export function sanitizeLandingConfig(
  value: unknown,
  allowPremium = false
): BusinessLandingConfig | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Record<string, unknown>;
  const highlights = Array.isArray(raw.highlights)
    ? raw.highlights
        .map((item) => cleanText(item, 60))
        .filter((item): item is string => Boolean(item))
        .slice(0, 4)
    : undefined;
  const galleryImages = Array.isArray(raw.galleryImages)
    ? limitLandingGalleryPhotos(
        raw.galleryImages
          .map((item) => cleanImage(item, LANDING_PHOTO_LIMITS.galleryImage))
          .filter((item): item is string => Boolean(item))
      )
    : undefined;
  return {
    enabled: raw.enabled === true,
    templateStyle: normalizeTemplate(raw.templateStyle, allowPremium),
    headline: cleanText(raw.headline, 100),
    subheadline: cleanText(raw.subheadline, 160),
    ctaLabel: cleanText(raw.ctaLabel, 40),
    aboutTitle: cleanText(raw.aboutTitle, 80),
    aboutText: cleanText(raw.aboutText, 1200),
    highlights,
    heroImage: cleanImage(raw.heroImage, LANDING_PHOTO_LIMITS.heroImage),
    galleryImages,
    instagramHandle: cleanText(raw.instagramHandle, 40)?.replace(/^@+/, ''),
    googleMapsUrl: /^https:\/\//i.test(String(raw.googleMapsUrl ?? ''))
      ? String(raw.googleMapsUrl).slice(0, 300)
      : undefined,
  };
}

export function buildPublicBusinessProjection(biz: BusinessConfig): BusinessConfig {
  // Allowlist only fields a client may see. Never spread the stored business:
  // it contains private client notes, owner notes and billing data.
  return {
    id: biz.id,
    slug: biz.slug,
    niche: biz.niche,
    name: biz.name,
    category: biz.category,
    address: biz.address,
    whatsappCountryCode: biz.whatsappCountryCode,
    whatsappNumber: biz.whatsappNumber,
    whatsapp: biz.whatsapp,
    timezone: biz.timezone,
    language: biz.language,
    status: biz.status,
    suspensionReason: biz.suspensionReason,
    // Public screens need this to show the paused state for expired subscriptions.
    subscriptionStatus: biz.subscriptionStatus,
    pin: '',
    cancelLimitHours: biz.cancelLimitHours,
    hasProfessionals: biz.hasProfessionals,
    professionals: (biz.professionals ?? []).map((p) => ({
      ...p,
      pin: '',
    })),
    hasBreak: biz.hasBreak,
    breaks: biz.breaks,
    blockedSlots: biz.blockedSlots,
    payment: biz.payment,
    coverImage: biz.coverImage,
    detailImage: biz.detailImage,
    hours: biz.hours,
    services: biz.services,
    hasProducts: biz.hasProducts,
    products: biz.products,
    landingPage: biz.landingPage,
    collectClientEmail: Boolean(biz.automations?.flows?.email_resend?.enabled),
    isProspectDemo: biz.isProspectDemo,
    prospectDemoExpiresAt: biz.prospectDemoExpiresAt,
    prospectSalesWhatsapp: biz.prospectSalesWhatsapp,
  };
}

export function appendTenantLog(entry: SystemLogEntry): void {
  const store = getTenantStore();
  store.logs.unshift(entry);
  if (store.logs.length > 500) {
    store.logs = store.logs.slice(0, 500);
  }
  scheduleTenantPersist();
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1;
  return h * 60 + m;
}

function rangesOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && aEnd > bStart;
}

function matchesScopeProfessional(
  targetPro: string | undefined,
  existingPro: string | undefined,
  hasProfessionals: boolean
): boolean {
  if (!hasProfessionals || !targetPro || !existingPro) return true;
  return targetPro.trim().toLowerCase() === existingPro.trim().toLowerCase();
}

export function pruneExpiredHolds(nowMs = Date.now()): boolean {
  const store = getTenantStore();
  let removed = false;
  for (const [id, hold] of Object.entries(store.holds)) {
    const expMs = Date.parse(hold.expiresAt);
    if (!Number.isFinite(expMs) || expMs <= nowMs) {
      delete store.holds[id];
      removed = true;
    }
  }
  if (removed) scheduleTenantPersist();
  return removed;
}

export function checkSlotConflictOnServer(input: {
  businessSlug: string;
  dateISO: string;
  time: string;
  endTime: string;
  professionalName?: string;
  ignoreHoldId?: string;
  ignoreToken?: string;
}): { conflict: false } | { conflict: true; reason: 'APPOINTMENT_EXISTS' | 'HOLD_ACTIVE' | 'SLOT_BLOCKED' } {
  const nowMs = Date.now();
  pruneExpiredHolds(nowMs);

  const startMin = parseTimeToMinutes(input.time);
  const endMin = parseTimeToMinutes(input.endTime);
  if (startMin < 0 || endMin <= startMin) {
    return { conflict: false };
  }

  const store = getTenantStore();
  const biz = findBusinessBySlug(input.businessSlug);
  const hasPros = Boolean(biz?.hasProfessionals && (biz.professionals?.length ?? 0) > 0);
  const cleanSlug = input.businessSlug.trim().toLowerCase();

  // 1. Check active (non-cancelled) appointments
  for (const apt of Object.values(store.appointments)) {
    if (apt.token === input.ignoreToken) continue;
    if (apt.businessSlug.toLowerCase() !== cleanSlug) continue;
    if (apt.status === 'cancelada') continue;
    if (apt.dateISO !== input.dateISO) continue;
    if (!matchesScopeProfessional(input.professionalName, apt.professionalName, hasPros)) continue;

    const aStart = parseTimeToMinutes(apt.time);
    const aEnd = parseTimeToMinutes(apt.endTime);
    if (aStart >= 0 && aEnd > aStart && rangesOverlap(startMin, endMin, aStart, aEnd)) {
      return { conflict: true, reason: 'APPOINTMENT_EXISTS' };
    }
  }

  // 2. Check active temporary checkout holds from other users
  for (const hold of Object.values(store.holds)) {
    if (hold.id === input.ignoreHoldId) continue;
    if (hold.businessSlug.toLowerCase() !== cleanSlug) continue;
    if (hold.dateISO !== input.dateISO) continue;
    if (!matchesScopeProfessional(input.professionalName, hold.professionalName, hasPros)) continue;

    const hStart = parseTimeToMinutes(hold.time);
    const hEnd = parseTimeToMinutes(hold.endTime);
    if (hStart >= 0 && hEnd > hStart && rangesOverlap(startMin, endMin, hStart, hEnd)) {
      return { conflict: true, reason: 'HOLD_ACTIVE' };
    }
  }

  // 3. Check owner/pro blocked slots
  if (biz?.blockedSlots) {
    for (const blk of biz.blockedSlots) {
      if (blk.dateISO !== input.dateISO) continue;
      if (!matchesScopeProfessional(input.professionalName, blk.professionalName, hasPros)) continue;

      const bStart = parseTimeToMinutes(blk.start);
      const bEnd = parseTimeToMinutes(blk.end);
      if (bStart >= 0 && bEnd > bStart && rangesOverlap(startMin, endMin, bStart, bEnd)) {
        return { conflict: true, reason: 'SLOT_BLOCKED' };
      }
    }
  }

  return { conflict: false };
}

process.on('beforeExit', () => {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
    flushTenantData();
  }
});
