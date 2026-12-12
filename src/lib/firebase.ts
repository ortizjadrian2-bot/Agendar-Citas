import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  Appointment,
  BusinessConfig,
  BusinessInvite,
  PaymentHold,
  PlatformBillingConfig,
  ProductItem,
  ProfessionalPayout,
  ReservedProductItem,
  SubscriptionPaymentRecord,
  SystemLogEntry,
} from '../types';

export const SUPER_ADMIN_EMAIL = 'ortizjadrian2@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isSuperAdminUser(user: User | null): boolean {
  if (!user || !user.email || !user.emailVerified) return false;
  return user.email.toLowerCase() === SUPER_ADMIN_EMAIL;
}

export async function signInSuperAdminWithGoogle(): Promise<User> {
  const res = await signInWithPopup(auth, googleProvider);
  return res.user;
}

export async function signOutFirebaseUser(): Promise<void> {
  await signOut(auth);
}

// Startup Firestore connection validation (called once on boot)
export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function sanitizeProductsForCloud(products?: ProductItem[]): ProductItem[] | undefined {
  if (!Array.isArray(products)) return undefined;
  // Keep total serialized product image data comfortably below Firestore's 1MB doc limit
  let remainingImageChars = 540_000;

  return products.slice(0, 30).map((p) => {
    const rawGallery =
      Array.isArray(p.images) && p.images.length > 0
        ? p.images
        : typeof p.image === 'string' && p.image
          ? [p.image]
          : [];

    const safeImages: string[] = [];
    for (const candidate of rawGallery.slice(0, 5)) {
      if (typeof candidate !== 'string' || candidate.length === 0 || candidate.length > 140_000) {
        continue;
      }
      if (candidate.length <= remainingImageChars) {
        safeImages.push(candidate);
        remainingImageChars -= candidate.length;
      }
    }

    const safeImg = safeImages[0];
    const safeInterval =
      typeof p.reelIntervalMs === 'number' && Number.isFinite(p.reelIntervalMs)
        ? Math.min(6000, Math.max(1000, Math.round(p.reelIntervalMs)))
        : undefined;

    return stripUndefined({
      id: p.id.slice(0, 80),
      name: p.name.trim().slice(0, 100),
      description: p.description ? p.description.trim().slice(0, 220) : undefined,
      price: Math.max(0, Number(p.price) || 0),
      stock: Math.max(0, Math.floor(Number(p.stock) || 0)),
      image: safeImg,
      images: safeImages.length > 1 ? safeImages : undefined,
      reelIntervalMs: safeImages.length > 1 ? safeInterval : undefined,
      imageMode: p.imageMode === 'cover' ? 'cover' : 'studio',
      active: Boolean(p.active),
      soldCount: Math.max(0, Math.floor(Number(p.soldCount) || 0)),
      createdAt: p.createdAt,
    }) as unknown as ProductItem;
  });
}

function sanitizeReservedProductsForCloud(
  items?: ReservedProductItem[]
): ReservedProductItem[] | undefined {
  if (!Array.isArray(items) || items.length === 0) return undefined;
  return items.slice(0, 15).map((item) => {
    const safeImg =
      typeof item.image === 'string' && item.image.length <= 140_000 ? item.image : undefined;
    return stripUndefined({
      productId: item.productId.slice(0, 80),
      name: item.name.trim().slice(0, 100),
      price: Math.max(0, Number(item.price) || 0),
      quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
      image: safeImg,
    }) as unknown as ReservedProductItem;
  });
}

function sanitizeBusinessForCloud(biz: BusinessConfig): Record<string, unknown> {
  const now = new Date().toISOString();
  // Guard Firestore 1MB doc ceiling: keep cover/detail images concise
  const safeCover =
    typeof biz.coverImage === 'string' && biz.coverImage.length <= 260_000
      ? biz.coverImage
      : '';
  const safeDetail =
    typeof biz.detailImage === 'string' && biz.detailImage.length <= 260_000
      ? biz.detailImage
      : '';

  return stripUndefined({
    id: biz.id,
    slug: biz.slug,
    name: biz.name.slice(0, 120),
    category: (biz.category || '').slice(0, 120),
    niche: biz.niche,
    status: biz.status ?? 'active',
    suspensionReason: biz.suspensionReason ? biz.suspensionReason.slice(0, 280) : undefined,
    pin: biz.pin,
    whatsappCountryCode: biz.whatsappCountryCode,
    whatsappNumber: biz.whatsappNumber,
    whatsapp: biz.whatsapp.slice(0, 40),
    address: (biz.address || '').slice(0, 220),
    timezone: biz.timezone,
    language: biz.language ?? 'es',
    cancelLimitHours: biz.cancelLimitHours,
    hasProfessionals: biz.hasProfessionals,
    professionals: biz.professionals.slice(0, 40),
    hasBreak: biz.hasBreak,
    breaks: biz.breaks.slice(0, 12),
    blockedSlots: (biz.blockedSlots ?? []).slice(0, 200),
    payment: biz.payment,
    notifications: biz.notifications,
    coverImage: safeCover,
    detailImage: safeDetail,
    hours: biz.hours.slice(0, 7),
    services: biz.services.slice(0, 60),
    hasProducts: Boolean(biz.hasProducts),
    products: sanitizeProductsForCloud(biz.products),
    clientNotes: biz.clientNotes
      ? Object.fromEntries(
          Object.entries(biz.clientNotes)
            .filter(([k, v]) => k.trim().length > 0 && typeof v === 'string' && v.trim().length > 0)
            .slice(0, 400)
            .map(([k, v]) => [k.slice(0, 60), v.trim().slice(0, 240)])
        )
      : undefined,
    inviteToken: biz.inviteToken,
    ownerNote: biz.ownerNote ? biz.ownerNote.slice(0, 400) : undefined,
    billingCycle: biz.billingCycle,
    subscriptionStatus: biz.subscriptionStatus,
    trialEndsAt: biz.trialEndsAt,
    subscriptionPaidUntil: biz.subscriptionPaidUntil,
    createdAt: biz.createdAt ?? now,
    updatedAt: now,
  });
}

function buildPublicBusinessProjection(biz: BusinessConfig): Record<string, unknown> {
  const now = new Date().toISOString();
  const safeCover =
    typeof biz.coverImage === 'string' && biz.coverImage.length <= 260_000
      ? biz.coverImage
      : '';
  const safeDetail =
    typeof biz.detailImage === 'string' && biz.detailImage.length <= 260_000
      ? biz.detailImage
      : '';

  return stripUndefined({
    businessId: biz.id,
    slug: biz.slug,
    name: biz.name.slice(0, 120),
    category: (biz.category || '').slice(0, 120),
    niche: biz.niche,
    status: biz.status ?? 'active',
    suspensionReason: biz.suspensionReason ? biz.suspensionReason.slice(0, 280) : undefined,
    whatsapp: biz.whatsapp.slice(0, 40),
    address: (biz.address || '').slice(0, 220),
    timezone: biz.timezone,
    language: biz.language ?? 'es',
    cancelLimitHours: biz.cancelLimitHours,
    hasProfessionals: biz.hasProfessionals,
    publicProfessionals: biz.professionals.slice(0, 40).map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
    })),
    hasBreak: biz.hasBreak,
    breaks: biz.breaks.slice(0, 12),
    blockedSlots: (biz.blockedSlots ?? []).slice(0, 200),
    payment: biz.payment,
    coverImage: safeCover,
    detailImage: safeDetail,
    hours: biz.hours.slice(0, 7),
    services: biz.services.slice(0, 60),
    hasProducts: Boolean(biz.hasProducts),
    products: sanitizeProductsForCloud((biz.products ?? []).filter((p) => p.active)),
    updatedAt: now,
  });
}

function sanitizeAppointmentForCloud(apt: Appointment): Record<string, unknown> {
  const safeReceipt =
    typeof apt.receiptImage === 'string' && apt.receiptImage.length <= 400_000
      ? apt.receiptImage
      : undefined;

  return stripUndefined({
    id: apt.id,
    token: apt.token,
    businessId: apt.businessId,
    businessSlug: apt.businessSlug,
    serviceId: apt.serviceId,
    serviceIds: apt.serviceIds.slice(0, 20),
    serviceName: apt.serviceName,
    serviceNames: apt.serviceNames.slice(0, 20),
    durationMin: apt.durationMin,
    price: apt.price,
    dateISO: apt.dateISO,
    time: apt.time,
    endTime: apt.endTime,
    clientName: apt.clientName.slice(0, 120),
    clientWhatsapp: apt.clientWhatsapp.slice(0, 40),
    professionalName: apt.professionalName,
    bookedBy: apt.bookedBy,
    paymentStatus: apt.paymentStatus,
    paidAmount: apt.paidAmount,
    paymentMethod: apt.paymentMethod,
    receiptImage: safeReceipt,
    receiptVerification: apt.receiptVerification,
    paymentGatewayRef: apt.paymentGatewayRef ? apt.paymentGatewayRef.slice(0, 80) : undefined,
    isManual: apt.isManual,
    status: apt.status,
    createdAt: apt.createdAt,
    previousDateISO: apt.previousDateISO,
    previousTime: apt.previousTime,
    reservedProducts: sanitizeReservedProductsForCloud(apt.reservedProducts),
    productsTotal:
      typeof apt.productsTotal === 'number' && apt.productsTotal >= 0
        ? apt.productsTotal
        : undefined,
  });
}

export async function saveBusinessToCloud(biz: BusinessConfig): Promise<void> {
  if (!isSuperAdminUser(auth.currentUser)) return;
  const bizPath = `businesses/${biz.id}`;
  const pubPath = `publicBusinesses/${biz.slug}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'businesses', biz.id), sanitizeBusinessForCloud(biz));
    batch.set(doc(db, 'publicBusinesses', biz.slug), buildPublicBusinessProjection(biz));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${bizPath} + ${pubPath}`);
  }
}

export async function redeemInviteAndCreateBusinessInCloud(
  biz: BusinessConfig,
  inviteToken: string,
  logEntry: SystemLogEntry
): Promise<void> {
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'businesses', biz.id),
      sanitizeBusinessForCloud({ ...biz, inviteToken, status: 'active' })
    );
    batch.set(
      doc(db, 'publicBusinesses', biz.slug),
      buildPublicBusinessProjection({ ...biz, status: 'active' })
    );
    batch.update(doc(db, 'invites', inviteToken), {
      status: 'used',
      usedByBusinessId: biz.id,
      usedByBusinessName: biz.name.slice(0, 120),
      usedAt: now,
    });
    batch.set(doc(db, 'systemLogs', logEntry.id), stripUndefined({ ...logEntry }));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `invites/${inviteToken}`);
  }
}

export async function fetchInviteByTokenFromCloud(token: string): Promise<BusinessInvite | null> {
  const path = `invites/${token}`;
  try {
    const snap = await getDoc(doc(db, 'invites', token));
    if (!snap.exists()) return null;
    return snap.data() as BusinessInvite;
  } catch {
    return null;
  }
}

export async function saveInviteToCloud(invite: BusinessInvite): Promise<void> {
  if (!isSuperAdminUser(auth.currentUser)) return;
  const path = `invites/${invite.token}`;
  try {
    await setDoc(doc(db, 'invites', invite.token), stripUndefined({ ...invite }));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateInviteStatusInCloud(
  token: string,
  patch: Partial<BusinessInvite>
): Promise<void> {
  if (!isSuperAdminUser(auth.currentUser)) return;
  const path = `invites/${token}`;
  try {
    await updateDoc(doc(db, 'invites', token), stripUndefined({ ...patch }));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveAppointmentToCloud(apt: Appointment): Promise<void> {
  const path = `appointments/${apt.token}`;
  try {
    await setDoc(doc(db, 'appointments', apt.token), sanitizeAppointmentForCloud(apt));
  } catch (error) {
    if (isSuperAdminUser(auth.currentUser)) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

export async function savePaymentHoldToCloud(hold: PaymentHold): Promise<void> {
  const path = `paymentHolds/${hold.id}`;
  try {
    await setDoc(doc(db, 'paymentHolds', hold.id), stripUndefined({ ...hold }));
  } catch (error) {
    if (isSuperAdminUser(auth.currentUser)) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

export async function deletePaymentHoldFromCloud(holdId: string): Promise<void> {
  if (!isSuperAdminUser(auth.currentUser)) return;
  const path = `paymentHolds/${holdId}`;
  try {
    await deleteDoc(doc(db, 'paymentHolds', holdId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function appendSystemLogToCloud(entry: SystemLogEntry): Promise<void> {
  const path = `systemLogs/${entry.id}`;
  try {
    await setDoc(doc(db, 'systemLogs', entry.id), stripUndefined({ ...entry }));
  } catch (error) {
    if (isSuperAdminUser(auth.currentUser)) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function savePayoutToCloud(payout: ProfessionalPayout): Promise<void> {
  if (!isSuperAdminUser(auth.currentUser)) return;
  const path = `payouts/${payout.id}`;
  try {
    await setDoc(doc(db, 'payouts', payout.id), stripUndefined({ ...payout }));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deletePayoutFromCloud(payoutId: string): Promise<void> {
  if (!isSuperAdminUser(auth.currentUser)) return;
  const path = `payouts/${payoutId}`;
  try {
    await deleteDoc(doc(db, 'payouts', payoutId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchPlatformBillingConfigFromCloud(): Promise<PlatformBillingConfig | null> {
  try {
    const snap = await getDoc(doc(db, 'platformConfig', 'billing'));
    if (!snap.exists()) return null;
    return snap.data() as PlatformBillingConfig;
  } catch {
    return null;
  }
}

export async function savePlatformBillingConfigToCloud(
  config: PlatformBillingConfig
): Promise<void> {
  if (!isSuperAdminUser(auth.currentUser)) return;
  const path = 'platformConfig/billing';
  try {
    await setDoc(doc(db, 'platformConfig', 'billing'), stripUndefined({ ...config }));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveSubscriptionPaymentToCloud(
  payment: SubscriptionPaymentRecord
): Promise<void> {
  const path = `subscriptionPayments/${payment.id}`;
  const safeReceipt =
    typeof payment.receiptImage === 'string' && payment.receiptImage.length <= 400_000
      ? payment.receiptImage
      : undefined;
  try {
    await setDoc(
      doc(db, 'subscriptionPayments', payment.id),
      stripUndefined({
        ...payment,
        businessName: payment.businessName.slice(0, 120),
        referenceNote: payment.referenceNote ? payment.referenceNote.slice(0, 280) : undefined,
        receiptImage: safeReceipt,
      })
    );
  } catch (error) {
    if (isSuperAdminUser(auth.currentUser)) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

export function subscribeSuperAdminCollections(callbacks: {
  onBusinesses: (items: BusinessConfig[]) => void;
  onInvites: (items: BusinessInvite[]) => void;
  onAppointments: (items: Appointment[]) => void;
  onHolds: (items: PaymentHold[]) => void;
  onLogs: (items: SystemLogEntry[]) => void;
  onPayouts: (items: ProfessionalPayout[]) => void;
  onPlatformBilling?: (config: PlatformBillingConfig | null) => void;
  onSubscriptionPayments?: (items: SubscriptionPaymentRecord[]) => void;
}): () => void {
  const unsubs: Array<() => void> = [];

  unsubs.push(
    onSnapshot(
      query(collection(db, 'businesses'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => callbacks.onBusinesses(snap.docs.map((d) => d.data() as BusinessConfig)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'businesses')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'invites'), orderBy('createdAt', 'desc'), limit(150)),
      (snap) => callbacks.onInvites(snap.docs.map((d) => d.data() as BusinessInvite)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'invites')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'appointments'), orderBy('createdAt', 'desc'), limit(300)),
      (snap) => callbacks.onAppointments(snap.docs.map((d) => d.data() as Appointment)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'appointments')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'paymentHolds'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => callbacks.onHolds(snap.docs.map((d) => d.data() as PaymentHold)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'paymentHolds')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'systemLogs'), orderBy('createdAt', 'desc'), limit(250)),
      (snap) => callbacks.onLogs(snap.docs.map((d) => d.data() as SystemLogEntry)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'systemLogs')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'payouts'), orderBy('paidAt', 'desc'), limit(150)),
      (snap) => callbacks.onPayouts(snap.docs.map((d) => d.data() as ProfessionalPayout)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'payouts')
    )
  );

  if (callbacks.onPlatformBilling) {
    unsubs.push(
      onSnapshot(
        doc(db, 'platformConfig', 'billing'),
        (snap) =>
          callbacks.onPlatformBilling?.(
            snap.exists() ? (snap.data() as PlatformBillingConfig) : null
          ),
        (err) => handleFirestoreError(err, OperationType.GET, 'platformConfig/billing')
      )
    );
  }

  if (callbacks.onSubscriptionPayments) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'subscriptionPayments'), orderBy('createdAt', 'desc'), limit(150)),
        (snap) =>
          callbacks.onSubscriptionPayments?.(
            snap.docs.map((d) => d.data() as SubscriptionPaymentRecord)
          ),
        (err) => handleFirestoreError(err, OperationType.LIST, 'subscriptionPayments')
      )
    );
  }

  return () => {
    for (const u of unsubs) u();
  };
}
