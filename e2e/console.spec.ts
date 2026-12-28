import { expect, request as playwrightRequest, test, type APIRequestContext, type Page } from '@playwright/test';

/**
 * Spec 065 — console de la plateforme.
 * Demande un administrateur de la plateforme sur la base locale (E2E_PLATFORM_EMAIL, E2E_PLATFORM_PASSWORD).
 */
const API = `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3090'}/api/v1/`;
const EMAIL = process.env.E2E_PLATFORM_EMAIL ?? '';
const ADMIN_PASSWORD = process.env.E2E_PLATFORM_PASSWORD ?? '';
const stamp = Date.now();
const NAME = `Console ${stamp}`;
const OWNER_PHONE = `07${String(stamp).slice(-8)}`;
const OWNER = `console-${stamp}@example.test`;
const PHONE = { width: 360, height: 780 };
const money = (text: string) => new RegExp(text.replace(/ /g, '[\\s\\u00a0\\u202f]'));

let api: APIRequestContext;
let ownerAuth: Record<string, string>;
let tenantId: string;
let phone: Page;

interface Detail {
  accountState: string;
  manuallySuspended: boolean;
  plan: string;
  paidUntil: string;
  payments: { id: string; number: string }[];
}

test.skip(!EMAIL || !ADMIN_PASSWORD, 'Administrateur de la plateforme non fourni.');

const detail = async () => (await (await api.get(`platform/tenants/${tenantId}`)).json()) as Detail;
const account = `/plateforme/comptes/`;
const dateFr = (iso: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));

async function open(path: string) {
  await phone.goto(`/plateforme${path}`);
  await expect(phone.getByRole('heading', { level: 1 })).toBeAttached();
  await expect(phone.getByRole('status').filter({ hasText: 'Chargement…' })).toHaveCount(0);
}

const openAccount = () => open(`/comptes/${tenantId}`);

test.beforeAll(async ({ browser }) => {
  api = await playwrightRequest.newContext({ baseURL: API });
  const registered = await api.post('auth/register', {
    data: { organizationName: NAME, establishmentName: NAME, firstName: 'Awa', lastName: 'Koné', phone: OWNER_PHONE, email: OWNER, password: 'Motdepasse-gerant-1', acceptTerms: true },
  });
  expect(registered.ok()).toBe(true);
  ownerAuth = { Authorization: `Bearer ${((await registered.json()) as { accessToken: string }).accessToken}` };
  const me = (await (await api.get('auth/me', { headers: ownerAuth })).json()) as { memberships: { establishment: { id: string } }[] };
  const base = `establishments/${me.memberships[0].establishment.id}`;
  const area = (await (await api.post(`${base}/areas`, { headers: ownerAuth, data: { name: 'Salle' } })).json()) as { id: string };
  for (let label = 1; label <= 16; label += 1) await api.post(`${base}/tables`, { headers: ownerAuth, data: { areaId: area.id, label: String(label), seats: 4 } });

  phone = await (await browser.newContext({ viewport: PHONE, isMobile: true, hasTouch: true, locale: 'fr-FR' })).newPage();
  await phone.goto('/plateforme');
  await phone.getByLabel('Adresse e-mail').fill(EMAIL);
  await phone.getByLabel('Mot de passe', { exact: true }).fill(ADMIN_PASSWORD);
  await phone.getByRole('button', { name: 'Se connecter' }).click();
  await expect(phone.getByRole('navigation', { name: 'Console' }).last()).toBeVisible();
  api = await playwrightRequest.newContext({ baseURL: API, storageState: await phone.context().storageState() });
  const found = (await (await api.get('platform/tenants', { params: { q: NAME } })).json()) as { id: string }[];
  expect(found).toHaveLength(1);
  tenantId = found[0].id;
});

test.afterEach(() => phone.unrouteAll({ behavior: 'wait' }));

test('CA-065-01 — les cinq pages et « Sortir » en deux touchers au plus', async () => {
  const bar = phone.getByRole('navigation', { name: 'Console' });
  await open('');
  for (const [name, title] of [['Clients', 'Clients'], ['Finance', 'Finance'], ['Accueil', 'Tableau de bord']]) {
    await expect(bar.getByRole('link', { name })).toBeInViewport({ ratio: 1 });
    await bar.getByRole('link', { name }).tap();
    await expect(phone.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(bar.getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
  }
  const sheet = phone.getByRole('dialog', { name: 'Plus' });
  for (const name of ['Forfaits', 'Parrainage']) {
    await bar.getByRole('button', { name: 'Plus' }).tap();
    await sheet.getByRole('link', { name }).tap();
    await expect(phone.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(sheet).toHaveCount(0);
  }
  await bar.getByRole('button', { name: 'Plus' }).tap();
  await expect(sheet.getByRole('button', { name: 'Sortir' })).toBeInViewport({ ratio: 1 });
});

test('CA-065-02 — rien hors de l’écran, 44 px au doigt', async () => {
  test.setTimeout(90_000);
  const paths = [
    '', '/comptes', `/comptes/${tenantId}`, '/forfaits',
    ...['', '?onglet=depenses', '?onglet=encaissements', '?onglet=tresorerie', '?onglet=a-encaisser'].map((tab) => `/finance${tab}`),
    ...['', '?onglet=restaurants', '?onglet=versements', '?onglet=reglages'].map((tab) => `/parrainage${tab}`),
  ];
  const faults: string[] = [];
  for (const path of paths) {
    await open(path);
    for (const width of [1440, 820, 360]) {
      await phone.setViewportSize({ width, height: 780 });
      const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (overflow > 0) faults.push(`${path} déborde de ${overflow} px à ${width}`);
    }
    const small = await phone.evaluate(() =>
      [...document.querySelectorAll('main button, main a, main select, main input, nav a, nav button')]
        .filter((element) => element.getClientRects().length > 0 && element.getBoundingClientRect().height < 43.5)
        .map((element) => `${element.getAttribute('aria-label') ?? element.textContent?.slice(0, 30)} ${Math.round(element.getBoundingClientRect().height)}px`),
    );
    faults.push(...new Set(small.map((fault) => `${path} ${fault}`)));
  }
  expect(faults).toEqual([]);
});

test('CA-065-02 — finance : 99 999 999 F CFA entier', async () => {
  await phone.route('**/finance/overview*', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    Object.assign(body, { resultMinor: -99_999_999, spentMinor: 99_999_999, treasuryMinor: 99_999_999 });
    Object.assign(body.collected, { totalMinor: 99_999_999 });
    await route.fulfill({ response, json: body });
  });
  await phone.route('**/finance/treasury*', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    for (const row of body.accounts) row.balanceMinor = 99_999_999;
    await route.fulfill({ response, json: body });
  });
  for (const [path, count] of [['/finance', 4], ['/finance?onglet=tresorerie', 5]] as const) {
    await open(path);
    const amounts = phone.locator('main').getByText(money('^[+−-]?99 999 999 F CFA$'));
    await expect.poll(() => amounts.count()).toBeGreaterThanOrEqual(count);
    for (const amount of await amounts.all()) {
      const fits = await amount.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const box = range.getBoundingClientRect();
        const card = element.closest('section, li, button')!.getBoundingClientRect();
        return range.getClientRects().length === 1 && box.right <= card.right && box.left >= card.left;
      });
      expect(fits).toBe(true);
    }
  }
});

test('CA-065-03, 07 — relancer sans défiler, encaisser avec la formule et le montant', async () => {
  await open('');
  const todo = phone.locator('section', { has: phone.getByRole('heading', { name: 'À traiter' }) });
  await expect(todo).toBeVisible();
  expect((await todo.getByRole('listitem').first().boundingBox())!.y).toBeLessThanOrEqual(420);
  await todo.getByRole('button', { name: /^Voir les/ }).click();
  const line = todo.getByRole('listitem').filter({ hasText: NAME });
  await expect(line).toContainText(money('35 000 F CFA'));
  await expect(line.getByRole('link', { name: `Écrire à ${NAME} sur WhatsApp` })).toHaveAttribute('href', new RegExp(`^https://wa\\.me/225${OWNER_PHONE}\\?text=`));
  await line.getByRole('link', { name: `Encaisser ${NAME}` }).click();
  await expect(phone).toHaveURL(new RegExp(`${account}${tenantId}#paiement$`));
  await expect(phone.getByRole('heading', { name: 'Enregistrer un paiement' })).toBeInViewport();
  await expect(phone.getByLabel('Montant reçu (F CFA)')).toHaveValue('35000');
  await expect(phone.getByLabel('Formule payée')).toHaveValue('pro');
});

test('CA-065-08 — les versements à valider tiennent sur une ligne qui ouvre leur onglet', async () => {
  await phone.route('**/platform/dashboard', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), payoutsToApprove: { count: 2, netMinor: 10_000, month: '2026-11' } } });
  });
  await open('');
  const line = phone.getByRole('link', { name: /2 versements de parrainage à valider/ });
  await expect(line).toHaveText(money('10 000 F CFA'));
  await line.click();
  await expect(phone.getByRole('combobox', { name: 'Parrainage' })).toHaveValue('versements');
  await expect(phone.getByText('Novembre 2026')).toBeVisible();
});

test('CA-065-09 — chercher depuis l’accueil, par nom, téléphone et e-mail', async () => {
  const spaced = OWNER_PHONE.match(/../g)!.join(' ');
  for (const q of [NAME, OWNER_PHONE, `+225 ${spaced}`, OWNER]) {
    await open('');
    await phone.getByRole('searchbox', { name: 'Rechercher un client' }).fill(q);
    await phone.getByRole('button', { name: 'Chercher' }).click();
    const results = phone.getByRole('list', { name: 'Comptes clients' }).getByRole('listitem');
    await expect(results, q).toHaveCount(1);
    await expect(results).toContainText(NAME);
  }
  const refused = await (await playwrightRequest.newContext({ baseURL: API })).get('platform/tenants', { params: { q: OWNER_PHONE }, headers: ownerAuth });
  expect(refused.status()).toBe(404);
});

test('CA-065-10 — le retour d’une fiche garde le filtre et la recherche', async () => {
  await open('/comptes');
  await phone.getByRole('combobox', { name: 'État' }).selectOption({ label: 'Essai' });
  await phone.getByRole('searchbox', { name: 'Rechercher un client' }).pressSequentially(NAME, { delay: 15 });
  await expect(phone.getByRole('searchbox', { name: 'Rechercher un client' })).toHaveValue(NAME);
  const results = phone.getByRole('list', { name: 'Comptes clients' }).getByRole('link');
  for (const back of [() => phone.goBack(), () => phone.getByRole('main').getByRole('link', { name: 'Clients' }).click()]) {
    await expect(results).toHaveCount(1);
    await results.click();
    await expect(phone.getByRole('heading', { level: 1, name: NAME })).toBeVisible();
    await back();
    await expect(phone.getByRole('searchbox', { name: 'Rechercher un client' })).toHaveValue(NAME);
    await expect(phone.getByRole('combobox', { name: 'État' })).toHaveValue('trial');
  }
  await phone.getByRole('navigation', { name: 'Console' }).getByRole('link', { name: 'Clients' }).click();
  await expect(phone.getByRole('searchbox', { name: 'Rechercher un client' })).toHaveValue('');
  await expect(phone.getByRole('combobox', { name: 'État' })).toHaveValue('all');
});

test('CA-065-13 — changer la formule annonce le dépassement et les modules perdus', async () => {
  await openAccount();
  await phone.getByLabel('Formule', { exact: true }).selectOption('essentiel');
  await phone.getByRole('button', { name: 'Changer', exact: true }).click();
  const dialog = phone.getByRole('dialog', { name: `Passer ${NAME} en Essentiel` });
  await expect(dialog).toContainText('16 tables dans un établissement, 15 permis');
  await expect(dialog).toContainText('Il perd :');
  expect((await detail()).plan).toBe('pro');
  await dialog.getByRole('button', { name: 'Changer la formule' }).click();
  await expect(phone.getByText('Formule Essentiel').first()).toBeVisible();
  await expect.poll(async () => (await detail()).plan).toBe('essentiel');
});

test('CA-065-11 — suspendre : la conséquence, un motif, puis l’envoi', async () => {
  await openAccount();
  const button = phone.getByRole('button', { name: 'Suspendre' });
  await button.click();
  const dialog = phone.getByRole('dialog', { name: `Suspendre ${NAME}` });
  await expect(dialog).toContainText('Ses clients ne peuvent plus commander');
  await expect(dialog).toContainText('Aucune donnée n’est effacée.');
  await expect(dialog.getByLabel('Motif')).toBeFocused();
  await phone.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(button).toBeFocused();

  await button.click();
  await dialog.getByRole('button', { name: 'Suspendre' }).click();
  await expect(dialog.getByRole('alert')).toContainText('motif');
  expect((await detail()).manuallySuspended).toBe(false);

  await dialog.getByLabel('Motif').fill('Demande du client');
  await phone.route('**/suspend', (route) => route.abort());
  await dialog.getByRole('button', { name: 'Suspendre' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.getByLabel('Motif')).toHaveValue('Demande du client');
  await phone.unrouteAll({ behavior: 'wait' });
  await dialog.getByRole('button', { name: 'Suspendre' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(phone.getByText('Suspendu par l’éditeur')).toBeVisible();
  expect((await detail()).manuallySuspended).toBe(true);

  await phone.getByRole('button', { name: 'Réactiver' }).click();
  await phone.getByRole('dialog').getByLabel('Motif').fill('Fin de la pause');
  await phone.getByRole('dialog').getByRole('button', { name: 'Réactiver' }).click();
  await expect(phone.getByRole('button', { name: 'Suspendre' })).toBeVisible();
});

test('CA-065-09, 12 — annuler un paiement applique l’échéance annoncée', async () => {
  let browserDialogs = 0;
  phone.on('dialog', (dialog) => {
    browserDialogs += 1;
    void dialog.dismiss();
  });
  const paid = await api.post(`platform/tenants/${tenantId}/payments`, { data: { listAmountMinor: 35_000, method: 'wave', months: 1, plan: 'pro' } });
  expect(paid.ok()).toBe(true);
  const { number } = (await paid.json()) as { number: string };
  await open(`/comptes?q=${number}`);
  await expect(phone.getByRole('list', { name: 'Comptes clients' }).getByRole('listitem')).toHaveText(new RegExp(NAME));

  await openAccount();
  await phone.getByRole('button', { name: `Annuler le reçu ${number}` }).click();
  const dialog = phone.getByRole('dialog', { name: `Annuler le reçu ${number}` });
  await expect(dialog).toContainText(money('35 000 F CFA'));
  const announced = /passe du .+ au (.+)\./.exec((await dialog.getByText(/^L’échéance passe/).textContent())!)![1];
  await dialog.getByLabel('Motif').fill('Saisi par erreur');
  await dialog.getByRole('button', { name: 'Annuler le paiement' }).click();
  await expect(phone.getByText('Annulé', { exact: true })).toBeVisible();
  expect(dateFr((await detail()).paidUntil)).toBe(announced);
  expect(browserDialogs).toBe(0);
});

test('R14 — fermer un compte demande de recopier son nom', async () => {
  await openAccount();
  await phone.getByRole('button', { name: 'Fermer le compte' }).click();
  const dialog = phone.getByRole('dialog', { name: `Fermer ${NAME}` });
  await dialog.getByLabel('Motif').fill('Le restaurant ferme');
  await expect(dialog.getByRole('button', { name: 'Fermer le compte' })).toBeDisabled();
  await dialog.getByLabel(/^Recopiez le nom/).fill(NAME);
  await expect(dialog.getByRole('button', { name: 'Fermer le compte' })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Retour' }).click();
  await expect(dialog).toHaveCount(0);
});

test('CA-065-14 — l’accueil et la fiche ne montrent jamais un code d’action', async () => {
  for (const path of ['', `/comptes/${tenantId}`]) {
    await open(path);
    await expect(phone.getByText('Paiement annulé').first()).toBeVisible();
    await expect(phone.getByText(/^(platform|finance|referral)\.[a-z_.]+$/)).toHaveCount(0);
  }
});

test('CA-065-15 — un rechargement qui échoue garde les données', async () => {
  const source: Record<string, RegExp> = { '': /dashboard/, '/finance': /overview/, '/forfaits': /plans/, '/parrainage?onglet=reglages': /settings/ };
  const shown: Record<string, string> = { '': 'À traiter', [`/comptes?q=${stamp}`]: NAME, [`/comptes/${tenantId}`]: 'Abonnement', '/finance': 'Encaissé', '/forfaits': 'Essentiel', '/parrainage?onglet=reglages': 'Durée (mois)' };
  await Promise.all(
    Object.entries(shown).map(async ([path, text]) => {
      const page = await phone.context().newPage();
      await page.goto(`/plateforme${path}`);
      await expect(page.locator('main').getByText(text).filter({ visible: true }).first()).toBeVisible();
      const failed: string[] = [];
      await page.route(`${API}**`, (route) => {
        failed.push(route.request().url());
        return route.abort();
      });
      await page.clock.install({ time: Date.now() + 10 * 60_000 });
      await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
      await page.clock.runFor(20_000);
      await expect.poll(() => failed.filter((url) => (source[path] ?? /tenants/).test(url)).length, { message: `${path} : rechargement non tenté` }).toBeGreaterThan(0);
      await page.clock.runFor(20_000);
      await expect(page.locator('main').getByText(text).filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByRole('button', { name: 'Réessayer' })).toHaveCount(0);
      await page.close();
    }),
  );
});
