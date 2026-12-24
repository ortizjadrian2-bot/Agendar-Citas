import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { ProspectLead } from '../src/types';
import {
  loadProspectsTableFromSqlite,
  readKvSnapshotFromSqlite,
  syncProspectsTableToSqlite,
  writeKvSnapshotToSqlite,
} from './sqliteDb';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface PersistedPasscodeRecord {
  salt: string;
  hashHex: string;
  claimedAt: string;
}

export interface PersistedBasePrices {
  usd: number;
  brl: number;
}

export interface PersistedVapidKeys {
  publicKey: string;
  privateKey: string;
}

export interface PersistedPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  createdAt: string;
}

export interface PersistedServerState {
  version: number;
  usedReceiptHashes: Record<string, number>;
  usedPixE2eIds: Record<string, number>;
  stripeSessions: Record<string, Record<string, unknown>>;
  mpPayments: Record<string, Record<string, unknown>>;
  subscriptionBasePrices: PersistedBasePrices | null;
  claimedPasscode: PersistedPasscodeRecord | null;
  revokedTokenIds: Record<string, number>;
  prospects: ProspectLead[];
  prospectSalesWhatsapp?: string;
  vapidKeys: PersistedVapidKeys | null;
  pushSubscriptions: Record<string, PersistedPushSubscription[]>;
}

const DEFAULT_STATE: PersistedServerState = {
  version: 1,
  usedReceiptHashes: {},
  usedPixE2eIds: {},
  stripeSessions: {},
  mpPayments: {},
  subscriptionBasePrices: null,
  claimedPasscode: null,
  revokedTokenIds: {},
  prospects: [],
  prospectSalesWhatsapp: '',
  vapidKeys: null,
  pushSubscriptions: {},
};

const DATA_DIR = process.env.SERVER_DATA_DIR?.trim() || path.resolve(__dirname, '..', 'data');
const STATE_FILE = path.join(DATA_DIR, 'server-state.json');

let cachedState: PersistedServerState | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function pruneRecordByLimit<T>(record: Record<string, T>, maxEntries: number): Record<string, T> {
  const keys = Object.keys(record);
  if (keys.length <= maxEntries) return record;
  const trimmed: Record<string, T> = {};
  const keepKeys = keys.slice(keys.length - maxEntries);
  for (const key of keepKeys) {
    trimmed[key] = record[key];
  }
  return trimmed;
}

function loadStateFromDisk(): PersistedServerState {
  try {
    // 1. Load server metadata from SQLite kv_store (or legacy server_state / JSON fallback)
    let parsed: Partial<PersistedServerState> | null =
      readKvSnapshotFromSqlite<Partial<PersistedServerState>>('server_state_meta') ??
      readKvSnapshotFromSqlite<Partial<PersistedServerState>>('server_state');

    if (!parsed && fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      parsed = JSON.parse(raw) as Partial<PersistedServerState>;
    }

    // 2. Primary source for prospects: real SQLite table prospect_leads
    const prospectsFromTable = loadProspectsTableFromSqlite();
    let prospects: ProspectLead[] = [];
    if (prospectsFromTable) {
      prospects = prospectsFromTable;
    } else if (parsed && Array.isArray(parsed.prospects) && parsed.prospects.length > 0) {
      prospects = parsed.prospects;
      syncProspectsTableToSqlite(prospects);
    }

    if (!parsed) {
      return {
        ...structuredClone(DEFAULT_STATE),
        prospects,
      };
    }

    const now = Date.now();
    const revokedTokenIds: Record<string, number> = {};
    if (parsed.revokedTokenIds && typeof parsed.revokedTokenIds === 'object') {
      for (const [jti, exp] of Object.entries(parsed.revokedTokenIds)) {
        if (typeof exp === 'number' && exp > now) {
          revokedTokenIds[jti] = exp;
        }
      }
    }
    return {
      version: 1,
      usedReceiptHashes:
        parsed.usedReceiptHashes && typeof parsed.usedReceiptHashes === 'object'
          ? parsed.usedReceiptHashes
          : {},
      usedPixE2eIds:
        parsed.usedPixE2eIds && typeof parsed.usedPixE2eIds === 'object'
          ? parsed.usedPixE2eIds
          : {},
      stripeSessions:
        parsed.stripeSessions && typeof parsed.stripeSessions === 'object'
          ? parsed.stripeSessions
          : {},
      mpPayments:
        parsed.mpPayments && typeof parsed.mpPayments === 'object'
          ? parsed.mpPayments
          : {},
      subscriptionBasePrices:
        parsed.subscriptionBasePrices &&
        typeof parsed.subscriptionBasePrices.usd === 'number' &&
        typeof parsed.subscriptionBasePrices.brl === 'number'
          ? parsed.subscriptionBasePrices
          : null,
      claimedPasscode:
        parsed.claimedPasscode &&
        typeof parsed.claimedPasscode.salt === 'string' &&
        typeof parsed.claimedPasscode.hashHex === 'string'
          ? parsed.claimedPasscode
          : null,
      revokedTokenIds,
      prospects,
      prospectSalesWhatsapp:
        typeof parsed.prospectSalesWhatsapp === 'string' ? parsed.prospectSalesWhatsapp : '',
      vapidKeys:
        parsed.vapidKeys &&
        typeof parsed.vapidKeys.publicKey === 'string' &&
        typeof parsed.vapidKeys.privateKey === 'string'
          ? parsed.vapidKeys
          : null,
      pushSubscriptions:
        parsed.pushSubscriptions && typeof parsed.pushSubscriptions === 'object'
          ? parsed.pushSubscriptions
          : {},
    };
  } catch (err) {
    console.warn('[stateStore] Failed to load persisted state, starting fresh:', err);
    return structuredClone(DEFAULT_STATE);
  }
}

function flushStateToDisk(): void {
  if (!cachedState) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    cachedState.usedReceiptHashes = pruneRecordByLimit(cachedState.usedReceiptHashes, 5000);
    cachedState.usedPixE2eIds = pruneRecordByLimit(cachedState.usedPixE2eIds, 5000);
    cachedState.stripeSessions = pruneRecordByLimit(cachedState.stripeSessions, 2000);
    cachedState.mpPayments = pruneRecordByLimit(cachedState.mpPayments, 2000);

    // 1. Write prospects to real relational SQL table prospect_leads
    syncProspectsTableToSqlite(cachedState.prospects);

    // 2. Write lightweight server metadata to kv_store (without duplicating prospects)
    const { prospects: _omitProspects, ...metaOnly } = cachedState;
    writeKvSnapshotToSqlite('server_state_meta', metaOnly);

    const tmpFile = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(cachedState, null, 2), 'utf8');
    fs.renameSync(tmpFile, STATE_FILE);
  } catch (err) {
    console.error('[stateStore] Failed to flush state to disk:', err);
  }
}

export function getServerState(): PersistedServerState {
  if (!cachedState) {
    cachedState = loadStateFromDisk();
  }
  return cachedState;
}

export function scheduleStatePersist(immediate = false): void {
  if (immediate) {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    flushStateToDisk();
    return;
  }
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushStateToDisk();
  }, 250);
}

process.on('beforeExit', () => {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
    flushStateToDisk();
  }
});
