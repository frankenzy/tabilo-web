import { expect, request as playwrightRequest, test, type APIRequestContext, type Browser, type Locator, type Page } from '@playwright/test';
import { uniquePhone } from './unique-phone';

/** Spec 063 — tableaux de bord du gérant et du propriétaire. Les calculs sont vérifiés côté API (test/sales.e2e-spec.ts). */
const API = `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3090'}/api/v1/`;
const stamp = Date.now();
const PASSWORD = 'Motdepasse-gerant-1';
const CHOSEN = 'Motdepasse-choisi-2';
const OWNER = `patron-${stamp}@example.test`;
const PHONE = { width: 360, height: 780 };
const money = (text: string) => new RegExp(text.replace(/ /g, '[\\s\\u00a0\\u202f]'));

interface Named {
  id: string;
  key: string;
}
interface Demand {
  id: string;
  createdAt: string;
  dueAt: string;
  escalationStatus: string;
  table: { label: string };
}
interface Sales {
  period: string;
  current: Record<string, number>;
  previous: Record<string, number>;
  previousDayPaidMinor: number | null;
  series: { period: string; paidMinor: number }[];
  topItems: object[];
}

let api: APIRequestContext;
let base: string;
let auth: Record<string, string>;
let itemId: string;
let code: string;
let owner: Page;
let manager: Page;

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
  const email = `${name}-${stamp}@example.test`;
  await call('post', `${base}/staff`, auth, { email, firstName: name, lastName: 'Test', roleId, password: PASSWORD });
  const { accessToken } = await call<{ accessToken: string }>('post', 'auth/login', {}, { email, password: PASSWORD });
  await call('post', 'auth/change-password', { Authorization: `Bearer ${accessToken}` }, { currentPassword: PASSWORD, newPassword: CHOSEN });
  return email;
}

async function order(): Promise<string> {
  const { token } = await call<{ token: string }>('post', 'guest/sessions', {}, { code });
  const { request } = await call<{ request: { id: string } }>('post', 'guest/orders', { 'x-table-session': token }, { items: [{ menuItemId: itemId, quantity: 1 }] });
  return request.id;
}

const act = (id: string, action: string) => call('post', `${base}/requests/${id}/${action}`, auth, {});

async function open(page: Page) {
  await page.goto('/app/dashboard');
  await expect(page.getByRole('heading', { level: 1, name: 'Tableau de bord' })).toBeVisible();
}

const box = async (target: Locator) => (await target.boundingBox())!;

async function expectAboveNav(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  const { y, height } = await box(target);
  expect(y + height).toBeLessThanOrEqual((await box(page.getByRole('navigation', { name: 'Navigation principale' }))).y);
}

async function changeSales(page: Page, change: (sales: Sales) => void) {
  await page.route('**/analytics/sales?*', async (route) => {
    const response = await route.fetch();
    const sales = (await response.json()) as Sales;
    change(sales);
    await route.fulfill({ response, json: sales });
  });
}

/** Vieillit les commandes : l'API ne laisse pas antidater une demande. */
async function changeDemands(page: Page, change: (demand: Demand, index: number) => void) {
  await page.route('**/requests?*scope=active*', async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { items: Demand[] };
    body.items.sort((a, b) => a.createdAt.localeCompare(b.createdAt)).forEach(change);
    await route.fulfill({ response, json: body });
  });
}

test.beforeAll(async ({ browser }) => {
  api = await playwrightRequest.newContext({ baseURL: API });
  const registered = await call<{ accessToken: string }>('post', 'auth/register', {}, {
    organizationName: 'Bord SARL', establishmentName: 'Chez Bord', firstName: 'Awa', lastName: 'Koné', phone: uniquePhone(), email: OWNER, password: PASSWORD, acceptTerms: true,
  });
  auth = { Authorization: `Bearer ${registered.accessToken}` };
  const me = await call<{ memberships: { establishment: { id: string } }[] }>('get', 'auth/me', auth);
  base = `establishments/${me.memberships[0].establishment.id}`;
  await call('patch', base, auth, { requestCooldownSeconds: 0, maxActiveRequestsPerTable: 20, maxRequestsPerSession: 200 });
  const category = await call<Named>('post', `${base}/menu/categories`, auth, { name: 'Plats' });
  itemId = (await call<Named>('post', `${base}/menu/items`, auth, { categoryId: category.id, name: 'Garba', priceMinor: 1500 })).id;
  const area = await call<Named>('post', `${base}/areas`, auth, { name: 'Salle' });
  await call('post', `${base}/tables`, auth, { areaId: area.id, label: '1', seats: 4 });
  code = (await call<{ url: string }[]>('get', `${base}/qr-codes`, auth))[0].url.split('/t/')[1];
  const roles = await call<Named[]>('get', `${base}/roles`, auth);
  const managerEmail = await addMember(roles.find((role) => role.key === 'manager')!.id, 'adjoua');
  [owner, manager] = await Promise.all([signIn(browser, OWNER, PASSWORD), signIn(browser, managerEmail, CHOSEN)]);
});

test.afterEach(async () => {
  await Promise.all([owner, manager].map((page) => page.unrouteAll({ behavior: 'wait' })));
  const { items } = await call<{ items: { id: string; status: string }[] }>('get', `${base}/requests?scope=active&pageSize=100`, auth);
  for (const { id, status } of items) {
    if (status === 'pending') await act(id, 'prepare');
    await act(id, 'resolve');
    await act(id, 'settle');
  }
});

test('CA-063-01, 03 — le gérant voit et prend la première demande sans défiler', async () => {
  const id = await order();
  await open(manager);
  await expect(manager.getByRole('status').filter({ hasText: 'Abonnement à renouveler' })).toBeVisible();
  const labels = ['En attente', 'Prises', 'En retard'].map((name) => manager.locator('dt').filter({ hasText: name }).first());
  expect(new Set(await Promise.all(labels.map(async (label) => Math.round((await box(label)).y)))).size).toBe(1);
  const accept = manager.getByRole('article', { name: /^Table 1, Commande/ }).getByRole('button', { name: 'Accepter' });
  await expectAboveNav(manager, accept);
  await expect(manager.getByText('Tout est pris en charge')).toHaveCount(0);

  await accept.click();
  await expect(manager.getByText('Tout est pris en charge')).toBeVisible();
  await act(id, 'resolve');
  await act(id, 'settle');
});

test('CA-063-02 — trois demandes, l’escaladée en tête, le reste dans « Commandes »', async () => {
  for (let index = 0; index < 5; index += 1) await order();
  const minutes = [3, 9, 20, 15, 1];
  const now = Date.now();
  await changeDemands(manager, (demand, index) => {
    demand.createdAt = new Date(now - minutes[index] * 60_000).toISOString();
    demand.dueAt = new Date(now - (minutes[index] - 5) * 60_000).toISOString();
    demand.table.label = `T${minutes[index]}`;
    demand.escalationStatus = index === 1 ? 'escalated' : 'none';
  });
  await open(manager);
  const cards = manager.getByRole('region', { name: 'À traiter' }).getByRole('article');
  await expect(cards).toHaveCount(3);
  for (const [index, table] of ['T9', 'T20', 'T15'].entries()) await expect(cards.nth(index)).toHaveAccessibleName(new RegExp(`^Table ${table},`));
  await manager.getByRole('link', { name: 'Voir les 2 autres' }).click();
  await expect(manager).toHaveURL(/\/app\/commandes/);
});

test('CA-063-04 — la caisse du gérant s’ouvre sur aujourd’hui et se lit aussi au mois', async () => {
  await changeSales(manager, (sales) => {
    sales.current.paidMinor = sales.period === 'day' ? 3000 : 8000;
  });
  await open(manager);
  const cash = manager.locator('section').filter({ has: manager.getByRole('heading', { name: 'Caisse' }) }).last();
  await expect(cash.getByRole('tab', { name: 'Aujourd’hui' })).toHaveAttribute('aria-selected', 'true');
  await expect(cash.getByText(money('3 000 F CFA'))).toBeVisible();
  await cash.getByRole('tab', { name: 'Mois' }).click();
  await expect(cash.getByText(money('8 000 F CFA'))).toBeVisible();
});

test('CA-063-05, 06 — le propriétaire lit l’essentiel sans défiler', async () => {
  await changeSales(owner, (sales) => {
    Object.assign(sales.current, { paidMinor: 12_000, totalMinor: 12_500_000 });
    sales.previous.paidMinor = 10_000;
    sales.previousDayPaidMinor = 20_000;
  });
  await open(owner);
  const total = owner.getByText(money('^12 000 F CFA$'));
  await expect(total).toBeVisible();
  expect(await total.evaluate((element) => parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(36);
  await expect(owner.getByText(money('Hier, en tout : 20 000 F CFA'))).toBeVisible();
  await expect(owner.getByText(money('\\+20 %'))).toBeVisible();
  await expect(owner.getByText('hier à la même heure').first()).toBeVisible();
  await expect(owner.getByRole('tab', { name: 'Aujourd’hui' })).toHaveAttribute('aria-selected', 'true');
  for (const text of ['Total servi', 'Reste à encaisser', 'Rien à signaler']) await expectAboveNav(owner, owner.getByText(text, { exact: true }));
  await owner.getByRole('tab', { name: 'Mois' }).click();
  await expect(owner.getByText('contre le mois dernier à la même date').first()).toBeVisible();
});

test('CA-063-05 — un montant à huit chiffres ne sort pas de sa carte', async () => {
  await changeSales(owner, (sales) => {
    Object.assign(sales.current, { paidMinor: 12_500_000, totalMinor: 12_500_000 });
  });
  await open(owner);
  const amounts = owner.getByText(money('^12 500 000 F CFA$'));
  await expect(amounts).toHaveCount(2);
  for (const amount of await amounts.all()) {
    const inside = await amount.evaluate((element) => element.getBoundingClientRect().right <= element.closest('dl > div')!.getBoundingClientRect().right - 8 && element.closest('dd')!.scrollWidth <= element.closest('dd')!.clientWidth);
    expect(inside).toBe(true);
  }
});

test('CA-063-08, 12 — barres par heure, jour ou mois, dont la somme égale le total', async () => {
  const id = await order();
  for (const action of ['prepare', 'resolve', 'settle']) await act(id, action);
  await open(owner);
  for (const [tab, title] of [['Aujourd’hui', 'Encaissé par heure'], ['Mois', 'Encaissé par jour'], ['Année', 'Encaissé par mois']]) {
    const answer = tab === 'Aujourd’hui' ? null : owner.waitForResponse(/analytics\/sales/);
    await owner.getByRole('tab', { name: tab }).click();
    await expect(owner.getByRole('heading', { name: title })).toBeVisible();
    await expect(owner.getByRole('img', { name: new RegExp(`^${title} : [\\d\\s\\u00a0\\u202f]+F.CFA au total`) })).toBeVisible();
    const sales = answer && ((await (await answer).json()) as Sales);
    if (sales) expect(sales.series.reduce((sum, point) => sum + point.paidMinor, 0)).toBe(sales.current.paidMinor);
  }

  await owner.route('**/auth/me', async (route) => {
    const response = await route.fetch();
    const me = await response.json();
    me.account.features = me.account.features.filter((feature: string) => feature !== 'yearly_stats');
    await route.fulfill({ response, json: me });
  });
  await open(owner);
  await expect(owner.getByRole('tab', { name: 'Année' })).toBeDisabled();
  await expect(owner.getByRole('tab', { name: 'Aujourd’hui' })).toBeEnabled();
});

test('CA-063-09 — chaque problème ouvre son détail', async () => {
  await order();
  await changeSales(owner, (sales) => {
    Object.assign(sales.current, { writtenOffMinor: 9500, writtenOffCustomers: 2 });
  });
  await changeDemands(owner, (demand) => {
    demand.dueAt = new Date(Date.now() - 60_000).toISOString();
    demand.escalationStatus = 'escalated';
  });
  await open(owner);
  await expect(owner.getByText('Rien à signaler')).toHaveCount(0);
  await owner.getByRole('button', { name: money('2 clients partis sans payer · 9 500 F CFA') }).click();
  await expect(owner.getByRole('dialog', { name: 'Impayés' })).toContainText('Aujourd’hui');
  await owner.getByRole('button', { name: 'Fermer' }).click();
  await expect(owner.getByRole('dialog')).toHaveCount(0);
  await owner.getByRole('button', { name: '1 demande en retard, dont 1 escaladée' }).click();
  await expect(owner.getByRole('dialog', { name: 'Demandes en retard' }).getByRole('button', { name: 'Accepter' })).toBeVisible();
  await owner.getByRole('button', { name: 'Fermer' }).click();
  await expect(owner.getByRole('dialog')).toHaveCount(0);
  await owner.getByRole('link', { name: /1 table occupée, 1 demande en attente/ }).click();
  await expect(owner).toHaveURL(/\/app\/tables/);
});

test('CA-063-11 — un rôle personnalisé voit la version du gérant', async ({ browser }) => {
  const role = await call<Named>('post', `${base}/roles`, auth, { name: `Comptable ${stamp}`, permissions: ['analytics.read', 'floor.read', 'requests.read'] });
  const accountant = await signIn(browser, await addMember(role.id, 'yao'), CHOSEN);
  await open(accountant);
  await expect(accountant.getByRole('heading', { name: 'Plan de salle' })).toBeVisible();
  await expect(accountant.getByRole('heading', { name: 'Ce qui cloche' })).toHaveCount(0);
  await open(owner);
  await expect(owner.getByRole('heading', { name: 'Ce qui cloche' })).toBeVisible();
  await expect(owner.getByRole('heading', { name: 'Plan de salle' })).toHaveCount(0);
});

test('CA-063-13 — l’état des demandes se lit dans « Rapport »', async () => {
  await open(manager);
  await expect(manager.getByRole('tablist', { name: 'Découpage du graphique' })).toHaveCount(0);
  await manager.goto('/app/statistiques');
  await manager.getByRole('tab', { name: 'Service' }).click();
  const states = manager.getByRole('region', { name: 'État des demandes' });
  await expect(states.getByRole('tab', { name: 'Heure' })).toHaveAttribute('aria-selected', 'true');
  await expect(states.getByRole('combobox', { name: 'Année' })).toBeVisible();
  const swatch = states.getByRole('list', { name: 'Légende' }).getByText('Prête').locator('span');
  expect(await swatch.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe('rgb(105, 65, 198)');
  await expect(manager.getByRole('region', { name: /^Indicateurs du/ }).getByText('Résolution médiane')).toBeVisible();
  expect(await manager.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('CA-063-14 — un rechargement qui échoue garde les chiffres', async () => {
  for (const [page, title] of [[manager, 'Plan de salle'], [owner, 'Ce qui cloche']] as const) {
    await open(page);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await page.route(/\/(analytics|requests|tables|floor)/, (route) => (['fetch', 'xhr'].includes(route.request().resourceType()) ? route.abort() : route.continue()));
  }
  const failures = [manager, owner].map((page) => page.waitForEvent('requestfailed', (sent) => sent.url().includes('/analytics/live')));
  await order();
  await Promise.all(failures);
  await manager.waitForTimeout(4000);
  await expect(manager.getByRole('heading', { name: 'Plan de salle' })).toBeVisible();
  await expect(owner.getByRole('heading', { name: 'Ce qui cloche' })).toBeVisible();
});

test('CA-063-15 — tablette et ordinateur : colonnes et aucun débordement', async () => {
  for (const [page, wide, narrow] of [[manager, 'Plan de salle', 'À traiter'], [owner, 'Encaissé par heure', 'Ce qui cloche']] as const) {
    for (const width of [820, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await open(page);
      await expect(page.getByRole('heading', { name: wide })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
    const [left, right] = await Promise.all([wide, narrow].map((name) => box(page.getByRole('heading', { name }))));
    expect(left.x).toBeLessThan(right.x);
    expect(Math.abs(left.y - right.y)).toBeLessThan(40);
  }
});
