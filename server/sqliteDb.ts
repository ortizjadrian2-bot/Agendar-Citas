import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { desc, eq } from 'drizzle-orm';
import type { Appointment, BusinessConfig, PaymentHold, ProspectLead, SystemLogEntry } from '../src/types';
import { logger } from './logger';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = process.env.SERVER_DATA_DIR?.trim() || path.resolve(__dirname, '..', 'data');
export const SQLITE_DB_PATH = path.join(DATA_DIR, 'turno.db');

export const kvStoreTable = sqliteTable('kv_store', {
  key: text('key').primaryKey(),
  valueJson: text('value_json').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const businessesTable = sqliteTable(
  'businesses',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    niche: text('niche').notNull(),
    status: text('status').notNull(),
    subscriptionStatus: text('subscription_status').notNull(),
    language: text('language').notNull(),
    dataJson: text('data_json').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('idx_businesses_slug').on(table.slug)]
);

export const appointmentsTable = sqliteTable(
  'appointments',
  {
    token: text('token').primaryKey(),
    id: text('id').notNull(),
    businessId: text('business_id').notNull(),
    businessSlug: text('business_slug').notNull(),
    dateIso: text('date_iso').notNull(),
    time: text('time').notNull(),
    status: text('status').notNull(),
    clientName: text('client_name').notNull(),
    dataJson: text('data_json').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('idx_appointments_biz_date').on(table.businessSlug, table.dateIso),
    index('idx_appointments_status').on(table.status),
  ]
);

export const paymentHoldsTable = sqliteTable(
  'payment_holds',
  {
    id: text('id').primaryKey(),
    businessId: text('business_id').notNull(),
    businessSlug: text('business_slug').notNull(),
    dateIso: text('date_iso').notNull(),
    expiresAt: text('expires_at').notNull(),
    dataJson: text('data_json').notNull(),
  },
  (table) => [index('idx_holds_biz_date').on(table.businessSlug, table.dateIso)]
);

export const systemLogsTable = sqliteTable(
  'system_logs',
  {
    id: text('id').primaryKey(),
    category: text('category').notNull(),
    severity: text('severity').notNull(),
    action: text('action').notNull(),
    businessId: text('business_id').notNull(),
    createdAt: text('created_at').notNull(),
    dataJson: text('data_json').notNull(),
  },
  (table) => [index('idx_logs_created').on(table.createdAt)]
);

export const prospectLeadsTable = sqliteTable(
  'prospect_leads',
  {
    id: text('id').primaryKey(),
    externalId: text('external_id').notNull(),
    name: text('name').notNull(),
    niche: text('niche').notNull(),
    city: text('city').notNull(),
    status: text('status').notNull(),
    opportunityScore: integer('opportunity_score').notNull(),
    demoSlug: text('demo_slug').notNull(),
    dataJson: text('data_json').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('idx_prospects_status_score').on(table.status, table.opportunityScore)]
);

export interface TenantTablesSnapshot {
  businesses: Record<string, BusinessConfig>;
  appointments: Record<string, Appointment>;
  holds: Record<string, PaymentHold>;
  logs: SystemLogEntry[];
}

export interface SqliteTableCounts {
  businesses: number;
  appointments: number;
  paymentHolds: number;
  systemLogs: number;
  prospectLeads: number;
}

let sqliteInstance: Database.Database | null = null;
let drizzleDb: BetterSQLite3Database | null = null;
let sqliteUnavailable = false;

export function getSqliteDb(): {
  sqlite: Database.Database;
  db: BetterSQLite3Database;
} | null {
  if (sqliteUnavailable) return null;
  if (sqliteInstance && drizzleDb) {
    return { sqlite: sqliteInstance, db: drizzleDb };
  }

  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const sqlite = new Database(SQLITE_DB_PATH);
    sqlite.pragma('journal_mode = WAL');
    sqlite.pragma('synchronous = NORMAL');
    sqlite.pragma('busy_timeout = 5000');

    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS kv_store (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS businesses (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL,
        name TEXT NOT NULL,
        niche TEXT NOT NULL,
        status TEXT NOT NULL,
        subscription_status TEXT NOT NULL,
        language TEXT NOT NULL,
        data_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_businesses_slug ON businesses(slug);

      CREATE TABLE IF NOT EXISTS appointments (
        token TEXT PRIMARY KEY,
        id TEXT NOT NULL,
        business_id TEXT NOT NULL,
        business_slug TEXT NOT NULL,
        date_iso TEXT NOT NULL,
        time TEXT NOT NULL,
        status TEXT NOT NULL,
        client_name TEXT NOT NULL,
        data_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_appointments_biz_date ON appointments(business_slug, date_iso);
      CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments(status);

      CREATE TABLE IF NOT EXISTS payment_holds (
        id TEXT PRIMARY KEY,
        business_id TEXT NOT NULL,
        business_slug TEXT NOT NULL,
        date_iso TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_holds_biz_date ON payment_holds(business_slug, date_iso);

      CREATE TABLE IF NOT EXISTS system_logs (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        severity TEXT NOT NULL,
        action TEXT NOT NULL,
        business_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_logs_created ON system_logs(created_at DESC);

      CREATE TABLE IF NOT EXISTS prospect_leads (
        id TEXT PRIMARY KEY,
        external_id TEXT NOT NULL,
        name TEXT NOT NULL,
        niche TEXT NOT NULL,
        city TEXT NOT NULL,
        status TEXT NOT NULL,
        opportunity_score INTEGER NOT NULL,
        demo_slug TEXT NOT NULL,
        data_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_prospects_status_score ON prospect_leads(status, opportunity_score DESC);
    `);

    sqliteInstance = sqlite;
    drizzleDb = drizzle(sqlite);
    logger.info({ dbPath: SQLITE_DB_PATH, journalMode: 'WAL' }, 'SQLite WAL database initialized with relational tables');
    return { sqlite: sqliteInstance, db: drizzleDb };
  } catch (err) {
    sqliteUnavailable = true;
    logger.warn({ err }, 'SQLite unavailable in this runtime; falling back to JSON files');
    return null;
  }
}

export function writeKvSnapshotToSqlite(key: string, payload: unknown): boolean {
  const ctx = getSqliteDb();
  if (!ctx) return false;
  try {
    const now = new Date().toISOString();
    const valueJson = JSON.stringify(payload);
    ctx.db
      .insert(kvStoreTable)
      .values({ key, valueJson, updatedAt: now })
      .onConflictDoUpdate({
        target: kvStoreTable.key,
        set: { valueJson, updatedAt: now },
      })
      .run();
    return true;
  } catch (err) {
    logger.error({ err, key }, 'Failed writing SQLite WAL snapshot');
    return false;
  }
}

export function readKvSnapshotFromSqlite<T>(key: string): T | null {
  const ctx = getSqliteDb();
  if (!ctx) return null;
  try {
    const row = ctx.db
      .select()
      .from(kvStoreTable)
      .where(eq(kvStoreTable.key, key))
      .get();
    if (!row) return null;
    return JSON.parse(row.valueJson) as T;
  } catch (err) {
    logger.warn({ err, key }, 'Failed reading SQLite WAL snapshot');
    return null;
  }
}

export function syncTenantTablesToSqlite(data: TenantTablesSnapshot): boolean {
  const ctx = getSqliteDb();
  if (!ctx) return false;
  try {
    const now = new Date().toISOString();
    const insertBiz = ctx.sqlite.prepare(`
      INSERT OR REPLACE INTO businesses (
        id, slug, name, niche, status, subscription_status, language, data_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertApt = ctx.sqlite.prepare(`
      INSERT OR REPLACE INTO appointments (
        token, id, business_id, business_slug, date_iso, time, status, client_name, data_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertHold = ctx.sqlite.prepare(`
      INSERT OR REPLACE INTO payment_holds (
        id, business_id, business_slug, date_iso, expires_at, data_json
      ) VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insertLog = ctx.sqlite.prepare(`
      INSERT OR REPLACE INTO system_logs (
        id, category, severity, action, business_id, created_at, data_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const runAtomicSync = ctx.sqlite.transaction((snapshot: TenantTablesSnapshot) => {
      ctx.sqlite.prepare('DELETE FROM businesses').run();
      for (const [key, biz] of Object.entries(snapshot.businesses)) {
        const id = biz.id || key;
        insertBiz.run(
          id,
          (biz.slug || id).trim().toLowerCase(),
          biz.name || '',
          biz.niche || 'barberia',
          biz.status || 'active',
          biz.subscriptionStatus || 'trial',
          biz.language || 'pt-BR',
          JSON.stringify(biz),
          biz.updatedAt || now
        );
      }

      ctx.sqlite.prepare('DELETE FROM appointments').run();
      for (const [key, apt] of Object.entries(snapshot.appointments)) {
        const token = apt.token || key;
        insertApt.run(
          token,
          apt.id || token,
          apt.businessId || '',
          (apt.businessSlug || '').trim().toLowerCase(),
          apt.dateISO || '',
          apt.time || '',
          apt.status || 'confirmada',
          apt.clientName || '',
          JSON.stringify(apt),
          apt.settledAt || apt.createdAt || now
        );
      }

      ctx.sqlite.prepare('DELETE FROM payment_holds').run();
      for (const [key, hold] of Object.entries(snapshot.holds)) {
        const id = hold.id || key;
        insertHold.run(
          id,
          hold.businessId || '',
          (hold.businessSlug || '').trim().toLowerCase(),
          hold.dateISO || '',
          hold.expiresAt || now,
          JSON.stringify(hold)
        );
      }

      ctx.sqlite.prepare('DELETE FROM system_logs').run();
      const boundedLogs = Array.isArray(snapshot.logs) ? snapshot.logs.slice(0, 500) : [];
      for (const entry of boundedLogs) {
        insertLog.run(
          entry.id,
          entry.category || 'business',
          entry.severity || 'info',
          entry.action || '',
          entry.businessId || '',
          entry.createdAt || now,
          JSON.stringify(entry)
        );
      }
    });

    runAtomicSync(data);
    return true;
  } catch (err) {
    logger.error({ err }, 'Failed syncing tenant relational tables to SQLite WAL');
    return false;
  }
}

export function loadTenantTablesFromSqlite(): TenantTablesSnapshot | null {
  const ctx = getSqliteDb();
  if (!ctx) return null;
  try {
    const bizRows = ctx.db.select({ dataJson: businessesTable.dataJson }).from(businessesTable).all();
    const aptRows = ctx.db.select({ dataJson: appointmentsTable.dataJson }).from(appointmentsTable).all();
    const holdRows = ctx.db.select({ dataJson: paymentHoldsTable.dataJson }).from(paymentHoldsTable).all();
    const logRows = ctx.db
      .select({ dataJson: systemLogsTable.dataJson })
      .from(systemLogsTable)
      .orderBy(desc(systemLogsTable.createdAt))
      .limit(500)
      .all();

    if (
      bizRows.length === 0 &&
      aptRows.length === 0 &&
      holdRows.length === 0 &&
      logRows.length === 0
    ) {
      return null;
    }

    const businesses: Record<string, BusinessConfig> = {};
    for (const row of bizRows) {
      const biz = JSON.parse(row.dataJson) as BusinessConfig;
      if (biz?.id) businesses[biz.id] = biz;
    }

    const appointments: Record<string, Appointment> = {};
    for (const row of aptRows) {
      const apt = JSON.parse(row.dataJson) as Appointment;
      if (apt?.token) appointments[apt.token] = apt;
    }

    const holds: Record<string, PaymentHold> = {};
    for (const row of holdRows) {
      const hold = JSON.parse(row.dataJson) as PaymentHold;
      if (hold?.id) holds[hold.id] = hold;
    }

    const logs: SystemLogEntry[] = logRows
      .map((row) => JSON.parse(row.dataJson) as SystemLogEntry)
      .filter((entry) => Boolean(entry?.id));

    return { businesses, appointments, holds, logs };
  } catch (err) {
    logger.warn({ err }, 'Failed loading tenant relational tables from SQLite');
    return null;
  }
}

export function syncProspectsTableToSqlite(prospects: ProspectLead[]): boolean {
  const ctx = getSqliteDb();
  if (!ctx) return false;
  try {
    const now = new Date().toISOString();
    const insertLead = ctx.sqlite.prepare(`
      INSERT OR REPLACE INTO prospect_leads (
        id, external_id, name, niche, city, status, opportunity_score, demo_slug, data_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const runAtomicSync = ctx.sqlite.transaction((items: ProspectLead[]) => {
      ctx.sqlite.prepare('DELETE FROM prospect_leads').run();
      for (const lead of items) {
        insertLead.run(
          lead.id,
          lead.externalId || '',
          lead.name || '',
          lead.niche || 'barberia',
          lead.city || '',
          lead.status || 'new',
          Number.isFinite(lead.opportunityScore) ? Math.round(lead.opportunityScore) : 0,
          lead.demoSlug || '',
          JSON.stringify(lead),
          lead.updatedAt || now
        );
      }
    });

    runAtomicSync(prospects);
    return true;
  } catch (err) {
    logger.error({ err }, 'Failed syncing prospect_leads table to SQLite WAL');
    return false;
  }
}

export function loadProspectsTableFromSqlite(): ProspectLead[] | null {
  const ctx = getSqliteDb();
  if (!ctx) return null;
  try {
    const rows = ctx.db
      .select({ dataJson: prospectLeadsTable.dataJson })
      .from(prospectLeadsTable)
      .orderBy(desc(prospectLeadsTable.opportunityScore), desc(prospectLeadsTable.updatedAt))
      .all();
    if (rows.length === 0) return null;
    return rows
      .map((row) => JSON.parse(row.dataJson) as ProspectLead)
      .filter((lead) => Boolean(lead?.id));
  } catch (err) {
    logger.warn({ err }, 'Failed loading prospect_leads table from SQLite');
    return null;
  }
}

export function getSqliteHealthInfo(): {
  enabled: boolean;
  journalMode: string;
  dbPath: string;
  tables: SqliteTableCounts;
} {
  const emptyCounts: SqliteTableCounts = {
    businesses: 0,
    appointments: 0,
    paymentHolds: 0,
    systemLogs: 0,
    prospectLeads: 0,
  };
  const ctx = getSqliteDb();
  if (!ctx) {
    return { enabled: false, journalMode: 'none', dbPath: SQLITE_DB_PATH, tables: emptyCounts };
  }
  const mode = String(ctx.sqlite.pragma('journal_mode', { simple: true }) ?? 'wal');
  const countOf = (tableName: string): number => {
    const row = ctx.sqlite.prepare(`SELECT COUNT(*) AS cnt FROM ${tableName}`).get() as
      | { cnt: number }
      | undefined;
    return Number(row?.cnt ?? 0);
  };
  return {
    enabled: true,
    journalMode: mode,
    dbPath: SQLITE_DB_PATH,
    tables: {
      businesses: countOf('businesses'),
      appointments: countOf('appointments'),
      paymentHolds: countOf('payment_holds'),
      systemLogs: countOf('system_logs'),
      prospectLeads: countOf('prospect_leads'),
    },
  };
}

export function closeSqliteDb(): void {
  if (sqliteInstance) {
    try {
      sqliteInstance.close();
    } catch {
      // Ignore close errors during shutdown
    }
    sqliteInstance = null;
    drizzleDb = null;
  }
}
