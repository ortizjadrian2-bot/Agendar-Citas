import Dexie, { type Table } from 'dexie';
import type { Appointment } from '../types';

export interface OfflinePendingSyncItem {
  id?: number;
  kind: 'appointment_create' | 'appointment_update';
  payload: Record<string, unknown>;
  createdAt: string;
}

class TurnoOfflineDatabase extends Dexie {
  appointments!: Table<Appointment, string>;
  pendingQueue!: Table<OfflinePendingSyncItem, number>;

  constructor() {
    super('TurnoOfflineDB');
    this.version(1).stores({
      appointments: 'token, businessSlug, dateISO, status',
      pendingQueue: '++id, kind, createdAt',
    });
  }
}

export const offlineDb = new TurnoOfflineDatabase();

/**
 * Mirrors appointments into IndexedDB (Dexie.js) so the owner/client can
 * query their schedule even with no internet connection and without hitting
 * localStorage's 5 MB quota.
 */
export async function cacheAppointmentsInIndexedDb(items: Appointment[]): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  try {
    if (items.length === 0) return;
    await offlineDb.appointments.bulkPut(items);
  } catch {
    // Graceful no-op in restricted private browsing modes
  }
}

export async function getOfflineAppointmentsBySlug(businessSlug: string): Promise<Appointment[]> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return [];
  try {
    return await offlineDb.appointments.where('businessSlug').equals(businessSlug).toArray();
  } catch {
    return [];
  }
}
