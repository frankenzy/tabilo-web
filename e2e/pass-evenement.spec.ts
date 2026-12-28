import { expect, request as playwrightRequest, test, type Page } from '@playwright/test';

/**
 * Spec 069 — Pass Événement, de la demande à la première commande.
 * Demande un administrateur de la plateforme sur la base locale (E2E_PLATFORM_EMAIL, E2E_PLATFORM_PASSWORD).
 */
const API = `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3090'}/api/v1/`;
const EMAIL = process.env.E2E_PLATFORM_EMAIL ?? '';
const ADMIN_PASSWORD = process.env.E2E_PLATFORM_PASSWORD ?? '';
const PASSWORD = 'Motdepasse-gerant-1';
const stamp = Date.now();
const NAME = `Mariage ${stamp}`;
const OWNER = `mariage-${stamp}@example.test`;

test.skip(!EMAIL || !ADMIN_PASSWORD, 'Administrateur de la plateforme non fourni.');

let tableUrl: string;

test.beforeAll(async () => {
  const api = await playwrightRequest.newContext({ baseURL: API });
  const registered = await api.post('auth/register', {
    data: { organizationName: NAME, establishmentName: NAME, firstName: 'Awa', lastName: 'Koné', phone: `07${String(stamp).slice(-8)}`, email: OWNER, password: PASSWORD, acceptTerms: true },
  });
  expect(registered.ok()).toBe(true);
  const headers = { Authorization: `Bearer ${((await registered.json()) as { accessToken: string }).accessToken}` };
  const me = (await (await api.get('auth/me', { headers })).json()) as { memberships: { establishment: { id: string } }[] };
  const base = `establishments/${me.memberships[0].establishment.id}`;
  const area = (await (await api.post(`${base}/areas`, { headers, data: { name: 'Jardin' } })).json()) as { id: string };
  await api.post(`${base}/tables`, { headers, data: { areaId: area.id, label: '1', seats: 4 } });
  const qr = (await (await api.get(`${base}/qr-codes`, { headers })).json()) as { url: string }[];
  tableUrl = new URL(qr[0].url).pathname;
});

async function signIn(page: Page, path: string, email: string, password: string) {
  await page.goto(path);
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}

test('CA-069-20 — demander, confirmer, ouvrir, puis annuler', async ({ browser }) => {
  const desktop = () => browser.newContext({ locale: 'fr-FR' });
  const phone = () => browser.newContext({ locale: 'fr-FR', viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });

  const owner = await (await phone()).newPage();
  await signIn(owner, '/login', OWNER, PASSWORD);
  await expect(owner).toHaveURL(/\/app\//);
  await owner.goto('/app/evenement');
  await owner.getByRole('button', { name: 'Prendre le pass Événement 25' }).click();
  const request = owner.getByRole('dialog');
  await expect(request.getByText('Votre essai gratuit s’arrête dès cette demande')).toBeVisible();
  await request.getByRole('button', { name: 'Demander ce pass' }).click();
  await expect(owner.getByText('Paiement attendu', { exact: true })).toBeVisible();
  await expect(owner.getByRole('link', { name: 'Payer sur WhatsApp' })).toBeVisible();
  await expect(owner.getByRole('status').filter({ hasText: 'Les commandes sont fermées' })).toBeVisible();
  expect(await owner.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);

  const guest = await (await phone()).newPage();
  await guest.goto(tableUrl);
  await expect(guest.getByRole('heading', { name: 'Ce service n’est pas ouvert pour le moment.' })).toBeVisible();

  const admin = await (await desktop()).newPage();
  await signIn(admin, '/plateforme/evenements', EMAIL, ADMIN_PASSWORD);
  await admin.getByRole('button', { name: `Confirmer le paiement de ${NAME}` }).click();
  const confirmation = admin.getByRole('dialog');
  await confirmation.getByLabel('Début').fill(new Date().toISOString().slice(0, 16));
  await confirmation.getByRole('button', { name: 'Confirmer le paiement' }).click();
  const row = admin.getByRole('listitem').filter({ hasText: NAME });
  await expect(row.getByText('En cours')).toBeVisible();
  await expect(row.getByText(/reçu \d{4}-\d{4}/)).toBeVisible();

  await guest.getByRole('button', { name: 'Réessayer' }).click();
  await expect(guest.getByRole('heading', { name: 'Ce service n’est pas ouvert pour le moment.' })).toHaveCount(0);
  await expect(guest.getByText(NAME).first()).toBeVisible();
  await owner.reload();
  await expect(owner.getByText(/4[78] h \d{2} restantes/)).toBeVisible();

  await row.getByRole('button', { name: `Annuler le pass de ${NAME}` }).click();
  await admin.getByRole('dialog').getByLabel('Motif').fill('Fête annulée');
  await admin.getByRole('dialog').getByRole('button', { name: 'Annuler le pass' }).click();
  await expect(row.getByText('Annulé', { exact: true })).toBeVisible();
  await owner.reload();
  await expect(owner.getByRole('status').filter({ hasText: 'En pause' })).toBeVisible();
  await expect(owner.getByRole('heading', { name: 'Reprendre un pass' })).toBeVisible();
});

test('CA-069-20 — les deux pass sur la page « Abonnement »', async ({ page }) => {
  await signIn(page, '/login', OWNER, PASSWORD);
  await expect(page).toHaveURL(/\/app\//);
  await page.goto('/app/abonnement');
  await expect(page.getByText('Paiement unique, sans abonnement')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Événement 100' })).toBeVisible();
});
