import * as webpush from 'web-push';
import {
  getServerState,
  scheduleStatePersist,
  type PersistedPushSubscription,
  type PersistedVapidKeys,
} from './stateStore';

let vapidConfigured = false;

function ensureVapidKeys(): PersistedVapidKeys {
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:soporte@turno.app';

  let keys: PersistedVapidKeys;
  if (envPublic && envPrivate) {
    keys = { publicKey: envPublic, privateKey: envPrivate };
  } else {
    const state = getServerState();
    if (!state.vapidKeys) {
      const generated = webpush.generateVAPIDKeys();
      state.vapidKeys = {
        publicKey: generated.publicKey,
        privateKey: generated.privateKey,
      };
      scheduleStatePersist(true);
    }
    keys = state.vapidKeys;
  }

  if (!vapidConfigured) {
    webpush.setVapidDetails(subject, keys.publicKey, keys.privateKey);
    vapidConfigured = true;
  }
  return keys;
}

export function getVapidPublicKey(): string {
  return ensureVapidKeys().publicKey;
}

export function subscribeBusinessPush(
  businessId: string,
  sub: { endpoint: string; keys: { p256dh: string; auth: string } }
): { totalDevices: number } {
  const cleanId = businessId.trim();
  const state = getServerState();
  const list = state.pushSubscriptions[cleanId] ?? [];
  const filtered = list.filter((s) => s.endpoint !== sub.endpoint);
  const record: PersistedPushSubscription = {
    endpoint: sub.endpoint,
    keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    createdAt: new Date().toISOString(),
  };
  filtered.push(record);
  state.pushSubscriptions[cleanId] = filtered.slice(-15);
  scheduleStatePersist(true);
  return { totalDevices: state.pushSubscriptions[cleanId].length };
}

export function unsubscribeBusinessPush(businessId: string, endpoint: string): { totalDevices: number } {
  const cleanId = businessId.trim();
  const state = getServerState();
  const list = state.pushSubscriptions[cleanId] ?? [];
  const next = list.filter((s) => s.endpoint !== endpoint);
  state.pushSubscriptions[cleanId] = next;
  scheduleStatePersist(true);
  return { totalDevices: next.length };
}

export interface WebPushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export async function sendPushToBusiness(
  businessId: string,
  payload: WebPushPayload
): Promise<{ sent: number; failed: number }> {
  ensureVapidKeys();
  const cleanId = businessId.trim();
  const state = getServerState();
  const list = state.pushSubscriptions[cleanId] ?? [];
  if (list.length === 0) return { sent: 0, failed: 0 };

  let sent = 0;
  let failed = 0;
  const expiredEndpoints = new Set<string>();
  const jsonPayload = JSON.stringify(payload);

  await Promise.all(
    list.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          jsonPayload,
          { TTL: 3600 }
        );
        sent += 1;
      } catch (err: unknown) {
        failed += 1;
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.add(sub.endpoint);
        }
      }
    })
  );

  if (expiredEndpoints.size > 0) {
    state.pushSubscriptions[cleanId] = list.filter((s) => !expiredEndpoints.has(s.endpoint));
    scheduleStatePersist();
  }

  return { sent, failed };
}
