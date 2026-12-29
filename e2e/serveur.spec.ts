import { expect, request as playwrightRequest, test, type APIRequestContext, type Page, type WebSocketRoute } from '@playwright/test';
import { uniquePhone } from './unique-phone';

/**
 * Spec 062 — écran « Commandes » du serveur, sur un téléphone de 360 px.
 * Passe plus de dix commandes : un administrateur de la plateforme prolonge l'essai (E2E_PLATFORM_EMAIL, E2E_PLATFORM_PASSWORD).
 */
const API = `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3090'}/api/v1/`;
const EMAIL = process.env.E2E_PLATFORM_EMAIL ?? '';
const ADMIN_PASSWORD = process.env.E2E_PLATFORM_PASSWORD ?? '';
const stamp = Date.now();
const PASSWORD = 'Motdepasse-gerant-1';
const WAITER = { email: `koffi-${stamp}@example.test`, password: 'Motdepasse-koffi-2' };
const PHONE = { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, locale: 'fr-FR' };
const money = (text: string) => new RegExp(text.replace(/ /g, '[\\s\\u00a0\\u202f]'));

test.skip(!EMAIL || !ADMIN_PASSWORD, 'Administrateur de la plateforme non fourni.');

interface Named {
  id: string;
  kind: string;
  key: string;
}

let api: APIRequestContext;
let base: string;
let staff: Record<string, string>;
let waiterAuth: Record<string, string>;
let types: Named[];
let itemId: string;
const codes: Record<string, string> = {};
let phone: Page;
let cutOff = false;
const sockets: WebSocketRoute[] = [];

async function call<T>(method: 'get' | 'post' | 'patch', path: string, headers: Record<string, string> = {}, data?: object): Promise<T> {
  const response = await api[method](path, { headers, data });
  expect(response.ok(), `${method} ${path} : ${response.status()} ${await response.text()}`).toBe(true);
  return (await response.json()) as T;
}

const login = async (email: string, password: string) => ({
  Authorization: `Bearer ${(await call<{ accessToken: string }>('post', 'auth/login', {}, { email, password })).accessToken}`,
});

const guests: Record<string, Record<string, string>> = {};
/** Un client par table jusqu'à son règlement : l'API limite les ouvertures de session à la minute. */
async function guestOf(table: string) {
  guests[table] ??= { 'x-table-session': (await call<{ token: string }>('post', 'guest/sessions', {}, { code: codes[table] })).token };
  return guests[table];
}

async function order(table: string, note?: string, quantity = 1): Promise<{ id: string; guest: Record<string, string> }> {
  const guest = await guestOf(table);
  const { request } = await call<{ request: { id: string } }>('post', 'guest/orders', guest, { items: [{ menuItemId: itemId, quantity }], note });
  return { id: request.id, guest };
}

async function ask(guest: Record<string, string>, kind: string): Promise<string> {
  const requestTypeId = types.find((type) => type.kind === kind)!.id;
  return (await call<{ request: { id: string } }>('post', 'guest/requests', guest, { requestTypeId })).request.id;
}

const act = (id: string, action: string) => call('post', `${base}/requests/${id}/${action}`, waiterAuth, {});
const cardOf = (id: string) => phone.getByTestId(`order-${id}`);
const box = async (target: ReturnType<typeof cardOf>) => (await target.boundingBox())!;

/** Spec 062, R9 : laisse passer les 300 ms où les touchers sont ignorés. */
const settled = () => phone.waitForTimeout(400);

/** Vide l'écran entre deux tests : chacun part de ses propres commandes. */
async function clear() {
  for (const scope of ['active', 'unpaid']) {
    const { items } = await call<{ items: { id: string; status: string; type: Named; assignee: object | null }[] }>('get', `${base}/requests?scope=${scope}&pageSize=100`, staff);
    for (const { id, status, type } of items) {
      if (type.kind === 'bill') continue;
      if (['pending', 'assigned', 'accepted'].includes(status)) await call('post', `${base}/requests/${id}/prepare`, staff, {});
      if (scope === 'active') await call('post', `${base}/requests/${id}/resolve`, staff, {});
      if (type.kind === 'order') await call('post', `${base}/requests/${id}/settle`, staff, {});
    }
  }
  for (const table of Object.keys(guests)) delete guests[table];
}

test.beforeAll(async ({ browser }) => {
  api = await playwrightRequest.newContext({ baseURL: API });
  const email = `salle-${stamp}@example.test`;
  const registered = await call<{ accessToken: string }>('post', 'auth/register', {}, {
    organizationName: 'Salle SARL', establishmentName: 'Chez Salle', firstName: 'Awa', lastName: 'Koné', phone: uniquePhone(), email, password: PASSWORD, acceptTerms: true,
  });
  staff = { Authorization: `Bearer ${registered.accessToken}` };
  const me = await call<{ tenant: { id: string }; memberships: { establishment: { id: string } }[] }>('get', 'auth/me', staff);
  base = `establishments/${me.memberships[0].establishment.id}`;
  await call('post', 'platform/auth/login', {}, { email: EMAIL, password: ADMIN_PASSWORD });
  await call('post', `platform/tenants/${me.tenant.id}/extend`, {}, { days: 1 });
  await call('patch', base, staff, { requestCooldownSeconds: 0, maxActiveRequestsPerTable: 20, maxRequestsPerSession: 200 });
  const category = await call<Named>('post', `${base}/menu/categories`, staff, { name: 'Plats' });
  itemId = (await call<Named>('post', `${base}/menu/items`, staff, { categoryId: category.id, name: 'Garba', priceMinor: 1500 })).id;
  types = await call<Named[]>('get', `${base}/request-types`, staff);
  for (const [name, label] of [['Salle', '1'], ['Terrasse', '2']]) {
    const area = await call<Named>('post', `${base}/areas`, staff, { name });
    await call('post', `${base}/tables`, staff, { areaId: area.id, label, seats: 4 });
  }
  for (const { tableLabel, url } of await call<{ tableLabel: string; url: string }[]>('get', `${base}/qr-codes`, staff)) codes[tableLabel] = url.split('/t/')[1];
  const roles = await call<Named[]>('get', `${base}/roles`, staff);
  await call('post', `${base}/staff`, staff, { email: WAITER.email, firstName: 'Koffi', lastName: 'Yao', roleId: roles.find((role) => role.key === 'waiter')!.id, password: PASSWORD });
  await call('post', 'auth/change-password', await login(WAITER.email, PASSWORD), { currentPassword: PASSWORD, newPassword: WAITER.password });
  waiterAuth = await login(WAITER.email, WAITER.password);

  const context = await browser.newContext(PHONE);
  await context.addInitScript(() => {
    const felt: string[] = [];
    Object.assign(window, { felt });
    navigator.vibrate = (pattern) => felt.push(String(pattern)) > 0;
  });
  phone = await context.newPage();
  await phone.routeWebSocket(/socket\.io/, (socket) => {
    if (cutOff) return void socket.close();
    socket.connectToServer();
    sockets.push(socket);
  });
  await phone.goto('/login');
  await phone.getByLabel('Adresse e-mail').fill(WAITER.email);
  await phone.getByLabel('Mot de passe', { exact: true }).fill(WAITER.password);
  await phone.getByRole('button', { name: 'Se connecter' }).click();
  await expect(phone).toHaveURL(/\/app\/commandes/);
});

test('CA-062-01, 05, 06 — la commande se voit sans défiler, se glisse au pouce et montre son montant', async () => {
  const { id, guest } = await order('1', undefined, 3);
  await ask(guest, 'service');
  await phone.reload();
  await expect(phone.getByRole('status').filter({ hasText: 'Abonnement à renouveler' })).toBeVisible();
  await expect(phone.getByRole('button', { name: '1 demande', exact: true })).toBeVisible();
  expect((await box(cardOf(id))).y).toBeLessThanOrEqual(280);
  expect((await box(cardOf(id))).width).toBeGreaterThanOrEqual(320);
  expect((await box(phone.getByRole('status').filter({ hasText: 'Abonnement à renouveler' }))).height).toBeLessThanOrEqual(40);

  await act(id, 'prepare');
  const knob = cardOf(id).getByRole('button', { name: /^Glisser pour servir/ });
  const track = await box(knob.locator('..'));
  expect(track.width).toBeGreaterThanOrEqual(200);
  expect(track.height).toBeGreaterThanOrEqual(56);
  await expect(cardOf(id).getByText('Vous')).toBeVisible();

  await act(id, 'resolve');
  await expect(cardOf(id).getByText(money('4 500 F CFA'))).toBeVisible();
  const amount = await box(cardOf(id).getByText(money('4 500 F CFA')));
  expect(amount.y).toBeLessThan((await box(cardOf(id).getByRole('button', { name: /^Glisser pour régler/ }))).y);
  expect(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await clear();
});

test('CA-062-02, 03 — filtrer dans une feuille ; une commande masquée se signale', async () => {
  const terrace = await order('2');
  await expect(cardOf(terrace.id)).toBeVisible();
  await phone.getByRole('button', { name: 'Filtrer' }).click();
  const sheet = phone.getByRole('dialog', { name: 'Filtrer' });
  await sheet.getByLabel('Zone').selectOption({ label: 'Terrasse' });
  await sheet.getByRole('button', { name: 'Fermer' }).click();
  await expect(phone.getByRole('button', { name: 'Filtrer, 1 filtre actif' })).toBeVisible();

  const room = await order('1');
  const reveal = phone.getByRole('button', { name: /1 masquée.*Tout voir/ });
  await expect(reveal).toBeVisible();
  await expect(cardOf(room.id)).toHaveCount(0);
  await reveal.click();
  await expect(cardOf(room.id)).toBeVisible();
  await expect(reveal).toHaveCount(0);
  await clear();
});

test('CA-062-04, 07 — « Accepter » est noir, sans piment est barré', async () => {
  const without = await order('1', 'Sans piment');
  const mild = await order('2', 'Pas trop pimenté');
  const accept = cardOf(without.id).getByRole('button', { name: 'Accepter' });
  await expect.poll(() => accept.evaluate((element) => getComputedStyle(element).backgroundColor)).toMatch(/^rgb\(2[78], 2[56], 2[34]\)$/);
  await expect(cardOf(without.id).getByRole('img', { name: 'avec précisions, sans piment' })).toBeVisible();
  await expect(cardOf(mild.id).getByRole('img', { name: 'avec précisions, piment' })).toBeVisible();
  await clear();
});

test('CA-062-10 — un toucher juste après une arrivée n’accepte rien', async () => {
  const first = await order('1');
  await expect(cardOf(first.id)).toBeVisible();
  await settled();
  const taken: string[] = [];
  phone.on('request', (sent) => {
    if (sent.method() === 'POST' && sent.url().endsWith('/prepare')) taken.push(sent.url());
  });
  const touched = phone.evaluate(
    (testId) =>
      new Promise<void>((resolve) => {
        const list = document.querySelector(`[data-testid="${testId}"]`)!.closest('ul')!;
        new MutationObserver((_, observer) => {
          observer.disconnect();
          requestAnimationFrame(() => {
            const button = [...list.querySelectorAll('button')].find((candidate) => candidate.textContent === 'Accepter')!;
            button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
            resolve();
          });
        }).observe(list, { childList: true });
      }),
    `order-${first.id}`,
  );
  await order('2');
  await touched;
  await settled();
  expect(taken).toEqual([]);
  await cardOf(first.id).getByRole('button', { name: 'Accepter' }).click();
  await expect(cardOf(first.id)).toHaveAttribute('data-column', 'preparing');
  expect(taken).toHaveLength(1);
  await clear();
});

test('CA-062-08, 11, 14 — eau et commande vibrent différemment ; messages seulement au départ', async () => {
  await phone.reload();
  await expect(phone.getByText('Aucune commande en cours')).toBeVisible();
  await expect(phone.getByRole('status').filter({ hasText: 'En direct' })).toBeAttached();
  const felt = () => phone.evaluate(() => (window as unknown as { felt: string[] }).felt);
  const { id, guest } = await order('1');
  await expect.poll(felt).toEqual(['180']);
  await ask(guest, 'service');
  await expect.poll(felt).toEqual(['180', '80']);
  await expect(phone.getByRole('region', { name: 'Demandes' })).toBeVisible();
  await settled();

  const water = phone.getByRole('region', { name: 'Demandes' }).getByRole('article');
  await water.getByRole('button', { name: 'J’y vais' }).click();
  await water.getByRole('button', { name: 'Fait' }).click();
  await expect(phone.getByText(/^Table 1 · De l['’]eau : fait$/)).toBeVisible();
  await expect(water).toHaveCount(0);
  await settled();

  await cardOf(id).getByRole('button', { name: 'Accepter' }).click();
  await cardOf(id).getByRole('button', { name: /^Glisser pour servir/ }).press('Enter');
  const settle = cardOf(id).getByRole('button', { name: /^Glisser pour régler/ });
  await expect(settle).toBeVisible();
  await expect(phone.getByText(/préparation$|servie$/i).filter({ hasText: 'Table' })).toHaveCount(0);

  const before = (await felt()).length;
  await ask(guest, 'bill');
  await expect.poll(async () => (await felt()).slice(before).filter((pattern) => pattern === '80,60,80,60,80')).toHaveLength(1);
  await settle.press('Enter');
  await expect(phone.getByText('Table 1 réglée')).toBeVisible();
  await phone.keyboard.press('Escape');
  await clear();
});

test('CA-062-12, 13 — le raccourci reste visible ; la navigation compte ce que personne n’a pris', async () => {
  const orders = [];
  for (let index = 0; index < 5; index += 1) orders.push(await order('1'));
  await ask(orders[0].guest, 'service');
  await phone.reload();
  const shortcut = phone.getByRole('button', { name: '1 demande', exact: true });
  await expect(shortcut).toBeVisible();
  await phone.evaluate(() => window.scrollTo(0, 700));
  await expect(shortcut).toBeInViewport();
  await shortcut.click();
  await expect(phone.getByRole('heading', { name: 'Demandes' })).toBeInViewport();

  await phone.getByRole('link', { name: 'Menus' }).click();
  const link = phone.getByRole('link', { name: /Commandes/ });
  await expect(link).toHaveAccessibleName(/6 à prendre/);
  await act(orders[0].id, 'prepare');
  await expect(link).toHaveAccessibleName(/5 à prendre/);
  await clear();
  await expect(link).toHaveAccessibleName('Commandes');
});

test('CA-062-15 — hors ligne, un bandeau prévient, la liste reste, puis le bandeau disparaît', async () => {
  test.setTimeout(60_000);
  const { id } = await order('1');
  await phone.goto('/app/commandes');
  await expect(cardOf(id)).toBeVisible();
  await expect(phone.getByRole('status').filter({ hasText: 'En direct' })).toBeAttached();
  // Sur localhost, socket.io ignore l'évènement « offline » : la connexion est coupée ici.
  cutOff = true;
  await phone.route('**/requests?*', (route) => route.abort());
  await Promise.all(sockets.map((socket) => socket.close()));
  const banner = phone.getByRole('alert').filter({ hasText: 'Connexion perdue' });
  await expect(banner).toBeVisible();

  const failed = phone.waitForEvent('requestfailed', (sent) => sent.url().includes('scope=active'));
  await phone.getByRole('link', { name: 'Menus' }).click();
  await phone.waitForTimeout(10_000);
  await phone.getByRole('link', { name: /Commandes/ }).click();
  await failed;
  await phone.waitForTimeout(4_000);
  await expect(cardOf(id)).toBeVisible();

  cutOff = false;
  await phone.unrouteAll({ behavior: 'wait' });
  // Une tentative ouverte pendant la coupure n'expire qu'au bout de 20 s.
  await expect(banner).toHaveCount(0, { timeout: 25_000 });
  await clear();
});

test('CA-062-16 — tablette et ordinateur : filtres visibles, trois puis quatre commandes par ligne', async () => {
  for (let index = 0; index < 4; index += 1) await order('1');
  for (const [width, columns] of [[820, 3], [1440, 4]]) {
    await phone.setViewportSize({ width, height: 900 });
    await phone.reload();
    await expect(phone.getByRole('searchbox', { name: 'Rechercher une commande' })).toBeVisible();
    await expect(phone.getByRole('button', { name: 'Filtrer' })).toBeHidden();
    const tops = await phone.locator('[data-testid^="order-"]').evaluateAll((cards) => cards.map((card) => Math.round(card.getBoundingClientRect().top)));
    expect(tops.filter((top) => top === tops[0])).toHaveLength(columns);
  }
  await clear();
});
