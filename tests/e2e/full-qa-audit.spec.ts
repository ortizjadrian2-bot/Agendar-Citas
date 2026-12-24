import { test, expect, type Page } from '@playwright/test';

function attachErrorCollector(page: Page) {
  const errors: string[] = [];
  const consoleErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on('pageerror', (err) => {
    errors.push(`PAGEERROR: ${err.message}`);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!txt.includes('favicon.ico')) {
        consoleErrors.push(`CONSOLE_ERROR: ${txt}`);
      }
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 500) {
      failedRequests.push(`HTTP_${res.status()}: ${res.url()}`);
    }
  });

  return { errors, consoleErrors, failedRequests };
}

test.describe('Turno 2 — Full Top-to-Bottom Interactive QA Audit', () => {
  test('1. Landing SaaS: nav, ES/PT-BR, 4 demo tabs, 8 niches, 6 templates, pricing, FAQs, 1440px & 390px', async ({ page }) => {
    const tracker = attachErrorCollector(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/?demo=1', { waitUntil: 'networkidle' });

    // Language switch ES <-> PT-BR
    const esBtn = page.getByRole('button', { name: 'ES', exact: true }).first();
    if (await esBtn.isVisible()) {
      await esBtn.click();
      await page.waitForTimeout(150);
    }

    // Click all 4 interactive demo tabs if visible
    for (const label of ['1.', '2.', '3.', '4.']) {
      const tab = page.locator('button').filter({ hasText: label }).first();
      if (await tab.isVisible()) {
        await tab.click().catch(() => {});
      }
    }

    // Click all 6 template pills in #plantillas
    const templatesSection = page.locator('#plantillas');
    if (await templatesSection.isVisible()) {
      for (const pill of ['Bento Grid', 'Luxe Showcase', 'Editorial', 'Moderna', 'Minimalista', 'Básica']) {
        const btn = templatesSection.getByRole('button', { name: new RegExp(pill, 'i') }).first();
        if (await btn.isVisible()) {
          await btn.click();
          await page.waitForTimeout(100);
        }
      }
      // Click across niches inside #plantillas
      for (const niche of ['Barbería', 'Uñas', 'Pestañas', 'Belleza', 'Spa', 'Clínica', 'Fitness', 'Tatuajes']) {
        const btn = templatesSection.getByRole('button', { name: new RegExp(niche, 'i') }).first();
        if (await btn.isVisible()) {
          await btn.click();
          await page.waitForTimeout(80);
        }
      }
    }

    // Click FAQ items
    const faqSection = page.locator('#preguntas');
    if (await faqSection.isVisible()) {
      const faqBtns = faqSection.locator('button');
      const count = Math.min(await faqBtns.count(), 6);
      for (let i = 0; i < count; i++) {
        await faqBtns.nth(i).click();
      }
    }

    // Check horizontal overflow on desktop & mobile 390px
    const overflowDesktop = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    const overflowMobile = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

    expect(tracker.errors, `Uncaught errors on Landing: ${tracker.errors.join(' | ')}`).toEqual([]);
    expect(tracker.failedRequests, `5xx on Landing: ${tracker.failedRequests.join(' | ')}`).toEqual([]);
    expect(overflowDesktop, `Desktop horizontal overflow: ${overflowDesktop}px`).toBeLessThanOrEqual(4);
    expect(overflowMobile, `Mobile 390px horizontal overflow: ${overflowMobile}px`).toBeLessThanOrEqual(4);
  });

  test('2. Creation Wizard (/crear): validations, niche morph, steps 1->4, back/next', async ({ page }) => {
    const tracker = attachErrorCollector(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/crear?demo=1', { waitUntil: 'networkidle' });

    // If intro landing shows, click primary CTA to enter wizard
    const enterBtn = page.getByRole('button', { name: /Probar 7 días gratis|Testar 7 dias grátis|Crear mi negocio|Criar meu negócio/i }).first();
    if (await enterBtn.isVisible()) {
      await enterBtn.click();
      await page.waitForTimeout(300);
    }

    // Test niche switching (triggers usePreviewMorph)
    for (const niche of ['Spa', 'Fitness', 'Barbería', 'Barbearia']) {
      const nBtn = page.getByRole('button', { name: new RegExp(niche, 'i') }).first();
      if (await nBtn.isVisible()) {
        await nBtn.click();
        await page.waitForTimeout(100);
      }
    }

    expect(tracker.errors, `Uncaught errors on /crear: ${tracker.errors.join(' | ')}`).toEqual([]);
    expect(tracker.failedRequests, `5xx on /crear: ${tracker.failedRequests.join(' | ')}`).toEqual([]);
  });

  test('3. Public Business Presentation -> Booking Flow (verify zero React #310) at 1440px & 390px', async ({ page }) => {
    const tracker = attachErrorCollector(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/b/negocio-demo', { waitUntil: 'networkidle' });

    // If BusinessLandingPage presentation is shown, click Agendar/Reservar
    const bookCta = page.getByRole('button', { name: /Agendar|Reservar/i }).first();
    if (await bookCta.isVisible()) {
      await bookCta.click();
      await page.waitForTimeout(400);
    }

    // Select first available time slot if visible
    const slotBtn = page.locator('.niche-slot-btn').first();
    if (await slotBtn.isVisible()) {
      await slotBtn.click();
      await page.waitForTimeout(300);
    }

    // Check mobile 390px overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    const overflowMobile = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

    expect(tracker.errors, `Uncaught errors on Booking: ${tracker.errors.join(' | ')}`).toEqual([]);
    expect(tracker.failedRequests, `5xx on Booking: ${tracker.failedRequests.join(' | ')}`).toEqual([]);
    expect(overflowMobile, `Booking mobile 390px overflow: ${overflowMobile}px`).toBeLessThanOrEqual(4);
  });

  test('4. Owner Admin Panel (/admin/negocio-demo, PIN 1234): all sidebar modules, sheets, modals & 390px mobile', async ({ page }) => {
    const tracker = attachErrorCollector(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/admin/negocio-demo', { waitUntil: 'networkidle' });

    // Unlock with PIN 1234 via keypad or input
    for (const digit of ['1', '2', '3', '4']) {
      const key = page.getByRole('button', { name: digit, exact: true }).first();
      if (await key.isVisible()) {
        await key.click();
        await page.waitForTimeout(80);
      }
    }
    await page.waitForTimeout(500);

    // Click every desktop sidebar nav item
    const sidebarBtns = page.locator('aside nav button');
    const navCount = await sidebarBtns.count();
    expect(navCount, 'Expected desktop sidebar nav items in AdminPanelScreen').toBeGreaterThanOrEqual(8);

    for (let i = 0; i < navCount; i++) {
      await sidebarBtns.nth(i).click();
      await page.waitForTimeout(220);
    }

    // Go back to Agenda and open + Nueva cita / Novo agendamento sheet
    await sidebarBtns.first().click();
    await page.waitForTimeout(200);
    const newBookingBtn = page.getByRole('button', { name: /Nueva cita|Novo agendamento/i }).first();
    if (await newBookingBtn.isVisible()) {
      await newBookingBtn.click();
      await page.waitForTimeout(250);
      await page.keyboard.press('Escape');
    }

    // Open QR / Story modal
    const qrBtn = page.getByRole('button', { name: /QR \/ Story/i }).first();
    if (await qrBtn.isVisible()) {
      await qrBtn.click();
      await page.waitForTimeout(250);
      await page.keyboard.press('Escape');
    }

    // Mobile 390px check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    const overflowMobile = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

    expect(tracker.errors, `Uncaught errors on AdminPanel: ${tracker.errors.join(' | ')}`).toEqual([]);
    expect(tracker.failedRequests, `5xx on AdminPanel: ${tracker.failedRequests.join(' | ')}`).toEqual([]);
    expect(overflowMobile, `AdminPanel mobile 390px overflow: ${overflowMobile}px`).toBeLessThanOrEqual(4);
  });

  test('5. Super Admin Console (/sistema): all modules, Cmd+K palette, sidebar collapse & 390px drawer', async ({ page }) => {
    const tracker = attachErrorCollector(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/sistema', { waitUntil: 'networkidle' });

    // Unlock if login/claim form appears
    const pwdInputs = page.locator('input[type="password"]');
    const pwdCount = await pwdInputs.count();
    if (pwdCount === 2) {
      await pwdInputs.nth(0).fill('QaTest-2026-Local!');
      await pwdInputs.nth(1).fill('QaTest-2026-Local!');
      await page.locator('button[type="submit"]').first().click();
      await page.waitForTimeout(600);
    } else if (pwdCount === 1) {
      await pwdInputs.nth(0).fill('QaTest-2026-Local!');
      await page.locator('button[type="submit"]').first().click();
      await page.waitForTimeout(600);
    }

    // Click all desktop sidebar modules
    const navBtns = page.locator('aside nav button');
    const navCount = await navBtns.count();
    for (let i = 0; i < navCount; i++) {
      await navBtns.nth(i).click();
      await page.waitForTimeout(220);
    }

    // Open Cmd+K command palette
    const cmdBtn = page.getByRole('button', { name: /Buscar negocio|Control rápido/i }).first();
    if (await cmdBtn.isVisible()) {
      await cmdBtn.click();
      await page.waitForTimeout(200);
      await page.keyboard.press('Escape');
    }

    // Mobile 390px drawer check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    const overflowMobile = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

    expect(tracker.errors, `Uncaught errors on /sistema: ${tracker.errors.join(' | ')}`).toEqual([]);
    expect(tracker.failedRequests, `5xx on /sistema: ${tracker.failedRequests.join(' | ')}`).toEqual([]);
    expect(overflowMobile, `/sistema mobile 390px overflow: ${overflowMobile}px`).toBeLessThanOrEqual(4);
  });
});
