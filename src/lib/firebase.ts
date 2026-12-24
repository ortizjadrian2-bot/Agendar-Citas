import type {
  Appointment,
  BusinessConfig,
  BusinessInvite,
  PaymentHold,
  PlatformBillingConfig,
  ProfessionalPayout,
  SubscriptionPaymentRecord,
  SystemLogEntry,
} from '../types';

/**
 * Local/VPS-only stub replacing Firebase/Firestore.
 * All persistence now runs directly on the Turno VPS backend (/root/turno-agenda/data).
 */

export interface CloudAuthUser {
  uid: string;
  email?: string | null;
  emailVerified?: boolean;
}

export const auth: { currentUser: CloudAuthUser | null } = { currentUser: null };

export function isSuperAdminUser(_user: CloudAuthUser | null): boolean {
  return false;
}

export async function signInSuperAdminWithGoogle(): Promise<CloudAuthUser> {
  throw new Error('Firebase desactivado: todos los datos se guardan directamente en tu servidor VPS.');
}

export async function signOutFirebaseUser(): Promise<void> {}

export async function testFirestoreConnection(): Promise<boolean> {
  return false;
}

export async function saveBusinessToCloud(_biz: BusinessConfig): Promise<void> {}

export async function deleteBusinessFromCloud(
  _businessId: string,
  _slug?: string,
  _appointmentTokens?: string[],
  _holdIds?: string[],
  _payoutIds?: string[]
): Promise<void> {}

export async function redeemInviteAndCreateBusinessInCloud(
  _biz: BusinessConfig,
  _inviteToken: string,
  _logEntry: SystemLogEntry
): Promise<void> {}

export async function fetchPublicBusinessBySlugFromCloud(
  _slug: string
): Promise<BusinessConfig | null> {
  return null;
}

export async function saveInviteToCloud(_inv: BusinessInvite): Promise<void> {}

export async function updateInviteStatusInCloud(
  _token: string,
  _patch: Partial<BusinessInvite>
): Promise<void> {}

export async function fetchInviteByTokenFromCloud(
  _token: string
): Promise<BusinessInvite | null> {
  return null;
}

export async function saveAppointmentToCloud(_apt: Appointment): Promise<void> {}

export async function fetchAppointmentByTokenFromCloud(
  _token: string
): Promise<Appointment | null> {
  return null;
}

export async function savePaymentHoldToCloud(_hold: PaymentHold): Promise<void> {}

export async function deletePaymentHoldFromCloud(_holdId: string): Promise<void> {}

export async function appendSystemLogToCloud(_entry: SystemLogEntry): Promise<void> {}

export async function savePayoutToCloud(_payout: ProfessionalPayout): Promise<void> {}

export async function deletePayoutFromCloud(_payoutId: string): Promise<void> {}

export async function savePlatformBillingConfigToCloud(
  _config: PlatformBillingConfig
): Promise<void> {}

export async function fetchPlatformBillingConfigFromCloud(): Promise<PlatformBillingConfig | null> {
  return null;
}

export async function saveSubscriptionPaymentToCloud(
  _record: SubscriptionPaymentRecord
): Promise<void> {}

export function subscribeSuperAdminCollections(_callbacks: {
  onBusinesses: (items: BusinessConfig[]) => void;
  onInvites: (items: BusinessInvite[]) => void;
  onAppointments: (items: Appointment[]) => void;
  onHolds: (items: PaymentHold[]) => void;
  onLogs: (items: SystemLogEntry[]) => void;
  onPayouts?: (items: ProfessionalPayout[]) => void;
  onPlatformBilling?: (config: PlatformBillingConfig) => void;
  onSubscriptionPayments?: (items: SubscriptionPaymentRecord[]) => void;
  onError?: (err: unknown) => void;
}): () => void {
  return () => {};
}
