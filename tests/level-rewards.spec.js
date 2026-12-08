const { test, expect } = require('@playwright/test');

const key = 'podkopka-v1';

async function boot(page, stars, width) {
  await page.setViewportSize({ width, height: 740 });
  await page.clock.setFixedTime(new Date(2026, 11, 8, 12, 0));
  await page.route(url => !/^(localhost|127\.0\.0\.1)$/.test(url.hostname), route => route.abort());
  await page.addInitScript(({ key, stars }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true,
      cur: 'RUB', dayLimit: 300, g2Stars: stars, accounts: [{ id: 'm', name: 'Основная карта', type: 'main', start: 8000 }],
      entries: [], recur: [], incomes: [], rules: [], rare: [],
      pet: { kind: 'fluff', name: 'Вупсень', bg: 'sun', size: 'm', accK: 'fluff', acc: [{ id: 'halo', x: 2, y: -3, s: 1.1, r: 0 }] },
    }));
  }, { key, stars });
  await page.goto('/index.html');
  await page.locator('[data-a=petPick]').click();
  return page.getByRole('dialog');
}

for (const [stars, level, width] of [[2559, 8, 320], [2560, 9, 320], [3239, 9, 390], [3240, 10, 390]]) {
  test(`награды на границе с ${stars} ★: уровень ${level}`, async ({ page }) => {
    const dialog = await boot(page, stars, width);
    const save = dialog.getByRole('button', { name: 'Сохранить', exact: true });
    const readState = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
    await dialog.getByRole('tab', { name: 'Наряд' }).click();
    const beret = dialog.locator('.otile[data-v=moon-beret]');
    if (level < 9) await expect(beret).toContainText('ур. 9');
    else await expect(beret).not.toContainText('ур. 9');
    await beret.click();
    await expect(dialog.locator('#pvm [data-fit=moon-beret] image')).toHaveAttribute('href', /moon-beret\.svg$/);
    if (level < 9) {
      await expect(save).toBeDisabled();
      await beret.click();
      await expect(save).toBeEnabled();
    } else await expect(save).toBeEnabled();
    await dialog.getByRole('tab', { name: 'Фон' }).click();
    const bg = dialog.locator('.otile[data-v=observatory]');
    if (level < 10) await expect(bg).toContainText('ур. 10');
    else await expect(bg).not.toContainText('ур. 10');
    await bg.click();
    const preview = dialog.locator('#pvbg img');
    await expect(preview).toHaveAttribute('src', /observatory\.webp$/);
    await expect.poll(() => preview.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    if (level < 10) {
      await expect(save).toBeDisabled();
      await dialog.locator('.otile[data-v=sun]').click();
      await expect(save).toBeEnabled();
    }
    await save.click();
    await expect(dialog).toBeHidden();
    const state = await readState();
    expect(state.g2L).toBe(level);
    expect(state.g2Stars).toBe(stars);
    expect(state.pet.acc.map(x => x.id)).toEqual(level < 9 ? ['halo'] : ['halo', 'moon-beret']);
    expect(state.pet.acc[0]).toMatchObject({ id: 'halo', x: 2, y: -3, s: 1.1 });
    expect(state.pet.bg).toBe(level < 10 ? 'sun' : 'observatory');
    if (level === 10) {
      await page.reload();
      await expect(page.locator('.monster .mbgl img')).toHaveAttribute('src', /observatory\.webp$/);
      await expect(page.locator('.monster .mbox [data-fit=moon-beret] image')).toHaveCount(1);
      const star = page.locator('.monster .magic-light').first();
      await expect(star).toHaveCSS('animation-name', 'magic-shimmer');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(star).toHaveCSS('animation-name', 'none');
    }
  });
}
