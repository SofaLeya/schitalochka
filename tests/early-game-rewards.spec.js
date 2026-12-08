const { test, expect } = require('@playwright/test');
const key = 'podkopka-v1';

async function boot(page, { width = 320, stars = 15, bg = 2, entries = [], motion = 'reduce' } = {}) {
  await page.setViewportSize({ width, height: 740 });
  await page.emulateMedia({ reducedMotion: motion });
  await page.clock.setFixedTime(new Date(2026, 11, 8, 12));
  await page.route(url => !/^(localhost|127\.0\.0\.1)$/.test(url.hostname), route => route.abort());
  await page.addInitScript(({ key, stars, bg, entries }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true,
      cur: 'RUB', dayLimit: 300, g2Stars: stars, g2L: Math.floor(Math.sqrt(stars / 40)) + 1,
      accounts: [{ id: 'm', name: 'Основная карта', type: 'main', start: 8000 }],
      entries, recur: [], incomes: [], rules: [], rare: [],
      pet: { kind: 'fluff', name: 'Вупсень', bg, size: 'm', accK: 'fluff', acc: [{ id: 'bow', x: 2, y: -3, s: 1.1, r: 0 }] },
    }));
  }, { key, stars, bg, entries });
  await page.goto('/index.html');
  return page.getByRole('dialog');
}

const state = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
const bgTile = (dialog, id) => dialog.locator(`[data-a=petBg][data-v="${id}"]`);
const save = dialog => dialog.getByRole('button', { name: 'Сохранить', exact: true });

async function record(page, type) {
  await page.locator('#tabs .plus').click();
  const dialog = page.getByRole('dialog');
  if (type !== 'Трата') await dialog.getByText(type, { exact: true }).click();
  await dialog.locator('#f_amt').fill('15');
  await dialog.locator('#f_cat').evaluate(select => {
    if (!select.value) select.value = [...select.options].find(option => option.value && option.value !== 'refund').value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await save(dialog).click();
  await expect(dialog).toBeHidden();
}

for (const [type, width] of [['Трата', 320], ['Доход', 390]]) {
  test(`первая запись: ${type}, ${width} px`, async ({ page }) => {
    const dialog = await boot(page, { width });
    await page.locator('.monster [data-a=petPick]').click();
    await dialog.getByRole('tab', { name: 'Фон' }).click();
    await expect(bgTile(dialog, 'cozy')).toContainText('первая запись');
    await bgTile(dialog, 'cozy').click();
    await expect(save(dialog)).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await record(page, type);
    const toast = page.locator('#toast');
    await expect(toast).toContainText('Открыт «Уютный уголок»');
    await expect(toast.getByRole('button', { name: 'Отменить' })).toBeVisible();
    await expect(page.locator('.monster .gl-fx')).toHaveCount(0);
    expect((await state(page)).pet.bg).toBe(2);
    expect((await state(page)).g2Stars).toBe(15);
    if (process.env.EARLY_SCREENSHOTS && width === 320) await toast.screenshot({ path: '/tmp/sch-first-reward-toast.png' });
    await toast.getByRole('button', { name: 'Примерить' }).click();
    await expect(dialog.getByRole('tab', { name: 'Фон' })).toHaveAttribute('aria-selected', 'true');
    const art = dialog.locator('#pvbg img');
    await expect(art).toHaveAttribute('src', /cozy\.webp$/);
    await expect.poll(() => art.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    await save(dialog).click();
    await expect(page.locator('.monster .mbgl img')).toHaveAttribute('src', /cozy\.webp$/);
    if (process.env.EARLY_SCREENSHOTS && width === 390) {
      await page.locator('#toast').evaluate(el => { el.hidden = true; });
      await page.setViewportSize({ width, height: 900 });
      await page.locator('.monster-panel').screenshot({ path: '/tmp/sch-cozy-reward.png' });
    }
    expect((await state(page)).pet.acc[0]).toMatchObject({ id: 'bow', x: 2, y: -3, s: 1.1 });
    await page.reload();
    await expect(page.locator('.monster .mbgl img')).toHaveAttribute('src', /cozy\.webp$/);
    await record(page, type);
    await expect(toast.getByRole('button', { name: 'Примерить' })).toHaveCount(0);
    expect((await state(page)).entries).toHaveLength(2);
  });
}

test('монстрик празднует первую запись, награда не ломает отмену', async ({ page }) => {
  await boot(page, { motion: 'no-preference' });
  await record(page, 'Трата');
  await expect(page.locator('.monster .gl-fx')).toHaveCount(3);
  await page.locator('#toast').getByRole('button', { name: 'Отменить' }).click();
  expect((await state(page)).entries).toHaveLength(0);
  expect((await state(page)).starterReward).toBe(true);
});

for (const [stars, id, label, left] of [[15, 'coin', 'Монетка', 25], [40, 'party', 'Колпак', 120], [2560, 'observatory', 'Обсерватория', 680]]) {
  test(`превью следующей награды: ${label}`, async ({ page }) => {
    const dialog = await boot(page, { stars });
    const reward = page.locator('.prog .next-reward');
    const before = (await state(page)).pet;
    await expect(reward).toContainText(label);
    await expect(reward).toContainText(`Ещё ${left} ★`);
    await expect(reward.locator('img')).toBeVisible();
    await reward.click();
    if (id === 'observatory') await expect(dialog.locator('#pvbg img')).toHaveAttribute('src', /observatory\.webp$/);
    else await expect(dialog.locator(`#pvm [data-fit=${id}]`)).toHaveCount(1);
    await expect(save(dialog)).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    expect((await state(page)).pet).toEqual(before);
  });
}

test('Долина сохраняется у тех, кто её уже использует; Космос доступен всем', async ({ page }) => {
  const dialog = await boot(page, { bg: 'starvalley', entries: [{ id: 'e0', type: 'e', date: '2026-12-07', amt: 10, cat: 'cafe', acc: 'm' }] });
  await expect(page.locator('.monster .mbgl img')).toHaveAttribute('src', /starvalley\.webp$/);
  await page.locator('.monster [data-a=petPick]').click();
  await dialog.getByRole('tab', { name: 'Фон' }).click();
  await expect(bgTile(dialog, 'starvalley')).toHaveClass(/\bon\b/);
  await expect(bgTile(dialog, 'cozy')).not.toHaveClass(/\blk\b/);
  await save(dialog).click();
  expect((await state(page)).pet.bg).toBe('starvalley');
  await page.locator('.monster [data-a=petPick]').click();
  await dialog.getByRole('tab', { name: 'Фон' }).click();
  await bgTile(dialog, 2).click();
  await save(dialog).click();
  await expect(page.locator('.monster .mbgl img')).toHaveAttribute('src', /space\.webp$/);
  await page.locator('.monster [data-a=petPick]').click();
  await dialog.getByRole('tab', { name: 'Фон' }).click();
  await expect(bgTile(dialog, 'starvalley')).toHaveCount(0);
});
