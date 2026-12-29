import { expect, test, type Page } from '@playwright/test';
import { uniquePhone } from './unique-phone';

/** Spec 066 — page marketing, sur un téléphone de 360 px, avec l'API locale et ses formules. */
const PHONE = { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true };
const API = `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3090'}/api/v1/`;
const SECTIONS = [
  'Scanner, c’est commander.',
  'De la table à la caisse.',
  'Combien ça coûte ?',
  'Avant de commencer',
];
const knob = (page: Page) => page.getByRole('button', { name: /^Commander, 4/ });
const waiter = (page: Page) => page.getByTestId('marketing-serveur');
const planCards = (page: Page) => page.locator('#prix').getByRole('list', { name: 'Abonnement', exact: true }).locator('> li');
const eventCards = (page: Page) => page.locator('#prix').getByRole('list', { name: 'Événementiel' }).locator('> li');
const manager = (page: Page) => page.getByTestId('marketing-gerant');

async function dragKnob(page: Page, ratio: number) {
  await knob(page).scrollIntoViewIfNeeded();
  const box = (await knob(page).boundingBox())!;
  const track = (await knob(page).locator('..').boundingBox())!;
  const y = box.y + box.height / 2;
  const start = box.x + box.width / 2;
  await page.mouse.move(start, y);
  await page.mouse.down();
  await page.mouse.move(start + (track.width - box.width) * ratio, y, { steps: 8 });
  await page.mouse.up();
}

test.use(PHONE);

test('CA-066-01 — l’essentiel tient dans le premier écran', async ({ page }) => {
  await page.goto('/');
  const visible = [
    page.getByRole('heading', { level: 1 }),
    page.getByRole('link', { name: 'Créer mon établissement' }).first(),
    page.getByText('Essai gratuit : 3 jours, 10 commandes').first(),
    page.getByRole('link', { name: 'Se connecter' }),
  ];
  for (const target of visible) await expect(target).toBeInViewport({ ratio: 1 });
});

test('CA-066-02 — l’ancienne adresse mène à la connexion, puis à la page demandée', async ({ page, request }) => {
  const email = `marketing-${Date.now()}@example.test`;
  const password = 'Motdepasse-gerant-1';
  const registered = await request.post(`${API}auth/register`, {
    data: { organizationName: 'Vitrine SARL', establishmentName: 'Chez Vitrine', firstName: 'Awa', lastName: 'Koné', phone: uniquePhone(), email, password, acceptTerms: true },
  });
  expect(registered.ok()).toBe(true);

  await page.goto('/?next=/app/commandes');
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL((url) => url.pathname === '/app/commandes');

  await page.getByRole('button', { name: 'Mon compte' }).click();
  await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
  await expect(page).toHaveURL((url) => url.pathname === '/login');

  await page.goto('/?next=https://example.com/piege');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL((url) => url.origin === 'http://localhost:3004' && url.pathname.startsWith('/app'));
});

test('CA-066-03 — les deux boutons ouvrent l’inscription', async ({ page }) => {
  for (const position of ['first', 'last'] as const) {
    await page.goto('/');
    await page.getByRole('link', { name: 'Créer mon établissement' })[position]().click();
    await expect(page).toHaveURL(/\/inscription$/);
  }
});

test('CA-066-04 — WhatsApp s’ouvre sur TABILO, message écrit', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Écrire sur WhatsApp' }).first()).toHaveAttribute('href', /^https:\/\/wa\.me\/2250584777367\?text=Bonjour/);
});

test('CA-066-05 — les formules affichées sont celles de l’API', async ({ page, request }) => {
  const plans = (await (await request.get(`${API}plans`)).json()) as { name: string; monthlyPriceMinor: number }[];
  expect(plans.length).toBeGreaterThan(0);
  await page.goto('/');
  const cards = planCards(page);
  await expect(cards).toHaveCount(plans.length);
  for (const [index, plan] of plans.entries()) {
    await expect(cards.nth(index).getByRole('heading')).toHaveText(plan.name);
    expect((await cards.nth(index).innerText()).replace(/\s/g, '')).toContain(`${plan.monthlyPriceMinor}FCFA`);
  }
});

test('CA-066-17 — deux onglets : l’abonnement d’abord, l’événementiel au toucher et au clavier', async ({ page, request }) => {
  const offers = (await (await request.get(`${API}event-offers`)).json()) as { name: string; priceMinor: number }[];
  await page.goto('/');
  const prices = page.locator('#prix');
  await expect(prices.getByRole('radio', { name: 'Abonnement' })).toBeChecked();
  await expect(planCards(page).first()).toBeVisible();
  await expect(eventCards(page)).toHaveCount(0);

  await prices.getByText('Événementiel', { exact: true }).click();
  await expect(planCards(page)).toHaveCount(0);
  await expect(eventCards(page)).toHaveCount(offers.length);
  for (const [index, offer] of offers.entries()) {
    await expect(eventCards(page).nth(index).getByRole('heading')).toHaveText(offer.name);
    expect((await eventCards(page).nth(index).innerText()).replace(/\s/g, '')).toContain(`${offer.priceMinor}FCFA`);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

  await prices.getByRole('radio', { name: 'Événementiel' }).press('ArrowLeft');
  await expect(planCards(page).first()).toBeVisible();
  await prices.getByText('Événementiel', { exact: true }).click();
  await prices.getByRole('link', { name: 'Préparer mon événement' }).click();
  await expect(page).toHaveURL(/\/inscription\?type=evenement$/);
});

test('CA-066-07 — glisser la commande la fait arriver chez le serveur, puis en caisse, sans appeler l’API', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', (sent) => sent.url().includes('/api/') && calls.push(sent.url()));
  await page.goto('/');

  await dragKnob(page, 0.5);
  await expect(knob(page)).toBeVisible();
  await expect(waiter(page)).toContainText('Commande d’exemple');

  await dragKnob(page, 1);
  await expect(page.getByText('Commande envoyée au serveur')).toBeFocused();
  await waiter(page).scrollIntoViewIfNeeded();
  await expect(waiter(page)).toContainText('Votre commande, à l’instant');
  await manager(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await expect(manager(page)).toContainText('La table 4 a payé.');
  await expect(manager(page).locator('dd').nth(1)).toHaveText(/4\s?500/);
  await expect(manager(page).locator('dd').nth(2)).toHaveText(/^0/);
  expect(calls).toEqual([]);
});

test('CA-066-07 et CA-066-13 — Entrée envoie la commande, les dépliants s’ouvrent au clavier', async ({ page }) => {
  await page.goto('/');
  await knob(page).press('Enter');
  await expect(waiter(page)).toContainText('Votre commande, à l’instant');

  await page.locator('summary', { hasText: 'Comment mes clients paient-ils' }).press('Enter');
  await expect(page.getByText('Comme aujourd’hui, auprès de votre équipe')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
});

test('CA-066-08 — tout se lit sans JavaScript', async ({ browser }) => {
  const page = await (await browser.newContext({ ...PHONE, javaScriptEnabled: false })).newPage();
  await page.goto('/');
  for (const name of SECTIONS) await expect(page.getByRole('heading', { name })).toHaveCount(1);
  await expect(waiter(page)).toContainText('Alloco poulet');
  await expect(manager(page)).toContainText('Reste à encaisser');
  await expect(planCards(page).first()).toBeVisible();
  await page.locator('#prix').getByText('Événementiel', { exact: true }).click();
  await expect(eventCards(page).first()).toBeVisible();
  await page.locator('summary', { hasText: 'Comment mes clients paient-ils' }).click();
  await expect(page.getByText('Comme aujourd’hui, auprès de votre équipe')).toBeVisible();
  await page.getByRole('link', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.context().close();
});

test('CA-066-08 — en mouvement réduit, tout est en place dès le départ', async ({ browser }) => {
  const page = await (await browser.newContext({ ...PHONE, reducedMotion: 'reduce' })).newPage();
  await page.goto('/');
  for (const name of SECTIONS) await expect(page.getByRole('heading', { name })).toHaveCount(1);
  const running = await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length);
  expect(running).toBe(0);
  await page.context().close();
});

for (const width of [360, 820, 1440]) {
  test(`CA-066-09 — rien hors de l’écran à ${width} px`, async ({ browser }) => {
    const page = await (await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 1024 })).newPage();
    await page.goto('/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (width === 360) {
      for (const tab of ['Abonnement', 'Événementiel']) {
        await page.locator('#prix').getByText(tab, { exact: true }).click();
        const tooSmall = await page.locator('a, button, summary, fieldset label').evaluateAll((targets) => targets.filter((target) => target.checkVisibility() && target.getBoundingClientRect().height < 44).map((target) => target.textContent));
        expect(tooSmall).toEqual([]);
      }
    }
    await page.context().close();
  });
}

test('CA-066-14 — la page reste courte sur un téléphone', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('main section')).toHaveCount(4);
  const { height, words } = await page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    words: document.querySelector('main')!.innerText.split(/\s+/).length,
  }));
  expect(height).toBeLessThanOrEqual(3_600);
  expect(words).toBeLessThanOrEqual(200);
});

for (const width of [1024, 1440, 1920]) {
  test(`CA-066-15 — le contenu occupe 80 % de la largeur à ${width} px`, async ({ browser }) => {
    const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage();
    await page.goto('/');
    const widths = await page.locator('header > div, main > section:not(.bg-brand-soft), main > .bg-brand-soft > div, footer > div').evaluateAll((blocks) => blocks.map((block) => block.getBoundingClientRect().width));
    expect(widths).toHaveLength(6);
    for (const measured of widths) expect(measured / width).toBeCloseTo(0.8, 2);
    await page.context().close();
  });
}

test('CA-066-10 — sur un téléphone et un réseau lents, la page reste légère et rapide', async ({ page }) => {
  const network = await page.context().newCDPSession(page);
  await network.send('Network.enable');
  await network.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8 });
  await network.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let bytes = 0;
  network.on('Network.loadingFinished', ({ encodedDataLength }) => (bytes += encodedDataLength));
  await page.addInitScript(() => {
    const vitals = { lcp: 0, shift: 0 };
    Object.assign(window, { vitals });
    new PerformanceObserver((list) => list.getEntries().forEach((entry) => (vitals.lcp = entry.startTime))).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => (list.getEntries() as (PerformanceEntry & { value: number })[]).forEach((entry) => (vitals.shift += entry.value))).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  const { lcp, shift } = await page.evaluate(() => (window as unknown as { vitals: { lcp: number; shift: number } }).vitals);
  expect(lcp).toBeGreaterThan(0);
  expect(lcp).toBeLessThanOrEqual(2_500);
  expect(shift).toBeLessThanOrEqual(0.1);
  expect(bytes / 1024).toBeLessThanOrEqual(300);
});

test('CA-066-11 — le lien partagé porte une image, un titre et une description', async ({ page, request }) => {
  for (const path of ['/', '/inscription']) {
    await page.goto(path);
    const meta = (property: string) => page.locator(`meta[property="og:${property}"]`).getAttribute('content');
    expect(await meta('title')).toContain('vos clients commandent');
    expect(await meta('description')).toContain('Essai gratuit : 3 jours, 10 commandes');
    expect([await meta('image:width'), await meta('image:height')]).toEqual(['1200', '630']);
    const image = (await meta('image'))!;
    expect(image).toMatch(/^https?:\/\//);
    expect((await request.get(new URL(image).pathname)).headers()['content-type']).toBe('image/jpeg');
  }
});

test('CA-066-12 — sans nom de domaine, aucune page ne peut être indexée', async ({ page }) => {
  for (const path of ['/', '/inscription', '/cgu', '/confidentialite', '/login', '/t/inconnu', '/r/inconnu', '/plateforme']) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  }
});

test('CA-066-05 — les cartes des formules ont la même hauteur, module ouvert ou non', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const cards = planCards(page);
  await expect(cards.first()).toBeVisible();
  const heights = () => cards.evaluateAll((items) => new Set(items.map((item) => Math.round(item.getBoundingClientRect().height))).size);
  expect(await heights()).toBe(1);
  await cards.locator('summary').first().click();
  await expect(cards.locator('details[open]')).toHaveCount(1);
  expect(await heights()).toBe(1);
});

test('CA-066-07 — client, serveur et gérant : trois cartes de même hauteur, avant et après la commande', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const guest = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Le client' }) }).locator('h3 + div > div');
  const heights = async () => new Set(await Promise.all([guest, waiter(page), manager(page)].map(async (card) => Math.round((await card.boundingBox())!.height)))).size;
  await expect(knob(page)).toBeVisible();
  expect(await heights()).toBe(1);
  await knob(page).press('Enter');
  await expect(manager(page)).toContainText('La table 4 a payé.');
  await expect.poll(heights).toBe(1);
});

test('CA-066-16 — le chevalet QR suit le doigt, puis revient à sa place', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'networkidle' });
  const qr = page.getByAltText('Le chevalet QR posé sur la table 4');
  const home = (await qr.boundingBox())!;
  const x = home.x + home.width / 2;
  const y = home.y + home.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 420, y - 80, { steps: 5 });
  const distanceTo = async (dx: number, dy: number) => {
    const box = (await qr.boundingBox())!;
    return Math.hypot(box.x - home.x - dx, box.y - home.y - dy);
  };
  await expect.poll(() => distanceTo(420, -80)).toBeLessThan(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
  await page.mouse.up();
  await expect.poll(() => distanceTo(0, 0)).toBeLessThan(1);
});
