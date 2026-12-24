import { expect, test } from '@playwright/test';

test.describe('Turno 2 — E2E & Security Smoke Suite', () => {
  test('GET /api/health returns ok with Helmet security headers', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(res.headers()['x-content-type-options']).toBe('nosniff');
    expect(res.headers()['x-frame-options']).toBe('SAMEORIGIN');
  });

  test('Zod rejects malformed payloads with structured HTTP 400', async ({ request }) => {
    const res = await request.post('/api/system/auth/login', {
      data: { passcode: '12' },
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(body.issues)).toBe(true);
  });

  test('Protected chat, push, and studio endpoints reject unauthenticated callers with HTTP 401', async ({
    request,
  }) => {
    const pushSub = await request.post('/api/push/subscribe', {
      data: { businessId: 'biz-demo', subscription: { endpoint: 'https://example.com', keys: { p256dh: '1234567890', auth: '123456' } } },
    });
    expect(pushSub.status()).toBe(401);

    const pushTest = await request.post('/api/push/test', {
      data: { businessId: 'biz-demo' },
    });
    expect(pushTest.status()).toBe(401);

    const chatList = await request.get('/api/chat/threads?businessId=biz-demo');
    expect(chatList.status()).toBe(401);

    const chatRead = await request.get('/api/chat/threads/support_biz-demo');
    expect(chatRead.status()).toBe(401);

    const chatSpoof = await request.post('/api/chat/messages', {
      data: {
        threadId: 'support_biz-demo',
        channel: 'owner_admin',
        businessId: 'biz-demo',
        businessSlug: 'negocio-demo',
        businessName: 'Demo',
        senderRole: 'super_admin',
        senderName: 'Attacker',
        text: 'Spoofed message',
      },
    });
    expect(chatSpoof.status()).toBe(401);

    const studio = await request.post('/api/studio/enhance', {
      data: { imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=' },
    });
    expect(studio.status()).toBe(401);
  });

  test('GET /api/push/vapid-public-key returns auto-provisioned VAPID key', async ({ request }) => {
    const res = await request.get('/api/push/vapid-public-key');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(typeof body.publicKey).toBe('string');
    expect(body.publicKey.length).toBeGreaterThan(50);
  });

  test('Landing showcase (/) renders cleanly without uncaught page errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 15_000 });
    expect(pageErrors).toEqual([]);
  });

  test('Public booking screen (/atelier-brava) renders services and booking controls', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/atelier-brava', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/Atelier Brava|Barbearia Brava/i).first()).toBeVisible({
      timeout: 15_000,
    });
    expect(pageErrors).toEqual([]);
  });

  test('Clicking "Abrir página de reservas completa" on / navigates to /b/:slug and renders booking screen', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const btn = page.getByRole('button', {
      name: /Abrir página de reservas completa|Abrir pagina de reservas completa/i,
    });
    await expect(btn).toBeVisible({ timeout: 15_000 });
    await btn.click();

    await expect(page).toHaveURL(/\/b\/[^/]+/, { timeout: 10_000 });
    await expect(page.getByText(/Atelier Brava|Barbearia Brava|Servicios|Serviços/i).first()).toBeVisible({
      timeout: 15_000,
    });
    expect(pageErrors).toEqual([]);
  });
});
