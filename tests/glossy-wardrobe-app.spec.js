const { test, expect } = require('@playwright/test');

const key = 'podkopka-v1';
const APP_VER = '2026-11-20a';

function state(pet, extra) {
  return Object.assign({
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true, seenVer: APP_VER, wkSeen: '2026-11-30',
    cur: 'RUB', dayLimit: 300, g2L: 12, g2Stars: 40 * 11 * 11,
    accounts: [{ id: 'a1', name: 'Основная карта', type: 'main', start: 5000 }],
    entries: [], recur: [], rare: [], planFrom: '2026-01-01', incomes: [], rules: [],
    pet: Object.assign({ kind: 'fluff', name: 'Вупсень', size: 'm', bg: 'sun' }, pet || {}),
  }, extra || {});
}

async function boot(page, pet, hour) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.addInitScript(({ key, s, hour }) => {
    // не затирать сохранённый наряд при reload
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(s));
    if (hour != null) Date.prototype.getHours = function () { return hour; };
    try { navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())); } catch (e) {}
  }, { key, s: state(pet), hour });
  await page.goto('/index.html');
  await expect(page.locator('h1')).toHaveText('Кошелёк');
}

async function savePet(page) {
  await page.locator('#ov .sheet form button[type=submit]').click();
  await expect(page.locator('#ov .sheet')).toHaveCount(0);
}

test('старый профиль: шапка остаётся, маска не рисуется и данные не стираются', async ({ page }) => {
  await boot(page, {
    kind: 'fluff', name: 'Вупсень',
    acc: [{ id: 'santa', x: 0, y: 0, s: 1, r: 0 }, { id: 'mask', x: 0, y: 0, s: 1, r: 0 }],
    accK: 'fluff',
  }, 12);
  await expect(page.locator('.mbox .gl-head')).toHaveCount(1);
  await expect(page.locator('.mbox image[href*="wardrobe/santa.webp"]')).toHaveCount(1);
  await expect(page.locator('.mbox .gl-face')).toHaveCount(0);
  await expect(page.locator('.mbox [data-domino=mask]')).toHaveCount(0);
  const pet = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).pet, key);
  expect(pet.acc.map(a => a.id).sort()).toEqual(['mask', 'santa']);
});

test('в гардеробе из очков только 3D', async ({ page }) => {
  await boot(page, { kind: 'fluff', name: 'Вупсень' });
  await page.click('[data-a=petPick]');
  await expect(page.locator('#ov .sheet')).toBeVisible();
  await page.locator('[data-a=petTab][data-v=outfit]').click();
  await expect(page.locator('.otile[data-v=d3]')).toHaveCount(1);
  for (const id of ['mask', 'round', 'sun', 'heart', 'star']) {
    await expect(page.locator(`.otile[data-v=${id}]`)).toHaveCount(0);
  }
});

test('выбор 3D и сохранение после перезапуска', async ({ page }) => {
  // час дня: ночью очки скрыты (sleep), проверяем дневной рендер
  await boot(page, {
    kind: 'fluff', name: 'Вупсень',
    acc: [{ id: 'santa', x: 4, y: -6, s: 1.1, r: -8 }],
    accK: 'fluff',
  }, 12);
  await page.click('[data-a=petPick]');
  await expect(page.locator('#ov .sheet')).toBeVisible();
  await page.locator('[data-a=petTab][data-v=outfit]').click();
  await page.locator('.otile[data-v=d3]').click();
  await savePet(page);
  await expect(page.locator('.mbox .gl-head')).toHaveCount(1);
  await expect(page.locator('.mbox .gl-face')).toHaveCount(1);
  await expect(page.locator('.mbox image[href*="wardrobe/d3.webp"]')).toHaveCount(1);
  const pet = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).pet, key);
  expect(pet.acc.some(a => a.id === 'd3')).toBe(true);
  expect(pet.acc.some(a => a.id === 'santa')).toBe(true);
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('.mbox image[href*="wardrobe/d3.webp"]')).toHaveCount(1);
  await expect(page.locator('.mbox image[href*="wardrobe/santa.webp"]')).toHaveCount(1);
});

test('сохранение с маской в профиле не стирает её из storage', async ({ page }) => {
  await boot(page, {
    kind: 'rat', name: 'Крыска',
    acc: [{ id: 'party', x: 0, y: 0, s: 1, r: 0 }, { id: 'mask', x: 0, y: 0, s: 1, r: 0 }],
    accK: 'rat',
  });
  await page.click('[data-a=petPick]');
  await expect(page.locator('#ov .sheet')).toBeVisible();
  await savePet(page);
  const pet = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).pet, key);
  expect(pet.acc.map(a => a.id).sort()).toEqual(['mask', 'party']);
  await expect(page.locator('.mbox .gl-face')).toHaveCount(0);
  await expect(page.locator('.mbox .gl-head')).toHaveCount(1);
});

test('две шапки + маска: 3D сохраняется, маска остаётся в storage вне лимита 3', async ({ page }) => {
  await boot(page, {
    kind: 'fluff', name: 'Вупсень',
    acc: [
      { id: 'santa', x: 3, y: -5, s: 1.05, r: -6 },
      { id: 'party', x: 8, y: -10, s: 1.2, r: -12 },
      { id: 'mask', x: 2, y: 4, s: 0.95, r: 7 },
    ],
    accK: 'fluff',
  }, 12);
  await expect(page.locator('.mbox .gl-head')).toHaveCount(2);
  await expect(page.locator('.mbox .gl-face')).toHaveCount(0);
  await page.click('[data-a=petPick]');
  await expect(page.locator('#ov .sheet')).toBeVisible();
  await page.locator('[data-a=petTab][data-v=outfit]').click();
  await page.locator('.otile[data-v=d3]').click();
  await savePet(page);
  await expect(page.locator('.mbox image[href*="wardrobe/santa.webp"]')).toHaveCount(1);
  await expect(page.locator('.mbox image[href*="wardrobe/party.webp"]')).toHaveCount(1);
  await expect(page.locator('.mbox image[href*="wardrobe/d3.webp"]')).toHaveCount(1);
  await expect(page.locator('.mbox .gl-face')).toHaveCount(1);
  await expect(page.locator('.mbox [data-domino=mask]')).toHaveCount(0);
  let pet = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).pet, key);
  expect(pet.acc.map(a => a.id).sort()).toEqual(['d3', 'mask', 'party', 'santa']);
  expect(pet.acc.find(a => a.id === 'mask')).toMatchObject({ x: 2, y: 4, s: 0.95, r: 7 });
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('.mbox image[href*="wardrobe/santa.webp"]')).toHaveCount(1);
  await expect(page.locator('.mbox image[href*="wardrobe/party.webp"]')).toHaveCount(1);
  await expect(page.locator('.mbox image[href*="wardrobe/d3.webp"]')).toHaveCount(1);
  await expect(page.locator('.mbox .gl-face')).toHaveCount(1);
  await expect(page.locator('.mbox [data-domino=mask]')).toHaveCount(0);
  pet = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).pet, key);
  expect(pet.acc.map(a => a.id).sort()).toEqual(['d3', 'mask', 'party', 'santa']);
  expect(pet.acc.find(a => a.id === 'mask')).toMatchObject({ x: 2, y: 4, s: 0.95, r: 7 });
});

test('ручная посадка шапки сохраняется', async ({ page }) => {
  await boot(page, {
    kind: 'ushastik', name: 'Ушастик',
    acc: [{ id: 'party', x: 12, y: -8, s: 1.25, r: -15 }],
    accK: 'ushastik',
  });
  await expect(page.locator('.mbox .gl-head [data-fit=party]')).toHaveCount(1);
  await page.reload({ waitUntil: 'networkidle' });
  const pet = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).pet, key);
  expect(pet.acc[0]).toMatchObject({ id: 'party', x: 12, y: -8, s: 1.25, r: -15 });
});

test('сон: шапка есть, 3D скрыты', async ({ page }) => {
  await boot(page, {
    kind: 'fluff', name: 'Вупсень',
    acc: [{ id: 'santa', x: 0, y: 0, s: 1, r: 0 }, { id: 'd3', x: 0, y: 0, s: 1, r: 0 }],
    accK: 'fluff',
  }, 3);
  await expect(page.locator('.mbox svg.lying')).toHaveCount(1);
  await expect(page.locator('.mbox .gl-head')).toHaveCount(1);
  await expect(page.locator('.mbox .gl-face')).toHaveCount(0);
});
