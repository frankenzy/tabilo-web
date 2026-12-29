import { expect, request as apiRequest, test, type Browser, type Page } from '@playwright/test';
import { uniquePhone } from './unique-phone';

/** Spec 067 — écran du client à table, avec l'API locale. */
const API = `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3090'}/api/v1/`;
const PHONE = { width: 360, height: 780 };
const TABLET = { width: 1180, height: 820 };
const CARD_ACTIONS = /^(Ajouter|Retirer) |^Fermer$/;

type Json = Record<string, unknown> & { id: string };

let staff: { Authorization: string };
let base: string;
let urls: Record<string, string>;

async function call<T = Json>(method: string, path: string, data?: object): Promise<T> {
  const api = await apiRequest.newContext({ baseURL: API, extraHTTPHeaders: staff });
  const response = await api.fetch(path, { method, data });
  if (!response.ok()) throw new Error(`${method} ${path} ${response.status()} ${await response.text()}`);
  const body = await response.text();
  await api.dispose();
  return (body ? JSON.parse(body) : null) as T;
}

test.beforeAll(async () => {
  const registered = await call<{ accessToken: string }>('POST', 'auth/register', {
    organizationName: 'Maquis Lisible', establishmentName: 'Maquis Lisible', firstName: 'Awa', lastName: 'Koné',
    phone: uniquePhone(), email: `client-${Date.now()}@example.test`, password: 'Motdepasse-gerant-1', acceptTerms: true,
  });
  staff = { Authorization: `Bearer ${registered.accessToken}` };
  const me = await call<{ memberships: { establishment: { id: string } }[] }>('GET', 'auth/me');
  base = `establishments/${me.memberships[0].establishment.id}`;
  await call('PATCH', base, { requestCooldownSeconds: 0 });
  const category = await call('POST', `${base}/menu/categories`, { name: 'Plats' });
  for (const [name, priceMinor] of [['Garba', 1500], ['Alloco poulet', 3000], ['Riz sauce graine', 2500]] as const) {
    await call('POST', `${base}/menu/items`, { categoryId: category.id, name, description: 'Attiéké, thon frit, piment', priceMinor });
  }
  const area = await call('POST', `${base}/areas`, { name: 'Salle' });
  for (const label of ['1', '2', '3', '4']) await call('POST', `${base}/tables`, { areaId: area.id, label, seats: 4 });
  await call('POST', `${base}/loyalty/prizes`, { kind: 'free', name: 'Un jus offert', weight: 1 });
  await call('PUT', `${base}/loyalty`, { mode: 'surprise', minOrderMinor: 0, surpriseMin: 1, surpriseMax: 1 });
  const codes = await call<{ tableLabel: string; url: string }[]>('GET', `${base}/qr-codes`);
  urls = Object.fromEntries(codes.map((code) => [code.tableLabel, new URL(code.url).pathname]));
});

async function open(browser: Browser, table: string, viewport = PHONE): Promise<Page> {
  const context = await browser.newContext({ viewport, hasTouch: true, locale: 'fr-FR' });
  const page = await context.newPage();
  await page.goto(urls[table]);
  await expect(page.getByRole('button', { name: 'Ajouter Garba' })).toBeVisible();
  return page;
}

async function expectReadableAndTouchable(page: Page, screen: string) {
  await page.waitForTimeout(500);
  const problems = await page.evaluate((cardActions) => {
    const pixel = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    type Color = [number, number, number, number];
    const parse = (value: string): Color => {
      pixel.clearRect(0, 0, 1, 1);
      pixel.fillStyle = value;
      pixel.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const over = (top: Color, below: Color) => [0, 1, 2].map((i) => top[i] * top[3] + below[i] * (1 - top[3])).concat(1) as Color;
    const luminance = (color: Color) => {
      const [r, g, b] = color.slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ancestors = (element: Element) => {
      const list: Element[] = [];
      for (let node: Element | null = element; node; node = node.parentElement) list.push(node);
      return list;
    };
    const background = (element: Element): Color | null => {
      const layers: Color[] = [];
      for (const node of ancestors(element)) {
        const style = getComputedStyle(node);
        if (style.backgroundImage !== 'none' && node !== document.body) return null;
        const color = parse(style.backgroundColor);
        layers.push(color);
        if (color[3] > 0.99) break;
      }
      return layers.reverse().reduce((below, layer) => over(layer, below), [247, 245, 241, 1] as Color);
    };
    const visible = (element: Element) => {
      const box = element.getBoundingClientRect();
      return box.width > 1 && box.height > 1 && !element.closest('[inert], .sr-only') && element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    };
    const name = (element: Element) => (element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 40);
    const root = [...document.querySelectorAll('[role=dialog]')].pop() ?? document.body;
    const found: string[] = [];

    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const element = texts.currentNode.parentElement!;
      const text = texts.currentNode.textContent!.trim();
      if (!text || ['SCRIPT', 'STYLE'].includes(element.tagName) || !visible(element) || element.closest(':disabled')) continue;
      const style = getComputedStyle(element);
      if (parseFloat(style.fontSize) < 12) found.push(`« ${text} » à ${style.fontSize}`);
      const behind = background(element);
      if (!behind) continue;
      const color = parse(style.color);
      color[3] *= ancestors(element).reduce((opacity, node) => opacity * Number(getComputedStyle(node).opacity), 1);
      const [light, dark] = [luminance(over(color, behind)), luminance(behind)].sort((a, b) => b - a);
      const ratio = (light + 0.05) / (dark + 0.05);
      if (ratio < 4.5) found.push(`« ${text} » à ${ratio.toFixed(2)}:1`);
    }

    const controls = [...root.querySelectorAll('button, a, input, textarea')].filter(visible);
    const floating = (element: Element) => ancestors(element).some((node) => ['fixed', 'sticky'].includes(getComputedStyle(node).position));
    const onItsCard = (element: Element) => new RegExp(cardActions).test(name(element));
    controls.forEach((control, index) => {
      const box = control.getBoundingClientRect();
      if (box.width < 43.5 || box.height < 43.5) found.push(`${name(control)} : ${Math.round(box.width)} × ${Math.round(box.height)}`);
      for (const other of controls.slice(index + 1)) {
        // Une action posée sur la photo ou la carte de son plat, un bouton flottant pendant le défilement.
        if (onItsCard(control) !== onItsCard(other) || floating(control) !== floating(other)) continue;
        const second = other.getBoundingClientRect();
        const width = Math.min(box.right, second.right) - Math.max(box.left, second.left);
        const height = Math.min(box.bottom, second.bottom) - Math.max(box.top, second.top);
        if (width > 1 && height > 1) found.push(`${name(control)} chevauche ${name(other)}`);
      }
    });
    if (document.documentElement.scrollWidth > window.innerWidth + 1) found.push('la page défile de côté');
    return [...new Set(found)];
  }, CARD_ACTIONS.source);
  expect(problems, screen).toEqual([]);
}

const runningAnimations = (page: Page) =>
  page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').map((animation) => (animation as CSSAnimation).animationName));

async function order(page: Page) {
  await page.getByRole('button', { name: /^Commander pour/ }).press('Enter');
  await expect(page.getByText('C’est parti !')).toBeVisible();
}

const requests = async (table: string) =>
  (await call<{ items: (Json & { table: { label: string }; type: { kind: string } })[] }>('GET', `${base}/requests?scope=active&pageSize=50`)).items.filter((item) => item.table.label === table);

async function visit(page: Page, table: string, landscape: boolean) {
  await expectReadableAndTouchable(page, 'carte');

  await page.getByRole('button', { name: /^Garba,/ }).click();
  await expectReadableAndTouchable(page, 'plat');
  await page.keyboard.press('Escape');

  for (const dish of ['Garba', 'Alloco poulet', 'Riz sauce graine']) await page.getByRole('button', { name: `Ajouter ${dish}`, exact: true }).first().click();
  await page.waitForTimeout(900);
  await expectReadableAndTouchable(page, 'plats choisis');
  if (!landscape) {
    await page.getByRole('button', { name: /^Voir la commande/ }).click();
    await expectReadableAndTouchable(page, 'commande');
  }
  await order(page);
  await expectReadableAndTouchable(page, 'commande envoyée');
  await page.getByRole('button', { name: landscape ? 'Continuer' : 'Retour à la carte' }).click();
  await page.getByRole('button', { name: /Envoyée/ }).click();
  await expectReadableAndTouchable(page, 'suivi');

  await page.getByRole('button', { name: 'Serveur', exact: true }).click();
  await expectReadableAndTouchable(page, 'appel');
  await page.getByRole('button', { name: 'Écrire un message' }).click();
  await page.getByRole('textbox', { name: 'Votre message' }).fill('Du piment');
  await page.getByRole('button', { name: 'Envoyer' }).click();
  await expect(page.getByText('Reçu par l’équipe')).toBeVisible();
  await expectReadableAndTouchable(page, 'message');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Serveur', exact: true }).click();
  await page.getByRole('button', { name: 'Appeler un serveur' }).click();
  await expect(page.getByRole('button', { name: 'Raccrocher' })).toBeVisible();
  await expectReadableAndTouchable(page, 'appel en attente');

  for (const item of await requests(table)) {
    for (const step of item.type.kind === 'order' ? ['prepare', 'resolve'] : ['accept', 'start', 'resolve']) await call('POST', `${base}/requests/${item.id}/${step}`, {});
  }
  await expect(page.getByRole('button', { name: 'Historique des commandes' })).toBeVisible();
  await expectReadableAndTouchable(page, 'commande servie');
  await page.getByRole('button', { name: 'Historique des commandes' }).click();
  await expectReadableAndTouchable(page, 'note');
  await page.getByRole('button', { name: /^Demander l’addition/ }).last().press('Enter');
  await expect(page.getByText('Le serveur arrive')).toBeVisible();
  await expectReadableAndTouchable(page, 'addition');

  const [bill] = await requests(table);
  await call('POST', `${base}/requests/${bill.id}/settle-bill`, {});
  await expect(page.getByText('Réglé', { exact: false }).first()).toBeVisible();
  const gift = page.getByRole('button', { name: 'Un cadeau à déballer' });
  await expect(gift).toBeVisible();
  await expectReadableAndTouchable(page, 'réglé');
  await gift.click();
  await expectReadableAndTouchable(page, 'cadeau emballé');
  await page.getByRole('button', { name: /^Déballer le cadeau/ }).press('Enter');
  await expect(page.getByText('Youpi !')).toBeVisible();
  await page.waitForTimeout(1500);
  await expectReadableAndTouchable(page, 'cadeau déballé');
}

test('CA-067-03, 04, 05 — téléphone : tout se lit et tout se touche, de la carte au règlement', async ({ browser }) => {
  const page = await open(browser, '1');
  for (const dish of ['Garba', 'Alloco poulet']) {
    await expect(page.getByRole('button', { name: new RegExp(`^${dish},`) })).toBeInViewport({ ratio: 1 });
    await expect(page.getByText(dish, { exact: true }).last()).toBeInViewport({ ratio: 1 });
  }
  await visit(page, '1', false);
  await page.context().close();
});

test('CA-067-04 — tablette à l’horizontale : tout se touche', async ({ browser }) => {
  const page = await open(browser, '2', TABLET);
  await visit(page, '2', true);
  await page.context().close();
});

test('CA-067-05 — la barre de commande laisse la place à la carte ; à 820 px la page ne défile pas de côté', async ({ browser }) => {
  const page = await open(browser, '3', { width: 360, height: 640 });
  await page.getByRole('button', { name: 'Ajouter Garba' }).click();
  const slider = page.getByRole('button', { name: /^Commander pour/ });
  await expect(slider).toBeVisible();
  await page.waitForTimeout(500);
  const height = await slider.evaluate((knob) => knob.closest('.bg-ink')!.getBoundingClientRect().height);
  expect(height).toBeLessThanOrEqual(128);
  await page.setViewportSize({ width: 820, height: 1180 });
  await expectReadableAndTouchable(page, 'tablette verticale');
  await page.context().close();
});

test('CA-067-06 — après cinq secondes, seul un appel en attente bouge', async ({ browser }) => {
  const page = await open(browser, '4');
  await page.getByRole('button', { name: 'Ajouter Garba' }).click();
  await order(page);
  await page.getByRole('button', { name: 'Retour à la carte' }).click();
  await expect(page.getByRole('button', { name: /Envoyée/ })).toBeVisible();
  await page.waitForTimeout(5000);
  expect(await runningAnimations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Serveur', exact: true }).click();
  await page.getByRole('button', { name: 'Appeler un serveur' }).click();
  await page.waitForTimeout(5000);
  expect(await runningAnimations(page)).toContain('call-wave');
  await page.context().close();
});

test('CA-067-01, 02 — la carte ne saute pas ; le bandeau attend trois secondes de coupure', async ({ browser }) => {
  const banner = 'Mise à jour automatique toutes les 5 secondes.';
  // Un appel déjà en cours à cette table s'affiche au-dessus de la carte dès l'ouverture.
  const neighbour = await open(browser, '3');
  await neighbour.getByRole('button', { name: 'Serveur', exact: true }).click();
  await neighbour.getByRole('button', { name: 'Appeler un serveur' }).click();
  await expect(neighbour.getByRole('button', { name: 'Raccrocher' })).toBeVisible();
  await neighbour.context().close();

  const slow = await (await browser.newContext({ viewport: PHONE, isMobile: true, hasTouch: true })).newPage();
  const network = await slow.context().newCDPSession(slow);
  await network.send('Network.enable');
  await network.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 });
  await network.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await slow.addInitScript((text) => {
    const seen = { shift: 0, banner: false };
    Object.assign(window, { seen });
    new PerformanceObserver((list) => list.getEntries().forEach((entry) => (seen.shift += (entry as unknown as { value: number }).value))).observe({ type: 'layout-shift', buffered: true });
    new MutationObserver(() => (seen.banner ||= document.body?.textContent?.includes(text) ?? false)).observe(document, { childList: true, subtree: true });
  }, banner);
  await slow.goto(urls['3']);
  await expect(slow.getByRole('button', { name: 'Ajouter Garba' })).toBeVisible();
  await expect(slow.getByText('Un serveur vient vers vous')).toBeVisible();
  await slow.waitForTimeout(3500);
  const seen = await slow.evaluate(() => (window as unknown as { seen: { shift: number; banner: boolean } }).seen);
  expect(seen.shift).toBeLessThan(0.05);
  expect(seen.banner).toBe(false);
  await slow.context().close();

  const cut = await (await browser.newContext({ viewport: PHONE, hasTouch: true })).newPage();
  let blocked = true;
  await cut.routeWebSocket(/socket\.io/, (socket) => void (blocked ? socket.close() : socket.connectToServer()));
  await cut.route(/socket\.io/, (route) => (blocked ? route.abort() : route.continue()));
  await cut.goto(urls['3']);
  await expect(cut.getByRole('button', { name: 'Ajouter Garba' })).toBeVisible();
  await expect(cut.getByText(banner)).toHaveCount(0);
  await expect(cut.getByText(banner)).toBeVisible({ timeout: 6000 });
  blocked = false;
  await expect(cut.getByText(banner)).toHaveCount(0, { timeout: 30_000 });
  await cut.context().close();
});
