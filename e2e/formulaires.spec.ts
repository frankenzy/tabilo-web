import { expect, test, type Locator } from '@playwright/test';

/** Spec 068 — formulaires allégés. */
const PHONE = { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true };
const LINE = 'rgb(228, 223, 214)';
const INK = 'rgb(27, 25, 23)';
const LATE = 'rgb(214, 44, 31)';

const outlineOf = (field: Locator) => field.evaluate((element) => getComputedStyle(element).boxShadow);
const heightOf = (target: Locator) => target.evaluate((element) => element.getBoundingClientRect().height);

test('CA-068-01 et 02 — contour pâle au repos, foncé de 2 px dans le champ actif', async ({ page }) => {
  await page.goto('/login');
  const email = page.getByLabel('Adresse e-mail');
  await expect.poll(() => outlineOf(email)).toContain(`${LINE} 0px 0px 0px 1px inset`);
  await email.focus();
  await expect.poll(() => outlineOf(email)).toContain(`${INK} 0px 0px 0px 2px inset`);
});

test('CA-068-03 — un champ incorrect a un contour rouge et son message', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  const email = page.getByLabel('Adresse e-mail');
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect.poll(() => outlineOf(email)).toContain(LATE);
  await expect(email).toHaveAccessibleDescription(/.+/);
});

test.describe('au téléphone', () => {
  test.use(PHONE);

  test('CA-068-04 — champs de 48 px, sans défilement en largeur', async ({ page }) => {
    for (const path of ['/login', '/inscription']) {
      await page.goto(path);
      const fields = page.locator('form input:not([type="checkbox"]):visible');
      await expect(fields.first()).toBeVisible();
      for (const field of await fields.all()) expect(await heightOf(field), path).toBe(48);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(360);
    }
    await page.goto('/login');
    expect(await heightOf(page.getByRole('button', { name: 'Afficher le mot de passe' }))).toBeGreaterThanOrEqual(44);
  });
});

test('CA-068-05 et 06 — l’œil affiche puis masque le mot de passe sans envoyer le formulaire', async ({ page }) => {
  await page.goto('/login');
  const password = page.getByLabel('Mot de passe', { exact: true });
  await password.fill('secret-de-table');
  await expect(password).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Afficher le mot de passe' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await expect(password).toHaveValue('secret-de-table');
  await page.getByRole('button', { name: 'Masquer le mot de passe' }).click();
  await expect(password).toHaveAttribute('type', 'password');
  await expect(page.getByLabel('Adresse e-mail')).toHaveAttribute('aria-invalid', 'false');
});
