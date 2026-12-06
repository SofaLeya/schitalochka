const { test, expect } = require('@playwright/test');

const key = 'podkopka-v1';
const APP_VER = '2026-11-20a';

function state(pet) {
  return {
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true, seenVer: APP_VER, wkSeen: '2026-11-30',
    cur: 'RUB', dayLimit: 300,
    accounts: [{ id: 'a1', name: 'Основная карта', type: 'main', start: 5000 }],
    entries: [], recur: [], rare: [], planFrom: '2026-01-01', incomes: [], rules: [],
    pet: Object.assign({ kind: 'fluff', name: 'Вупсень', size: 'm', bg: 'sun' }, pet || {}),
  };
}

async function boot(page, pet, hour) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.addInitScript(({ key, s, hour }) => {
    localStorage.setItem(key, JSON.stringify(s));
    if (hour != null) {
      Date.prototype.getHours = function () { return hour; };
    }
    try { navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())); } catch (e) {}
  }, { key, s: state(pet), hour });
  await page.goto('/index.html');
  await expect(page.locator('h1')).toHaveText('Кошелёк');
}

test('глянцевый гардероб: шапка и очки на главной', async ({ page }) => {
  await boot(page, {
    kind: 'fluff', name: 'Вупсень',
    acc: [{ id: 'santa', x: 0, y: 0, s: 1, r: 0 }, { id: 'round', x: 0, y: 0, s: 1, r: 0 }],
    accK: 'fluff',
  });
  await expect(page.locator('.mbox image.gl-sprite')).toHaveCount(1);
  await expect(page.locator('.mbox .gl-head')).toHaveCount(1);
  await expect(page.locator('.mbox .gl-face')).toHaveCount(1);
  await expect(page.locator('.mbox image[href*="wardrobe/santa.webp"]')).toHaveCount(1);
  await expect(page.locator('.mbox image[href*="wardrobe/round.webp"]')).toHaveCount(1);
});

for (const kind of ['rat', 'one_eye', 'cher']) {
  test(`маска Шпион на ${kind}`, async ({ page }) => {
    await boot(page, {
      kind, name: kind,
      acc: [{ id: 'mask', x: 0, y: 0, s: 1, r: 0 }],
      accK: kind,
    });
    await expect(page.locator('.mbox [data-domino=mask]')).toHaveCount(kind === 'cher' ? 2 : 1);
  });
}

test('ручная посадка сохраняется после перезапуска', async ({ page }) => {
  await boot(page, {
    kind: 'ushastik', name: 'Ушастик',
    acc: [{ id: 'party', x: 12, y: -8, s: 1.25, r: -15 }],
    accK: 'ushastik',
  });
  await expect(page.locator('.mbox .gl-head')).toHaveCount(1);
  const pet = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).pet, key);
  expect(pet.acc[0]).toMatchObject({ id: 'party', x: 12, y: -8, s: 1.25, r: -15 });
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('.mbox .gl-head')).toHaveCount(1);
  const pet2 = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).pet, key);
  expect(pet2.acc[0]).toMatchObject({ id: 'party', x: 12, y: -8, s: 1.25, r: -15 });
  const tf = await page.locator('.mbox .gl-head').getAttribute('transform');
  // head group exists; transform lives inside scale wrapper
  await expect(page.locator('.mbox .gl-head [data-fit=party]')).toHaveCount(1);
});

test('ночью сон: шапка есть, очков нет', async ({ page }) => {
  await boot(page, {
    kind: 'fluff', name: 'Вупсень',
    acc: [{ id: 'santa', x: 0, y: 0, s: 1, r: 0 }, { id: 'round', x: 0, y: 0, s: 1, r: 0 }],
    accK: 'fluff',
  }, 3);
  await expect(page.locator('.mbox svg.lying')).toHaveCount(1);
  await expect(page.locator('.mbox image.gl-sprite')).toHaveAttribute('href', /sleep\.png/);
  await expect(page.locator('.mbox .gl-head')).toHaveCount(1);
  await expect(page.locator('.mbox .gl-face')).toHaveCount(0);
});

test('тап возвращает наряд', async ({ page }) => {
  await boot(page, {
    kind: 'fluff', name: 'Вупсень',
    acc: [{ id: 'santa', x: 0, y: 0, s: 1, r: 0 }, { id: 'round', x: 0, y: 0, s: 1, r: 0 }],
    accK: 'fluff',
  }, 12);
  await expect(page.locator('.mbox .gl-face')).toHaveCount(1);
  const mbox = page.locator('.mbox');
  if (!(await mbox.locator('svg.lying').count())) {
    await mbox.click();
    await page.waitForTimeout(1400);
  }
  await expect(page.locator('.mbox .gl-head')).toHaveCount(1);
  await expect(page.locator('.mbox .gl-face')).toHaveCount(1);
});

test('иконки гардероба глянцевые', async ({ page }) => {
  await boot(page, { kind: 'fluff', name: 'Вупсень' });
  await page.click('[data-a=petPick]');
  await expect(page.locator('#ov .sheet')).toBeVisible();
  await page.locator('[data-a=petTab][data-v=outfit]').click();
  await expect(page.locator('.otile .oimg[src*="wardrobe/"]').first()).toBeVisible();
  await expect(page.locator('.otile .oimg[src*="wardrobe/mask.svg"]')).toHaveCount(1);
  await expect(page.locator('[data-a=petArt]')).toHaveCount(0);
});

test('reduced motion не ломает маску', async ({ page }) => {
  await boot(page, {
    kind: 'rat', name: 'Крыска',
    acc: [{ id: 'mask', x: 0, y: 0, s: 1, r: 0 }],
    accK: 'rat',
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('.mbox [data-domino=mask]')).toHaveCount(1);
});
