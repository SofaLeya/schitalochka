const { test, expect } = require('@playwright/test');

const key = 'podkopka-v1';
const APP_VER = '2026-11-20a';
const IDS = ['fluff','puff','slime','rat','mouse','frog','duck','cat','skel','skelf','straw','cher'];

async function boot(page, pet) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.addInitScript(({ key, APP_VER, pet }) => {
    // не затирать профиль при reload — иначе проверка сохранения бессмысленна
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify({
        v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true, seenVer: APP_VER,
        cur: 'RUB', dayLimit: 300,
        accounts: [{ id: 'a1', name: 'Основная карта', type: 'main', start: 5000 }],
        entries: [], recur: [], rare: [], planFrom: '2026-01-01', incomes: [], rules: [],
        pet: Object.assign({ kind: 'fluff', name: 'Копейка', size: 'm' }, pet || {}),
      }));
    }
    try { navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())); } catch (e) {}
  }, { key, APP_VER, pet });
  await page.goto('/index.html');
  await expect(page.locator('h1')).toHaveText('Кошелёк');
  await expect(page.getByText('Что нового')).toHaveCount(0);
}

test('классика по умолчанию; пиксель сохраняется и не ломает kind/имя', async ({ page }) => {
  await boot(page, { kind: 'fluff', name: 'Вупсень' });
  await expect(page.locator('.mbox image.px-sprite, .mbox .px-sprite')).toHaveCount(0);

  await page.click('[data-a=petPick]');
  await expect(page.locator('[data-a=petArt][data-v=pixel]')).toBeVisible();
  await page.click('[data-a=petArt][data-v=pixel]');
  await page.locator('#ov form#fm button[type=submit], #ov button:has-text("Сохранить")').last().click();
  await expect(page.locator('.mbox image.px-sprite')).toHaveCount(1);
  await expect(page.locator('.mbox image.px-sprite')).toHaveAttribute('href', /assets\/pixel\/idle\/fluff\.png/);

  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).pet, key);
  expect(saved.art).toBe('pixel');
  expect(saved.kind).toBe('fluff');
  expect(saved.name).toBe('Вупсень');

  await page.evaluate(async () => {
    const rs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(rs.map(r => r.unregister()));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('h1')).toHaveText('Кошелёк');
  await expect(page.locator('.mbox image.px-sprite')).toHaveCount(1);
  const again = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).pet, key);
  expect(again.art).toBe('pixel');
  expect(again.kind).toBe('fluff');
  expect(again.name).toBe('Вупсень');
});

test('старый профиль без pet.art → классика', async ({ page }) => {
  await boot(page, { kind: 'skelf', name: 'Скелетесса' });
  await expect(page.locator('.mbox image.px-sprite')).toHaveCount(0);
  const pet = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).pet, key);
  expect(pet.art == null || pet.art === 'classic').toBeTruthy();
});

test('все 12 pixel idle отдают 200', async ({ page }) => {
  await boot(page, { kind: 'fluff', art: 'pixel' });
  for (const id of IDS) {
    const res = await page.request.get(`/assets/pixel/idle/${id}.png`);
    expect(res.status(), id).toBe(200);
  }
});

test('предпочтение pixel остаётся в localStorage (офлайн-профиль)', async ({ page, context }) => {
  await boot(page, { kind: 'puff', art: 'pixel', name: 'Пушок' });
  await expect(page.locator('.mbox image.px-sprite')).toHaveCount(1);
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  expect(JSON.parse(before).pet.art).toBe('pixel');
  await context.setOffline(true);
  const after = await page.evaluate((key) => localStorage.getItem(key), key);
  expect(JSON.parse(after).pet.art).toBe('pixel');
  expect(JSON.parse(after).pet.kind).toBe('puff');
  expect(JSON.parse(after).pet.name).toBe('Пушок');
  await context.setOffline(false);
});

test('пиксель: тап вешает rx-класс; reduced motion не ломает разметку', async ({ page }) => {
  await boot(page, { kind: 'fluff', art: 'pixel', name: 'Вупсень' });
  const mbox = page.locator('.mbox');
  await expect(mbox.locator('image.px-sprite')).toHaveCount(1);
  await mbox.click();
  await page.waitForTimeout(80);
  expect(/rx\d/.test((await mbox.getAttribute('class')) || '')).toBeTruthy();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(async () => {
    const rs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(rs.map(r => r.unregister()));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('.mbox image.px-sprite')).toHaveCount(1);
});
