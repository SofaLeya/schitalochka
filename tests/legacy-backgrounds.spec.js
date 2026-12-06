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
  const front = page.locator('.monster .legacy-foreground');
  await expect(layer).toBeVisible();
  await expect(front).toBeVisible();
  expect(await layer.evaluate(el => el.getAnimations({ subtree: true }).length)).toBeGreaterThan(0);
  expect(await front.evaluate(el => el.getAnimations({ subtree: true }).length)).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(layer).toBeHidden();
  await expect(front).toBeHidden();
  await page.evaluate(() => window.__uiGo('home', null, "localStorage.setItem('sch-motion','off');motionApply()"));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(layer).toBeHidden();
  await expect(front).toBeHidden();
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


async function visibleChangedPixels(page, first, second) {
  return page.evaluate(async frames => {
    async function pixels(frame) {
      const img = new Image();
      img.src = 'data:image/png;base64,' + frame;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    const [a, b] = await Promise.all(frames.map(pixels));
    let n = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i]-b[i]) >= 12 || Math.abs(a[i+1]-b[i+1]) >= 12 ||
          Math.abs(a[i+2]-b[i+2]) >= 12) n++;
    }
    return n;
  }, [first.toString('base64'), second.toString('base64')]);
}

for (const scene of scenes) {
  test(`Живые эффекты ${scene} видны на целой карточке, 320–480 px`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.clock.setFixedTime(new Date(2026, 11, 1, 12));
    await seed(page, () => { S.seenVer = APP_VER; S.pet.bgo = 100; });
    // The audit stylesheet is not guaranteed to survive document initialization.
    // Replace it if present, then explicitly stabilize everything except the weather layers.
    await page.evaluate(() => {
      [...document.querySelectorAll('style')].find(el => el.textContent.includes('caret-color:transparent'))?.remove();
    });
    await page.addStyleTag({ content: 'html,body{font-family:Arial,Helvetica,sans-serif!important;caret-color:transparent!important}.monster .mstage,.monster .mstage *,.monster .mt,.monster .mt *{animation-play-state:paused!important;transition:none!important}' });
    const card = page.locator('.monster');
    const setPhase = fraction => card.evaluate(async (el, fraction) => {
      const layers = [...el.querySelectorAll('.legacy-ambient,.legacy-foreground')];
      const animations = layers.flatMap(layer => layer.getAnimations({ subtree: true }));
      await Promise.all(animations.map(async (a,i) => {
        await a.ready;
        a.pause();
        await a.ready;
        const { duration, delay } = a.effect.getTiming();
        a.currentTime = (1 + ((fraction+i*.173)%1))*duration + delay;
      }));
      return animations.length;
    }, fraction);
    for (const width of [320, 393, 480]) {
      await page.setViewportSize({ width, height: 900 });
      for (const size of ['s','m','l']) {
        await page.evaluate(({scene,size}) => window.__uiGo('home', null,
          `S.pet.size='${size}';S.pet.bg=${scene==='space'?2:JSON.stringify(scene)}`), {scene,size});
        await card.locator('img.legacy-bg').evaluate(img => img.decode());
        await expect(card.locator('.mbox svg')).toBeVisible();
        await expect(card.locator('.mt .bub')).toBeVisible();
        await expect(card.getByRole('button', { name: 'Сменить' })).toBeVisible();
        await expect(card.locator('.legacy-foreground')).toHaveCSS('pointer-events','none');
        await card.scrollIntoViewIfNeeded();
        expect(await setPhase(.12)).toBeGreaterThanOrEqual(10);
        const first = await card.screenshot({ scale: 'css' });
        await setPhase(.62);
        const second = await card.screenshot({ scale: 'css' });
        expect(await visibleChangedPixels(page, first, second), `${scene}, ${width}px, ${size}`).toBeGreaterThan(65);
      }
    }
    // A routine repaint of the wallet must preserve both animation layers.
    const preserved = await card.evaluate(el => {
      const back = el.querySelector('.legacy-ambient');
      const front = el.querySelector('.legacy-foreground');
      window.__uiGo('home', null);
      return back === document.querySelector('.monster .legacy-ambient') &&
        front === document.querySelector('.monster .legacy-foreground');
    });
    expect(preserved).toBe(true);
    await page.evaluate(() => window.__uiGo('home', null, 'S.pet.bgo=0'));
    await expect(card.locator('.legacy-ambient,.legacy-foreground')).toHaveCount(0);
  });
}
