import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { uniquePhone } from './unique-phone';

/** Spec 061 — socle de l'interface : tailles au doigt, durées, squelettes, clavier. */
const OWNER = { email: `socle-${Date.now()}@example.test`, password: 'Motdepasse-gerant-1' };
const PHONE = { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, locale: 'fr-FR' };
const DESK = { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' };

let desk: Page;
let phone: Page;

async function signIn(browser: Browser, options: Parameters<Browser['newContext']>[0]): Promise<Page> {
  const page = await (await browser.newContext(options)).newPage();
  await page.goto('/login');
  await page.getByLabel(/e-mail/i).fill(OWNER.email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(OWNER.password);
  await page.getByRole('button', { name: /connecter/i }).click();
  await expect(page).toHaveURL(/\/app\//);
  return page;
}

const heightOf = (target: Locator) => target.evaluate((element) => element.getBoundingClientRect().height);

/** Surface qui répond au doigt, zones étendues comprises. */
const touchHeight = (target: Locator) =>
  target.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const x = box.left + box.width / 2;
    let height = 0;
    for (let y = box.top - 20; y <= box.bottom + 20; y += 1) if (element.contains(document.elementFromPoint(x, y))) height += 1;
    return height;
  });

const runningAnimations = (page: Page) =>
  page.evaluate(() =>
    document.getAnimations().map((animation) => ({
      name: (animation as CSSAnimation).animationName,
      duration: animation.effect!.getComputedTiming().duration,
      iterations: animation.effect!.getComputedTiming().iterations,
    })),
  );

const animationOf = (target: Locator) =>
  target.evaluate((element) => {
    const { animationName, animationDuration, animationDelay, animationIterationCount } = getComputedStyle(element);
    return { animationName, animationDuration, animationDelay, animationIterationCount };
  });

test.beforeAll(async ({ browser }) => {
  desk = await (await browser.newContext(DESK)).newPage();
  await desk.goto('/inscription');
  await desk.getByLabel('Entreprise').fill('Socle SARL');
  await desk.getByLabel('Nom de l’établissement').fill('Chez Socle');
  await desk.getByRole('button', { name: 'Suivant' }).click();
  await desk.getByLabel('Prénom').fill('Aya');
  await desk.getByLabel('Nom', { exact: true }).fill('Koné');
  await desk.getByLabel('Téléphone').fill(uniquePhone());
  await desk.getByLabel('Adresse e-mail').fill(OWNER.email);
  await desk.getByLabel('Mot de passe', { exact: true }).fill(OWNER.password);
  await desk.getByRole('checkbox', { name: /J’accepte les conditions/ }).check();
  await desk.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(desk).toHaveURL(/\/app\/tables/);
  await desk.getByRole('button', { name: 'Créer une zone' }).click();
  await desk.getByLabel('Nom de la zone').fill('Salle');
  await desk.getByRole('button', { name: 'Créer la zone' }).click();
  await desk.getByRole('button', { name: 'Nouvelle table' }).click();
  await desk.getByLabel('Nom ou numéro').fill('1');
  await desk.getByRole('button', { name: 'Créer la table' }).click();
  await expect(desk.getByRole('button', { name: /^Table 1,/ })).toBeVisible();
  phone = await signIn(browser, PHONE);
});

test('CA-061-02 — un bouton désactivé ne ressemble pas à un bouton actif', async () => {
  await desk.goto('/app/tables');
  const active = desk.getByRole('button', { name: 'Nouvelle table' });
  const background = (target: Locator) => target.evaluate((element) => getComputedStyle(element).backgroundColor);
  await expect(active).toBeEnabled();
  await expect.poll(() => background(active)).toBe('rgb(27, 25, 23)');
  await active.evaluate((element: HTMLButtonElement) => {
    element.disabled = true;
  });
  await expect.poll(() => background(active)).toBe('rgb(228, 223, 214)');
});

test('CA-061-03, 05 — au doigt, 44 px au moins et 16 px à la saisie', async () => {
  for (const path of ['tables', 'equipe', 'parametres', 'dashboard', 'statistiques', 'demandes']) {
    await phone.goto(`/app/${path}`);
    await expect(phone.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(phone.getByRole('status').filter({ hasText: 'Chargement…' })).toHaveCount(0);
    const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
    for (const tab of await phone.getByRole('tab').all()) expect(await heightOf(tab), path).toBeGreaterThanOrEqual(44);
  }

  await phone.goto('/app/tables');
  const create = phone.getByRole('button', { name: 'Nouvelle table' });
  expect(await heightOf(create)).toBeGreaterThanOrEqual(44);
  await phone.getByRole('button', { name: 'Autres actions' }).click();
  await expect(phone.getByRole('menuitem', { name: 'Imprimer les QR codes' })).toBeVisible();
  expect(await heightOf(phone.getByRole('menuitem', { name: 'Imprimer les QR codes' }))).toBeGreaterThanOrEqual(43);
  await phone.keyboard.press('Escape');
  await phone.getByRole('button', { name: 'Filtrer' }).click();
  expect(await heightOf(phone.getByRole('combobox', { name: 'Zone' }))).toBeGreaterThanOrEqual(44);
  await phone.getByRole('button', { name: 'Fermer' }).click();
  await expect(phone.getByRole('dialog')).toHaveCount(0);
  await create.click();
  const field = phone.getByLabel('Nom ou numéro');
  expect(await heightOf(field)).toBeGreaterThanOrEqual(44);
  expect(await field.evaluate((element) => getComputedStyle(element).fontSize)).toBe('16px');
  expect(await heightOf(phone.getByRole('button', { name: 'Fermer' }))).toBeGreaterThanOrEqual(44);
  await phone.getByRole('button', { name: 'Annuler' }).click();
  await expect(phone.getByRole('dialog')).toHaveCount(0);

  await phone.goto('/app/equipe');
  await phone.getByRole('button', { name: /^Aya Koné/ }).or(phone.getByRole('row', { name: /^Aya Koné/ })).first().click();
  const toggle = phone.getByRole('switch').first();
  await toggle.scrollIntoViewIfNeeded();
  expect(await touchHeight(toggle)).toBeGreaterThanOrEqual(43);
});

test('CA-061-04 — à la souris, le petit bouton mesure 36 px et les actions tiennent sur une ligne', async () => {
  await desk.goto('/app/tables');
  const actions = [desk.getByRole('button', { name: 'Zones' }), desk.getByRole('link', { name: 'Imprimer les QR codes' }), desk.getByRole('button', { name: 'Nouvelle table' })];
  const tops = await Promise.all(actions.map(async (action) => (await action.boundingBox())!.y));
  expect(new Set(tops).size).toBe(1);
  await desk.getByRole('button', { name: /^Table 1,/ }).click();
  expect(await heightOf(desk.getByRole('button', { name: 'QR code' }))).toBe(36);
  await desk.keyboard.press('Escape');
  await expect(desk.getByRole('dialog')).toHaveCount(0);
});

test('CA-061-06 — changer de page est un fondu de 160 ms, sans cascade', async () => {
  await desk.getByRole('link', { name: 'Commandes' }).click();
  await expect(desk.getByRole('heading', { level: 1, name: 'Commandes' })).toBeVisible();
  const page = desk.locator('[data-espace="gestion"] > div').filter({ has: desk.getByRole('heading', { level: 1 }) });
  expect(await animationOf(page)).toMatchObject({ animationName: 'fade-in', animationDuration: '0.16s', animationDelay: '0s' });
  await desk.getByRole('link', { name: 'Tables', exact: true }).click();
  await expect(desk.getByRole('button', { name: /^Table 1,/ })).toBeVisible();
  expect((await runningAnimations(desk)).filter((animation) => animation.name === 'item-in')).toEqual([]);
});

test('CA-061-07 — la fiche de table glisse en 280 ms et repart en 150 ms', async () => {
  await desk.getByRole('button', { name: /^Table 1,/ }).click();
  const sheet = desk.getByRole('dialog');
  expect(await animationOf(sheet)).toMatchObject({ animationName: 'slide-in-right', animationDuration: '0.28s' });
  await sheet.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
  const exit = desk.evaluate(
    () =>
      new Promise((resolve) => {
        document.addEventListener('animationstart', (event) => {
          const target = event.target as HTMLElement;
          if (target.getAttribute('role') === 'dialog') resolve([event.animationName, getComputedStyle(target).animationDuration]);
        });
      }),
  );
  await sheet.getByRole('button', { name: 'Fermer' }).click();
  expect(await exit).toEqual(['slide-out-right', '0.15s']);
  await expect(sheet).toHaveCount(0);
  await desk.getByRole('button', { name: /^Table 1,/ }).click();
  await expect(sheet).toBeVisible();
  await desk.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
});

test('CA-061-08 — un retard pulse trois fois puis garde un anneau fixe', async () => {
  const sample = desk.getByRole('button', { name: /^Table 1,/ });
  await sample.evaluate((element) => element.classList.add('animate-attention'));
  expect(await animationOf(sample)).toMatchObject({ animationName: 'attention-ring', animationIterationCount: '3', animationDuration: '0.8s' });
  await sample.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
  expect(await sample.evaluate((element) => getComputedStyle(element).boxShadow)).toContain('rgb(214, 44, 31) 0px 0px 0px 2px');
});

test('CA-061-09, 10 — squelette après 200 ms, jamais sur une réponse rapide', async () => {
  const screens: [string, RegExp][] = [
    ['commandes', /\/requests/],
    ['tables', /\/tables/],
    ['dashboard', /\/live/],
    ['carte', /\/menu/],
    ['statistiques', /\/analytics|\/report/],
  ];
  const topUnderTitle = () =>
    desk.evaluate(() => {
      const header = document.querySelector('h1')?.closest('header');
      return header?.nextElementSibling ? Math.round(header.nextElementSibling.getBoundingClientRect().top) : null;
    });
  for (const [path, api] of screens) {
    let release = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    await desk.route(api, async (route) => {
      if (['fetch', 'xhr'].includes(route.request().resourceType())) await released;
      await route.continue();
    });
    await desk.goto(`/app/${path}`);
    const skeleton = desk.locator('.delayed-show', { has: desk.locator('.animate-pulse') }).first();
    await expect(skeleton, path).toBeVisible();
    expect((await animationOf(skeleton)).animationDelay, path).toBe('0.2s');
    const before = await topUnderTitle();
    release();
    await expect(skeleton, path).toHaveCount(0);
    await expect(desk.getByRole('heading', { level: 1 }), path).toBeVisible();
    if (before !== null) expect(await topUnderTitle(), path).toBe(before);
    await desk.unrouteAll({ behavior: 'wait' });
  }

  const mostVisible = desk.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let most = 0;
        const until = performance.now() + 1000;
        const look = () => {
          document.querySelectorAll('.delayed-show').forEach((element) => {
            most = Math.max(most, Number(getComputedStyle(element).opacity));
          });
          if (performance.now() < until) requestAnimationFrame(look);
          else resolve(most);
        };
        look();
      }),
  );
  await desk.getByRole('link', { name: 'Tables', exact: true }).click();
  expect(await mostVisible).toBe(0);
});

test('CA-061-11 — la console a les formes du restaurant', async () => {
  await desk.goto('/plateforme');
  const radius = (target: Locator) => target.evaluate((element) => parseFloat(getComputedStyle(element).borderRadius));
  expect(await radius(desk.getByLabel('Mot de passe', { exact: true }))).toBe(12);
  expect(await radius(desk.getByRole('button', { name: 'Se connecter' }))).toBeGreaterThan(100);
});

test('CA-061-12 — les flèches changent d’onglet et le focus se voit', async () => {
  await desk.goto('/app/equipe');
  await desk.getByRole('tab', { name: 'Membres' }).focus();
  await desk.keyboard.press('ArrowRight');
  const roles = desk.getByRole('tab', { selected: true });
  await expect(roles).not.toHaveText('Membres');
  await expect(roles).toBeFocused();
  expect(await roles.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe('solid');
  await desk.keyboard.press('Home');
  await expect(desk.getByRole('tab', { name: 'Membres' })).toHaveAttribute('aria-selected', 'true');
});

test('CA-061-14 — mouvement réduit : rien ne tourne', async () => {
  await desk.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['dashboard', 'commandes', 'tables']) {
    await desk.goto(`/app/${path}`);
    await expect(desk.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(desk.getByRole('status').filter({ hasText: 'Chargement…' })).toHaveCount(0);
    expect((await runningAnimations(desk)).filter((animation) => Number(animation.duration) > 1 || animation.iterations !== 1), path).toEqual([]);
  }
  await desk.emulateMedia({ reducedMotion: null });
});
