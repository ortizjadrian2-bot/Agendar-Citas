function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export interface PushAuthContext {
  businessPin?: string;
  systemToken?: string | null;
}

function buildPushAuthHeaders(businessId: string, auth?: PushAuthContext): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Business-Id': businessId,
  };
  if (auth?.businessPin) {
    headers['X-Business-Pin'] = auth.businessPin;
  }
  if (auth?.systemToken) {
    headers.Authorization = `Bearer ${auth.systemToken}`;
  }
  return headers;
}

export async function subscribeDeviceToBusinessPush(
  businessId: string,
  auth?: PushAuthContext
): Promise<{ ok: boolean; error?: string; totalDevices?: number }> {
  if (!isWebPushSupported()) {
    return { ok: false, error: 'Este navegador no soporta Web Push en segundo plano.' };
  }

  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    return { ok: false, error: 'Permiso de notificaciones denegado en el navegador.' };
  }

  const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;

  const keyRes = await fetch('/api/push/vapid-public-key');
  if (!keyRes.ok) {
    return { ok: false, error: 'No se pudo obtener la llave VAPID del servidor.' };
  }
  const { publicKey } = (await keyRes.json()) as { publicKey: string };

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  const jsonSub = sub.toJSON();
  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: buildPushAuthHeaders(businessId, auth),
    body: JSON.stringify({
      businessId,
      subscription: {
        endpoint: jsonSub.endpoint,
        keys: jsonSub.keys,
      },
    }),
  });
  if (!res.ok) {
    return { ok: false, error: 'No se pudo registrar este dispositivo en el servidor.' };
  }
  const data = (await res.json()) as { totalDevices?: number };
  return { ok: true, totalDevices: data.totalDevices };
}

export async function unsubscribeDeviceFromBusinessPush(
  businessId: string,
  auth?: PushAuthContext
): Promise<void> {
  if (!isWebPushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe().catch(() => {});
  await fetch('/api/push/unsubscribe', {
    method: 'POST',
    headers: buildPushAuthHeaders(businessId, auth),
    body: JSON.stringify({ businessId, endpoint }),
  }).catch(() => {});
}

export async function triggerServerTestPush(
  businessId: string,
  businessName: string,
  isPt: boolean,
  auth?: PushAuthContext
): Promise<{ ok: boolean; sent?: number }> {
  const res = await fetch('/api/push/test', {
    method: 'POST',
    headers: buildPushAuthHeaders(businessId, auth),
    body: JSON.stringify({
      businessId,
      title: isPt ? `Turno · ${businessName}` : `Turno · ${businessName}`,
      body: isPt
        ? 'Notificação Push em segundo plano ativa! Você será avisado mesmo com o app fechado.'
        : '¡Notificación Push en segundo plano activa! Te avisaremos incluso con la app cerrada.',
    }),
  });
  if (!res.ok) return { ok: false };
  const data = (await res.json()) as { sent?: number };
  return { ok: true, sent: data.sent };
}
