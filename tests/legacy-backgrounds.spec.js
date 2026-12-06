const { test, expect } = require('@playwright/test');
const { seed } = require('./helpers/ui-audit');

const scenes = ['sun', 'cloud', 'rain', 'dusk', 'night', 'snow', 'space'];
const asset = scene => `assets/legacy-backgrounds/${scene}.webp`;

test('Старые фоны в меню и на карточке используют одни изображения', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, () => { S.seenVer = APP_VER; S.pet.bg = 'rain'; S.pet.bgo = 65; });
  const pet = page.locator('.monster');
  await expect(pet.locator('.mbgl img')).toHaveAttribute('src', asset('rain'));
  await expect(pet.locator('.mbgl')).toHaveCSS('opacity', '0.65');
  await pet.getByRole('button', { name: 'Сменить' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('tab', { name: 'Фон' }).click();
  for (const scene of scenes) {
    const id = scene === 'space' ? 2 : scene;
    const tile = dialog.locator(`[data-a=petBg][data-v="${id}"]`);
    await expect(tile.locator('img')).toHaveAttribute('src', asset(scene));
    await expect.poll(() => tile.locator('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    await tile.click();
    await expect(dialog.locator('#pvbg img')).toHaveAttribute('src', asset(scene));
  }
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  const reopened = await context.newPage();
  await reopened.goto('/index.html');
  await expect(reopened.locator('.monster .mbgl img')).toHaveAttribute('src', asset('space'));
  await expect(reopened.locator('.monster .mbgl')).toHaveCSS('opacity', '0.65');
  const petSettings = await reopened.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).pet);
  expect(petSettings).toMatchObject({ bg: 2, bgo: 65 });
});

test('Авто выбирает WebP по времени, настроению и сезону', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 6, 1, 12));
  await seed(page, () => { S.seenVer = APP_VER; S.pet.bg = 1; });
  const autoScene = (mood, hour) => page.evaluate(([mood, hour]) => {
    window.__uiGo('home', null, `window.testStage = stage(${JSON.stringify(mood)}, ${hour}, 0)`);
    return new DOMParser().parseFromString(window.testStage, 'text/html').querySelector('.legacy-bg').getAttribute('src');
  }, [mood, hour]);
  for (const [mood, hour, scene] of [
    ['happy', 6, 'night'], ['happy', 12, 'sun'], ['ok', 12, 'cloud'],
    ['worried', 20, 'rain'], ['ok', 20, 'dusk'], ['sad', 23, 'night'],
  ]) {
    expect(await autoScene(mood, hour)).toBe(asset(scene));
  }
  await page.clock.setFixedTime(new Date(2026, 11, 1, 12));
  expect(await autoScene('happy', 12)).toBe(asset('snow'));
});

test('Кадрирование на трёх размерах и отключение движения', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await seed(page, () => { S.seenVer = APP_VER; S.pet.bg = 'snow'; });
  // The shared audit fixture freezes decorative animations for screenshots.
  await page.evaluate(() => {
    [...document.querySelectorAll('style')].find(style => style.textContent.includes('caret-color:transparent'))?.remove();
  });
  const layer = page.locator('.monster .legacy-ambient');
  await expect(layer).toBeVisible();
  expect(await layer.evaluate(el => el.getAnimations({ subtree: true }).length)).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(layer).toBeHidden();
  await page.evaluate(() => window.__uiGo('home', null, "localStorage.setItem('sch-motion','off');motionApply()"));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(layer).toBeHidden();
  for (const width of [320, 360, 393, 412, 480]) {
    await page.setViewportSize({ width, height: 740 });
    for (const size of ['s', 'm', 'l']) {
      const result = await page.evaluate(async ({ size, scenes }) => {
        const output = [];
        for (const scene of scenes) {
          window.__uiGo('home', null, `S.pet.size='${size}';S.pet.bg=${scene === 'space' ? 2 : JSON.stringify(scene)}`);
          const img = document.querySelector('.monster img.legacy-bg');
          await img.decode();
          const style = getComputedStyle(img);
          const box = img.getBoundingClientRect();
          const card = img.closest('.mbgl').getBoundingClientRect();
          output.push([img.getAttribute('src'), style.objectFit, box.width === card.width, box.height === card.height]);
        }
        return output;
      }, { size, scenes });
      expect(result, `${width} px, ${size}`).toEqual(scenes.map(scene => [asset(scene), 'cover', true, true]));
    }
  }
});
