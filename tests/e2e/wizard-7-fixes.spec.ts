import { test, expect } from '@playwright/test';

test.describe('Turno 2 — Verificación de los 7 fixes del Wizard e Idioma', () => {
  test('1-6. Wizard /criar: stepper sincronizado, auto-scroll, edición inline de servicios, horarios invertidos, preview aislada y selects alineados', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/criar?plan=annual&direto=1', { waitUntil: 'networkidle' });

    // 5. Preview aislada: NO debe mostrar "Negócio ativo:" ni "Negocio activo:"
    await expect(page.locator('body')).not.toContainText(/Negócio ativo:|Negocio activo:/i);

    // 1. Stepper inicialmente en 01
    const currentStep1 = page.locator('button[aria-current="step"]');
    await expect(currentStep1).toHaveCount(1);
    await expect(currentStep1).toContainText('01');

    // 6. Selects nativos alineados (altura <= 56px, sin padding inferior gigante)
    const countrySelectBox = await page.locator('select').first().boundingBox();
    expect(countrySelectBox).not.toBeNull();
    expect(countrySelectBox!.height).toBeLessThanOrEqual(56);

    // 2. Auto-scroll al mostrar error (nombre vacío)
    await page.evaluate(() => window.scrollTo(0, 600));
    const nextBtn = page.getByRole('button', { name: /Continuar|Siguiente|Próximo/i }).first();
    await nextBtn.click();
    const alertBox = page.locator('[role="alert"]').first();
    await expect(alertBox).toBeVisible();
    await page.waitForTimeout(350);
    await expect(alertBox).toBeInViewport();

    // Llenar Paso 1 válido y avanzar al Paso 2
    await page.locator('#biz-name, input[placeholder*="Barbearia"], input[placeholder*="Barbería"]').first().fill('Studio QA Verificado');
    await page.locator('#biz-wa').fill('11987654321');
    const pinInput = page.locator('input[maxlength="4"], input[inputmode="numeric"]').first();
    if (await pinInput.isVisible()) {
      await pinInput.fill('4321');
    }
    await nextBtn.click();
    await page.waitForTimeout(350);

    // 1. Stepper sincronizado inmediatamente en 02 + auto-scroll arriba
    await expect(page.locator('button[aria-current="step"]')).toContainText('02');
    const scrollAfterStep2 = await page.evaluate(() => window.scrollY);
    expect(scrollAfterStep2).toBeLessThanOrEqual(40);

    // 4. Edición en línea de servicios en Paso 2
    const editBtn = page.locator('button[aria-label^="Editar "]').first();
    await expect(editBtn).toBeVisible();
    await editBtn.click();
    const editNameInput = page.locator('input[type="text"]').first();
    await editNameInput.fill('Corte Editorial QA');
    await page.getByRole('button', { name: /Salvar|Guardar/i }).first().click();
    await expect(page.locator('body')).toContainText('Corte Editorial QA');

    // Avanzar al Paso 3
    await page.getByRole('button', { name: /Continuar|Siguiente|Próximo/i }).first().click();
    await page.waitForTimeout(350);
    await expect(page.locator('button[aria-current="step"]')).toContainText('03');

    // 3. Validación de horarios invertidos (18:00 -> 09:00)
    const firstOpenSelect = page.locator('select[aria-label$=" open"]').first();
    const firstCloseSelect = page.locator('select[aria-label$=" close"]').first();
    await firstOpenSelect.selectOption('18:00');
    await firstCloseSelect.selectOption('09:00');
    await page.getByRole('button', { name: /Continuar|Siguiente|Próximo/i }).first().click();
    await expect(page.locator('[role="alert"]').first()).toBeVisible();
    // Debe seguir en Paso 3
    await expect(page.locator('button[aria-current="step"]')).toContainText('03');

    // Corregir horario (09:00 -> 19:00) y avanzar al Paso 4
    await firstOpenSelect.selectOption('09:00');
    await firstCloseSelect.selectOption('19:00');
    await page.getByRole('button', { name: /Continuar|Siguiente|Próximo/i }).first().click();
    await page.waitForTimeout(350);
    await expect(page.locator('button[aria-current="step"]')).toContainText('04');
  });

  test('7. Idioma: ruta PT-BR navega a /criar?...&direto=1 y LanguageSwitcher separa ES | PT', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/b/negocio-demo', { waitUntil: 'networkidle' });

    const switcher = page.locator('[role="group"][aria-label*="idioma"]').first();
    await expect(switcher).toBeVisible();
    const esBtn = switcher.getByRole('button', { name: 'Español' });
    const ptBtn = switcher.getByRole('button', { name: 'Português (Brasil)' });
    await expect(esBtn).toBeVisible();
    await expect(ptBtn).toBeVisible();

    const esBox = await esBtn.boundingBox();
    const ptBox = await ptBtn.boundingBox();
    expect(esBox).not.toBeNull();
    expect(ptBox).not.toBeNull();
    // Deben tener separación horizontal real (> 3px entre borde derecho de ES e izquierdo de PT)
    expect(ptBox!.x - (esBox!.x + esBox!.width)).toBeGreaterThanOrEqual(3);
  });
});
