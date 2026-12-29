import { expect, request as playwrightRequest, test, type APIRequestContext, type Browser, type Locator, type Page } from '@playwright/test';
import { uniquePhone } from './unique-phone';

/** Spec 064 — pages de gestion : Tables, Menus, Paramètres, Rapport, Employés, Historique, Journal. */
const API = `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3090'}/api/v1/`;
const stamp = Date.now();
const PASSWORD = 'Motdepasse-gerant-1';
const CHOSEN = 'Motdepasse-choisi-2';
const OWNER = `gestion-${stamp}@example.test`;
const PHONE = { width: 360, height: 780 };
const PAGES = ['tables', 'carte', 'parametres', 'statistiques', 'equipe', 'demandes', 'journal'];
const money = (text: string) => new RegExp(text.replace(/ /g, '[\\s\\u00a0\\u202f]'));

interface Named {
  id: string;
  key: string;
  name: string;
}

let api: APIRequestContext;
let base: string;
let auth: Record<string, string>;
let garba: string;
let code: string;
let phone: Page;

async function call<T>(method: 'get' | 'post' | 'patch', path: string, headers: Record<string, string> = {}, data?: object): Promise<T> {
  const response = await api[method](path, { headers, data });
  expect(response.ok(), `${method} ${path} : ${response.status()} ${await response.text()}`).toBe(true);
  return (await response.json()) as T;
}

async function signIn(browser: Browser, email: string, password: string): Promise<Page> {
  const page = await (await browser.newContext({ viewport: PHONE, isMobile: true, hasTouch: true, locale: 'fr-FR' })).newPage();
  await page.goto('/login');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/app\//);
  return page;
}

async function addMember(roleId: string, name: string): Promise<string> {
  const email = `${name.toLowerCase()}-${stamp}@example.test`;
  await call('post', `${base}/staff`, auth, { email, firstName: name, lastName: 'Test', roleId, password: PASSWORD });
  const { accessToken } = await call<{ accessToken: string }>('post', 'auth/login', {}, { email, password: PASSWORD });
  await call('post', 'auth/change-password', { Authorization: `Bearer ${accessToken}` }, { currentPassword: PASSWORD, newPassword: CHOSEN });
  return email;
}

async function open(page: Page, path: string) {
  await page.goto(`/app/${path}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
  await expect(page.getByRole('status').filter({ hasText: 'Chargement…' })).toHaveCount(0);
}

const topOf = async (target: Locator) => {
  await expect(target).toBeVisible();
  return (await target.boundingBox())!.y;
};

test.beforeAll(async ({ browser }) => {
  api = await playwrightRequest.newContext({ baseURL: API });
  const registered = await call<{ accessToken: string }>('post', 'auth/register', {}, {
    organizationName: 'Gestion SARL', establishmentName: 'Chez Gestion', firstName: 'Awa', lastName: 'Koné', phone: uniquePhone(), email: OWNER, password: PASSWORD, acceptTerms: true,
  });
  auth = { Authorization: `Bearer ${registered.accessToken}` };
  const me = await call<{ memberships: { establishment: { id: string } }[] }>('get', 'auth/me', auth);
  base = `establishments/${me.memberships[0].establishment.id}`;
  await call('patch', base, auth, { requestCooldownSeconds: 0, maxActiveRequestsPerTable: 20, maxRequestsPerSession: 200 });
  for (const [name, dishes] of [['Plats', ['Garba', 'Alloco']], ['Boissons', ['Bock', 'Bissap']]] as const) {
    const category = await call<Named>('post', `${base}/menu/categories`, auth, { name });
    for (const dish of dishes) {
      const item = await call<Named>('post', `${base}/menu/items`, auth, { categoryId: category.id, name: dish, priceMinor: 1500 });
      if (dish === 'Garba') garba = item.id;
    }
  }
  const area = await call<Named>('post', `${base}/areas`, auth, { name: 'Salle' });
  for (const label of ['1', '2', '3']) await call('post', `${base}/tables`, auth, { areaId: area.id, label, seats: 4 });
  const codes = await call<{ tableLabel: string; url: string }[]>('get', `${base}/qr-codes`, auth);
  code = codes.find(({ tableLabel }) => tableLabel === '1')!.url.split('/t/')[1];
  const { token } = await call<{ token: string }>('post', 'guest/sessions', {}, { code });
  const { request } = await call<{ request: { id: string } }>('post', 'guest/orders', { 'x-table-session': token }, { items: [{ menuItemId: garba, quantity: 2 }] });
  for (const action of ['prepare', 'resolve']) await call('post', `${base}/requests/${request.id}/${action}`, auth, {});
  phone = await signIn(browser, OWNER, PASSWORD);
});

test.afterEach(() => phone.unrouteAll({ behavior: 'wait' }));

test('CA-064-01 — la première table, le premier article et la première demande sans défiler', async () => {
  await open(phone, 'tables');
  await expect(phone.getByRole('status').filter({ hasText: /abonnement|essai/i })).toBeVisible();
  expect(await topOf(phone.getByRole('button', { name: /^Table 1,/ }))).toBeLessThanOrEqual(420);
  await open(phone, 'carte');
  expect(await topOf(phone.getByRole('button', { name: /^Garba/ }))).toBeLessThanOrEqual(420);
  await open(phone, 'demandes');
  expect(await topOf(phone.getByRole('list', { name: 'Historique des demandes' }).getByRole('button').first())).toBeLessThanOrEqual(420);
});

test('CA-064-02, 03 — rien hors de l’écran, 44 px au doigt', async () => {
  const targets = [...PAGES, ...['informations', 'service', 'apparence', 'fidelite', 'limites', 'types', 'escalade'].map((section) => `parametres?section=${section}`)];
  for (const path of targets) {
    for (const width of [820, 1440, 360]) {
      await phone.setViewportSize({ width, height: 780 });
      if (width === 820) await open(phone, path);
      expect(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} à ${width}`).toBeLessThanOrEqual(0);
    }
    for (const tab of [null, ...(path === 'statistiques' ? ['Service'] : path === 'equipe' ? ['Rôles'] : [])]) {
      if (tab) await phone.getByRole('tab', { name: tab }).click();
      await expect(phone.getByRole('status').filter({ hasText: 'Chargement…' })).toHaveCount(0);
      const faults = await phone.evaluate(() => {
        const page = document.querySelector('h1')!.closest('[data-espace="gestion"] > div, main') ?? document.body;
        const seen = (element: Element) => element.getClientRects().length > 0 && element.getBoundingClientRect().width > 1;
        const tables = [...page.querySelectorAll('table')].filter((table) => seen(table) && table.scrollWidth > table.parentElement!.clientWidth + 1).map((table) => `tableau ${table.getAttribute('aria-label')}`);
        const small = [...page.querySelectorAll('button, select, input:not([type=checkbox], [type=file], [type=radio]), a')]
          .filter((element) => seen(element) && !element.closest('header.no-print, nav[aria-label="Navigation principale"], [role=status], [class*="sr-only"]'))
          .filter((element) => element.getBoundingClientRect().height + (element.getAttribute('role') === 'switch' ? 16 : 0) < 43.5)
          .map((element) => `${element.getAttribute('aria-label') ?? element.textContent?.slice(0, 30)} ${Math.round(element.getBoundingClientRect().height)}px`);
        return [...tables, ...small];
      });
      expect(faults, `${path} ${tab ?? ''}`).toEqual([]);
    }
  }
});

test('CA-064-04 — tables : trois compteurs sur une ligne, deux cartes côte à côte', async () => {
  await open(phone, 'tables');
  await expect(phone.locator('dl').getByText('/ 3')).toBeVisible();
  const counters = await phone.locator('dl dt').evaluateAll((labels) => labels.map((label) => [label.textContent, Math.round(label.getBoundingClientRect().top)]));
  expect(counters.map(([label]) => label)).toEqual(['Occupées', 'Libres', 'Commandes du jour']);
  expect(new Set(counters.map(([, top]) => top)).size).toBe(1);
  const [first, second] = await Promise.all(['1', '2'].map(async (label) => (await phone.getByTestId(`table-${label}`).boundingBox())!));
  expect(second.y).toBe(first.y);
  expect(second.x).toBeGreaterThan(first.x);
  await expect(phone.getByTestId('table-1').getByText('À régler')).toBeVisible();
  await expect(phone.getByTestId('table-2').getByText('Libre')).toBeVisible();
  await expect(phone.getByRole('list', { name: 'Légende' })).toHaveCount(0);
});

test('CA-064-05 — une rupture : chercher, basculer', async () => {
  await open(phone, 'carte');
  await phone.getByRole('searchbox', { name: 'Rechercher un article' }).fill('BOCK');
  await expect(phone.getByRole('switch')).toHaveCount(1);
  await phone.getByRole('switch', { name: 'Bock disponible' }).click();
  await expect(phone.getByText('Épuisé', { exact: true })).toBeVisible();
  await expect(async () => {
    const menu = await call<{ items: { name: string; isAvailable: boolean }[] }[]>('get', `${base}/menu`, auth);
    expect(menu.flatMap(({ items }) => items).find(({ name }) => name === 'Bock')!.isAvailable).toBe(false);
  }).toPass({ timeout: 5000 });
  const bock = (await call<{ items: Named[] }[]>('get', `${base}/menu`, auth)).flatMap(({ items }) => items).find(({ name }) => name === 'Bock')!;
  const { token } = await call<{ token: string }>('post', 'guest/sessions', {}, { code });
  const refused = await api.post('guest/orders', { headers: { 'x-table-session': token }, data: { items: [{ menuItemId: bock.id, quantity: 1 }] } });
  expect(refused.ok()).toBe(false);
});

test('CA-064-06 — réorganiser une rubrique change l’ordre de la carte', async () => {
  await open(phone, 'carte');
  await phone.getByRole('button', { name: 'Actions pour la rubrique Plats' }).click();
  await phone.getByRole('menuitem', { name: 'Réorganiser' }).click();
  await expect(phone.getByRole('switch')).toHaveCount(0);
  await expect(phone.getByRole('heading', { level: 2 })).toHaveCount(1);
  await phone.getByRole('button', { name: 'Descendre Garba' }).click();
  await expect(phone.getByRole('button', { name: 'Descendre Garba' })).toBeDisabled();
  await phone.getByRole('button', { name: 'Terminé' }).click();
  await expect(phone.getByRole('switch').first()).toHaveAccessibleName('Alloco disponible');
  await expect(async () => {
    const menu = await call<{ name: string; items: Named[] }[]>('get', `${base}/menu`, auth);
    expect(menu.find(({ name }) => name === 'Plats')!.items.map(({ name }) => name)).toEqual(['Alloco', 'Garba']);
  }).toPass({ timeout: 5000 });
  const guest = await (await phone.context().browser()!.newContext({ viewport: PHONE, isMobile: true, hasTouch: true, locale: 'fr-FR' })).newPage();
  await guest.goto(`/t/${code}`);
  await expect(guest.getByRole('button', { name: /^Ajouter (Alloco|Garba)$/ })).toHaveCount(2);
  expect(await guest.getByRole('button', { name: /^Ajouter (Alloco|Garba)$/ }).evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')))).toEqual(['Ajouter Alloco', 'Ajouter Garba']);
  await guest.context().close();
});

test('CA-064-07 — carte longue : 34 articles, et la rangée mène à la rubrique', async () => {
  await phone.route('**/menu', async (route) => {
    const response = await route.fetch();
    const [category] = (await response.json()) as { id: string; name: string; items: Named[] }[];
    const sizes = [8, 8, 6, 4, 2, 3, 3];
    const json = sizes.map((size, index) => ({
      ...category,
      id: `rubrique-${index}`,
      name: `Rubrique ${index + 1}`,
      items: Array.from({ length: size }, (_, position) => ({ ...category.items[0], id: `article-${index}-${position}`, name: `Article ${index + 1}.${position + 1}` })),
    }));
    await route.fulfill({ response, json });
  });
  await open(phone, 'carte');
  await expect(phone.getByRole('switch')).toHaveCount(34);
  expect(await phone.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(3800);
  await phone.getByRole('navigation', { name: 'Rubriques' }).getByRole('button', { name: 'Rubrique 5' }).click();
  await expect(phone.getByRole('heading', { name: /^Rubrique 5/ })).toBeInViewport();
});

test('CA-064-08, 12 — serveur en lecture seule, rôle limité à sa section', async ({ browser }) => {
  const roles = await call<Named[]>('get', `${base}/roles`, auth);
  const limited = await call<Named>('post', `${base}/roles`, auth, { name: `Accueil ${stamp}`, permissions: ['requests.read', 'request_types.manage'] });
  const emails = [await addMember(roles.find(({ key }) => key === 'waiter')!.id, 'Koffi'), await addMember(limited.id, 'Yao')];
  const [waiter, host] = await Promise.all(emails.map((email) => signIn(browser, email, CHOSEN)));

  await open(waiter, 'carte');
  await expect(waiter.getByText('Alloco')).toBeVisible();
  await expect(waiter.getByRole('switch')).toHaveCount(0);
  await expect(waiter.getByRole('button', { name: /^(Actions|Autres actions|Ajouter)/ })).toHaveCount(0);

  await open(host, 'parametres?section=apparence');
  const sections = host.getByRole('navigation', { name: 'Sections' }).getByRole('link');
  await expect(sections).toHaveCount(1);
  await sections.click();
  await expect(host.getByRole('heading', { level: 2, name: 'Types de demande' })).toBeVisible();
});

test('CA-064-09, 11 — une section à la fois, rien de perdu en silence', async () => {
  await open(phone, 'parametres');
  await expect(phone.getByRole('navigation', { name: 'Sections' }).getByRole('link')).toHaveCount(7);
  await expect(phone.getByRole('heading', { level: 2 })).toHaveCount(0);
  await phone.getByRole('link', { name: /^Apparence/ }).click();
  await expect(phone.getByRole('heading', { level: 2 })).toHaveText(['Apparence']);
  await expect(phone.getByRole('button', { name: 'Enregistrer' })).toHaveCount(1);
  await phone.goBack();
  await expect(phone.getByRole('navigation', { name: 'Sections' })).toBeVisible();

  await phone.getByRole('link', { name: /^Informations/ }).click();
  await phone.getByLabel('Adresse').fill('Cocody');
  await phone.getByRole('link', { name: 'Paramètres' }).click();
  const question = phone.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
  await question.getByRole('button', { name: 'Annuler' }).click();
  await expect(question).toHaveCount(0);
  await expect(phone.getByLabel('Adresse')).toHaveValue('Cocody');
  await phone.getByRole('link', { name: 'Paramètres' }).click();
  await question.getByRole('button', { name: 'Quitter' }).click();
  await expect(phone.getByRole('navigation', { name: 'Sections' })).toBeVisible();
});

test('CA-064-10 — une section n’enregistre que ses champs', async () => {
  await open(phone, 'parametres?section=limites');
  await phone.getByLabel('Demandes par session').fill('150');
  await call('patch', base, auth, { phone: '01 02 03 04 05' });
  await phone.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(phone.getByText('Paramètres enregistrés')).toBeVisible();
  const saved = await call<{ phone: string; maxRequestsPerSession: number }>('get', base, auth);
  expect(saved).toMatchObject({ phone: '01 02 03 04 05', maxRequestsPerSession: 150 });
});

test('CA-064-13 — rapport : grands montants entiers, chaque délai une fois', async () => {
  await phone.route('**/analytics/report?*', async (route) => {
    const response = await route.fetch();
    const report = await response.json();
    Object.assign(report.sales, { amountMinor: 99_999_999, averageMinor: 99_999_999 });
    await route.fulfill({ response, json: report });
  });
  await open(phone, 'statistiques');
  const sales = phone.getByRole('region', { name: 'Ventes' });
  const amounts = sales.locator('dl dd').filter({ hasText: money('^99 999 999 F CFA$') });
  await expect(amounts).toHaveCount(2);
  const [first, second] = await Promise.all([amounts.nth(0), amounts.nth(1)].map(async (amount) => (await amount.boundingBox())!));
  expect(second.y).toBeGreaterThan(first.y + first.height);
  for (const amount of await amounts.all()) expect(await amount.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await expect(sales.getByRole('list', { name: 'Articles les plus vendus' })).toContainText('Garba');
  await expect(phone.getByRole('heading', { name: 'Exporter les ventes' })).toBeVisible();

  await phone.getByRole('tab', { name: 'Service' }).click();
  const steps = phone.getByRole('region', { name: 'Délais médians par étape' });
  await expect(steps.locator('dt')).toHaveText(['Affectation', 'Prise en charge', 'Début du traitement', 'Résolution']);
  await expect(steps.getByText(/^moyenne :/)).toHaveCount(2);
  for (const title of [/^Demandes par/, 'Par type de demande', 'Par zone', 'Tables les plus sollicitées', 'Par membre de l’équipe', 'État des demandes']) {
    await expect(phone.getByRole('heading', { name: title })).toBeVisible();
  }
});

test('CA-064-14 — employés : le rôle toujours, un badge seulement si nécessaire', async () => {
  const roles = await call<Named[]>('get', `${base}/roles`, auth);
  const member = await call<{ id: string }>('post', `${base}/staff`, auth, { email: `adjoua-${stamp}@example.test`, firstName: 'Adjoua', lastName: 'Test', roleId: roles.find(({ key }) => key === 'manager')!.id, password: PASSWORD });
  await call('patch', `${base}/staff/${member.id}`, auth, { status: 'disabled' });
  await open(phone, 'equipe');
  const members = phone.getByRole('list', { name: 'Membres de l’établissement' });
  await expect(members.getByRole('button', { name: /Adjoua/ })).toContainText(/Gérant.*Désactivé/);
  await expect(members.getByRole('button', { name: /Awa/ })).toContainText('Propriétaire');
  await expect(members.getByRole('button', { name: /Awa/ })).not.toContainText(/Actif|Désactivé/);
});

test('CA-064-15 — historique : le retard se lit, les filtres se comptent', async () => {
  await phone.route(/\/requests\?.*scope=all/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    for (const item of body.items) item.dueAt = item.createdAt;
    await route.fulfill({ response, json: body });
  });
  await open(phone, 'demandes');
  const line = phone.getByRole('list', { name: 'Historique des demandes' }).getByRole('button').first();
  await expect(line).toContainText(/Table 1.*Commande.*\d{2}:\d{2}.*Awa.*retard · /);
  await phone.getByRole('button', { name: 'Filtrer' }).click();
  const sheet = phone.getByRole('dialog', { name: 'Filtrer' });
  await sheet.getByRole('combobox', { name: 'Zone' }).selectOption({ label: 'Salle' });
  await sheet.getByRole('combobox', { name: 'Statut' }).selectOption({ label: 'Résolue' });
  await sheet.getByRole('button', { name: 'Fermer' }).click();
  await expect(phone.getByRole('button', { name: 'Filtrer, 2 filtres actifs' })).toBeVisible();
  await expect(phone.getByRole('combobox', { name: 'Période' })).toBeVisible();
  await expect(phone.getByRole('textbox', { name: 'Rechercher un reçu par son numéro' })).toBeVisible();
});

test('CA-064-16 — journal : des mots, jamais de code', async () => {
  await open(phone, 'journal');
  await expect(phone.getByText('Article créé').first()).toBeVisible();
  await expect(phone.getByText(/^[a-z_]+\.[a-z_]+$/)).toHaveCount(0);
});

test('CA-064-17 — un rechargement qui échoue garde les données', async ({ browser }) => {
  const sources: Record<string, RegExp> = { tables: /\/tables\/overview/, carte: /\/menu$/, parametres: /\/request-types/, statistiques: /\/analytics\/report/, equipe: /\/staff$/, demandes: /\/requests\?.*scope=all/, journal: /\/audit-logs/ };
  const shown: Record<string, (page: Page) => Locator> = {
    tables: (page) => page.getByTestId('table-1'),
    carte: (page) => page.getByRole('switch', { name: 'Alloco disponible' }),
    parametres: (page) => page.getByRole('link', { name: /^Types de demande/ }),
    statistiques: (page) => page.getByText('Montant des commandes servies'),
    equipe: (page) => page.getByRole('list', { name: 'Membres de l’établissement' }),
    demandes: (page) => page.getByRole('list', { name: 'Historique des demandes' }),
    journal: (page) => page.getByText('Article créé').first(),
  };
  const context = await browser.newContext({ viewport: PHONE, isMobile: true, hasTouch: true, locale: 'fr-FR', storageState: await phone.context().storageState() });
  await Promise.all(
    PAGES.map(async (path) => {
      const page = await context.newPage();
      await open(page, path);
      await expect(shown[path](page)).toBeVisible();
      const failed: string[] = [];
      await page.route(`${API}**`, (route) => {
        failed.push(route.request().url());
        return route.abort();
      });
      await page.clock.install({ time: Date.now() + 10 * 60_000 });
      await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
      await page.clock.runFor(20_000);
      await expect.poll(() => failed.filter((url) => sources[path].test(url)).length, { message: `${path} : rechargement non tenté` }).toBeGreaterThan(0);
      await page.clock.runFor(20_000);
      await expect(shown[path](page), path).toBeVisible();
      await expect(page.getByRole('button', { name: 'Réessayer' }), path).toHaveCount(0);
    }),
  );
  await context.close();
});
