const { test, expect } = require('@playwright/test');
const { seed, pageOverflowX, sheetOverflowX } = require('./helpers/ui-audit');

const storageKey = 'podkopka-v1';
const magicBackgrounds = ['kingdom', 'wizard', 'starvalley', 'forest', 'clouddream', 'crystal'];
const legacyBackgrounds = ['1', 'sun', 'cloud', 'rain', 'dusk', 'night', 'snow', '2', '0'];
const themes = ['fluff', 'puff', 'slime', 'rat', 'mouse', 'frog', 'duck', 'cat', 'skel', 'skelf', 'straw', 'cher'];

async function allImagesLoaded(scope) {
  const images = scope.locator('img');
  expect(await images.count()).toBeGreaterThan(0);
  await expect.poll(() => images.evaluateAll(nodes => nodes.filter(img => !img.complete || !img.naturalWidth).map(img => img.src))).toEqual([]);
}

test('Сказочные фоны загружаются, сохраняются и не вытесняют старые', async ({ page, context }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 740 });
  await seed(page, () => { S.seenVer = APP_VER; });
  const pet = page.locator('.monster');
  await pet.getByRole('button', { name: 'Сменить' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('tab', { name: 'Фон' }).click();
  const tiles = dialog.locator('[data-a=petBg], [data-a=petBgPick]');
  expect(await tiles.count()).toBe(19);
  const clipped = await tiles.evaluateAll(nodes => nodes.filter(tile => {
    const label = tile.lastElementChild;
    const text = document.createRange();
    text.selectNodeContents(label);
    const rect = tile.getBoundingClientRect();
    return [...text.getClientRects()].some(line => line.left < rect.left || line.right > rect.right);
  }).map(tile => tile.dataset.v));
  expect(clipped).toEqual([]);
  for (const id of legacyBackgrounds) {
    await tiles.and(dialog.locator(`[data-v="${id}"]`)).click();
    await expect(dialog.locator('#pvbg .mbg')).toHaveCount(id === '0' ? 0 : 1);
  }
  await expect(tiles.and(dialog.locator('[data-v=starvalley]'))).toHaveCount(0);
  for (const id of magicBackgrounds.filter(id => id !== 'starvalley')) {
    await dialog.locator(`[data-a=petBg][data-v=${id}]`).click();
    await expect(dialog.locator('#pvbg img')).toHaveAttribute('src', `assets/magic/backgrounds/${id}.webp`);
    await allImagesLoaded(dialog.locator('#pvbg'));
  }
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(pet.locator('.mbgl img')).toHaveAttribute('src', /crystal\.webp$/);
  const reopened = await context.newPage();
  await reopened.goto('/index.html');
  await expect(reopened.locator('.monster .mbgl img')).toHaveAttribute('src', /crystal\.webp$/);
  expect(await reopened.evaluate(key => JSON.parse(localStorage.getItem(key)).pet.bg, storageKey)).toBe('crystal');
});

for (const colorScheme of ['light', 'dark']) {
  test(`12 тем и оба режима, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 740 });
    await seed(page, () => { S.seenVer = APP_VER; S.pet.bg = 'clouddream'; });
    const main = page.locator('#app');
    const before = await page.evaluate(key => {
      const { accounts, entries } = JSON.parse(localStorage.getItem(key));
      return { accounts, entries };
    }, storageKey);
    for (const theme of themes) {
      await page.evaluate(theme => window.__uiGo('home', null, `S.pet.theme='${theme}';applyPetTheme();save()`), theme);
      await expect(page.locator('html')).toHaveAttribute('data-pet', theme);
      for (const [mode, tabs] of [['simple', 0], ['full', 1]]) {
        await main.locator(`[data-a=setMode][data-v=${mode}]`).click();
        await expect(page.locator('#tabs').getByText('План', { exact: true })).toHaveCount(tabs);
        expect(await pageOverflowX(page)).toBe(false);
      }
    }
    await allImagesLoaded(main.locator('.monster .mbgl'));
    const after = await page.evaluate(key => {
      const { accounts, entries } = JSON.parse(localStorage.getItem(key));
      return { accounts, entries };
    }, storageKey);
    expect(after).toEqual(before);
  });
}

test('Вложенные настройки и все шесть разделов плана на ширинах 320–480 px', async ({ page }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, () => { S.seenVer = APP_VER; });
  const dialog = page.getByRole('dialog');
  await page.locator('#tabs').getByText('План', { exact: true }).click();
  const plan = page.getByRole('group', { name: 'Разделы плана' });
  await expect(plan.getByRole('button')).toHaveCount(3);
  await expect(plan.locator('img')).toHaveCount(3);
  await allImagesLoaded(plan);
  for (const width of [320, 360, 393, 412, 480]) {
    await page.setViewportSize({ width, height: 740 });
    for (const title of ['Доходы', 'Платежи', 'Копилки']) {
      const section = plan.getByRole('button', { name: title, exact: true });
      await section.click();
      expect(await pageOverflowX(page), `${title}, ${width} px`).toBe(false);
      await page.getByRole('button', { name: 'Назад к плану' }).click();
    }
    const more = page.locator('details.plan-more');
    await more.locator('summary').click();
    for (const title of ['Дневной бюджет', 'Отпуска']) {
      await page.getByRole('button', { name: title, exact: true }).click();
      expect(await pageOverflowX(page), `${title}, ${width} px`).toBe(false);
      await page.getByRole('button', { name: 'Назад к плану' }).click();
      await more.locator('summary').click();
    }
  }
  await page.setViewportSize({ width: 320, height: 568 });
  await page.locator('.top [data-a=settings]').click();
  const menu = dialog.locator('.ux-settings-menu');
  await expect(menu.locator('.ux-set-group')).toHaveCount(5);
  await allImagesLoaded(menu);
  const header = dialog.locator('.ux-sheet-head');
  const beforeScroll = await header.boundingBox();
  await menu.evaluate(list => { list.scrollTop = list.scrollHeight; });
  expect(await menu.evaluate(list => list.scrollTop)).toBeGreaterThan(0);
  expect(await header.boundingBox()).toEqual(beforeScroll);
  const sections = await menu.locator('[data-a=settingsPage]').evaluateAll(nodes => nodes.map(node => node.dataset.v));
  expect(sections).toHaveLength(10);
  for (const id of sections) {
    await menu.locator(`[data-v=${id}]`).click();
    await expect(dialog.locator('.ux-settings-list')).toBeVisible();
    expect(await sheetOverflowX(page), id).toBe(false);
    expect(await dialog.locator('.ux-settings-scroll').evaluate(list => list.scrollWidth - list.clientWidth), id).toBeLessThanOrEqual(1);
    if (id === 'money') {
      await dialog.locator('[data-a=curOpen]').click();
      await expect(dialog.locator('#s_cur')).toBeVisible();
      await page.goBack();
      await expect(dialog.getByRole('heading', { name: 'Деньги и бюджет' })).toBeVisible();
    }
    await page.goBack();
    await expect(menu).toBeVisible();
  }
  await page.goBack();
  await expect(dialog).toBeHidden();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Кошелёк' })).toBeVisible();
});

test('FX-копилка с длинным именем показывает исходную сумму и прогресс на 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await seed(page, () => {
    S.seenVer = APP_VER;
    S.accounts[1].name = 'Большой отпуск за пределами страны';
    S.accounts[1].cur = 'EUR';
    S.accounts[1].start = 1234567.89;
    S.accounts[1].goal = 2500000;
    S.accounts[1].ico = '🎁';
  });
  await page.locator('[data-a=walletPage][data-v=save]').click();
  const dialog = page.getByRole('dialog');
  const row = dialog.locator('[data-acc=pig] .row');
  await expect(row.locator('.t')).toHaveText('Большой отпуск за пределами страны');
  await expect(row.locator('.cico')).toHaveText('🎁');
  await expect(row.locator('.amt')).toContainText('€');
  await expect(row.locator('.ux-pct')).toHaveText('49%');
  expect(await sheetOverflowX(page)).toBe(false);
  const [amount, goal] = await Promise.all([row.locator('.amt').boundingBox(), row.locator('.ux-save-goal').boundingBox()]);
  expect(goal.y).toBeGreaterThanOrEqual(amount.y + amount.height);
  await dialog.getByRole('button', { name: 'Настройки: Большой отпуск за пределами страны' }).click();
  await dialog.locator('.icod summary').click();
  const chest = dialog.getByRole('button', { name: 'Лунный сундук' });
  await chest.click();
  await expect(chest).toHaveAttribute('aria-pressed', 'true');
  await allImagesLoaded(dialog.locator('#a_icov'));
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(row.locator('.cico img')).toHaveAttribute('src', /chestMoon\.webp$/);
  await expect(row.locator('.ux-pct')).toHaveText('49%');
  await row.click();
  await expect(dialog.getByRole('heading', { name: 'Большой отпуск за пределами страны' })).toBeVisible();
  await page.goBack();
  await expect(row).toBeVisible();
});

test('Сказочный фон совместим со сном, реакцией, нарядом и прогрессом', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.setFixedTime(new Date('2026-12-01T03:00:00'));
  await seed(page, () => {
    S.seenVer = APP_VER;
    S.pet.bg = 'starvalley';
    S.dayLimit = 200;
    S.noSpend = [];
  });
  const pet = page.locator('.monster');
  const petButton = pet.locator('[data-a=petTap]');
  const ambient = pet.locator('.magic-ambient');
  await expect(ambient).toBeVisible();
  expect(await ambient.evaluate(layer => layer.getAnimations({ subtree: true }).length)).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(ambient).toBeHidden();
  expect(await ambient.evaluate(layer => layer.getAnimations({ subtree: true }).length)).toBe(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(ambient).toBeVisible();
  await expect(petButton.locator('svg.lying')).toBeVisible();
  await petButton.click();
  await expect(pet.locator('.rxh')).toBeVisible();
  await expect(petButton.locator('svg.lying')).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-01T15:00:00'));
  await page.evaluate(() => window.__uiGo('home', null));
  await expect(petButton.locator('svg')).toHaveAttribute('data-mood', 'joy');
  const progress = page.locator('.monster-panel > .prog');
  await progress.locator('[data-a=fold][data-v=prog]').click();
  await expect(progress.locator('[data-a=g2How]')).toBeVisible();

  await pet.getByRole('button', { name: 'Сменить' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('tab', { name: 'Наряд' }).click();
  const item = dialog.locator('.otile[data-a=petAcc]:not(.lk)').first();
  const accessory = await item.getAttribute('data-v');
  await item.click();
  await expect(item).toHaveClass(/\bon\b/);
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  const state = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);
  expect(state.pet.acc.map(item => item.id)).toContain(accessory);
  expect(state.pet.bg).toBe('starvalley');

  await page.locator('.top [data-a=settings]').click();
  await dialog.locator('[data-a=settingsPage][data-v=look]').click();
  await dialog.locator('[data-a=optMotion]').click();
  await expect(page.locator('html')).toHaveClass(/ux-motion-off/);
  await page.goBack();
  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(ambient).toBeHidden();
  expect(await ambient.evaluate(layer => layer.getAnimations({ subtree: true }).length)).toBe(0);
  await petButton.click();
  await expect(pet.locator('.rxh')).toHaveCount(0);
});

test('Прогресс не меняет фон, а перерисовка сохраняет ход анимации', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await seed(page, () => {
    S.seenVer = APP_VER;
    S.dayLimit = 200;
    S.pet.bg = 'forest';
  });

  const background = page.locator('.monster .mbgl');
  const progress = page.locator('.monster-panel > .prog');
  const toggle = progress.locator('[data-a=fold][data-v=prog]');
  for (const size of ['s', 'm', 'l']) {
    await page.evaluate(size => window.__uiGo('home', null, `S.pet.size='${size}'`), size);
    const original = await background.elementHandle();
    const imageBox = () => background.locator('img').evaluate(img => {
      const card = img.closest('.card.monster').getBoundingClientRect();
      const r = img.getBoundingClientRect();
      return { width: r.width, height: r.height, left: +(r.left - card.left).toFixed(2), top: +(r.top - card.top).toFixed(2) };
    });
    const before = await imageBox();
    const timeline = await background.evaluate(async el => {
      const animation = el.getAnimations({ subtree: true })[0];
      await animation.ready;
      return animation.startTime;
    });

    for (let i = 0; i < 2; i++) {
      const wasExpanded = await progress.locator('[data-a=g2How]').count();
      await toggle.click();
      await expect(progress.locator('[data-a=g2How]')).toHaveCount(1 - wasExpanded);
      expect(await imageBox()).toEqual(before);
      const state = await background.evaluate((el, old) => ({
        same: el === old,
        start: el.getAnimations({ subtree: true })[0].startTime,
      }), original);
      expect(state).toEqual({ same: true, start: timeline });
    }
    await original.dispose();
  }

  const original = await background.elementHandle();
  await page.evaluate(() => window.__uiGo('home', null));
  expect(await background.evaluate((el, old) => el === old, original)).toBe(true);
});

async function changedPixels(page, first, second) {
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
    const [before, after] = await Promise.all(frames.map(pixels));
    let changed = 0;
    for (let i = 0; i < before.length; i += 4) {
      if (Math.abs(before[i] - after[i]) >= 12 || Math.abs(before[i + 1] - after[i + 1]) >= 12 ||
          Math.abs(before[i + 2] - after[i + 2]) >= 12) changed++;
    }
    return changed;
  }, [first.toString('base64'), second.toString('base64')]);
}

for (const id of magicBackgrounds) {
  test(`Сказочный фон ${id} виден на целой карточке при 320–480 px`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await seed(page, () => { S.seenVer = APP_VER; });
    const pet = page.locator('.monster');
    const ambient = pet.locator('.magic-ambient');
    const setPhase = fraction => ambient.evaluate(async (layer, fraction) => {
      const animations = layer.getAnimations({ subtree: true });
      await Promise.all(animations.map(async animation => {
        await animation.ready;
        animation.pause();
        const { duration, delay } = animation.effect.getTiming();
        animation.currentTime = (1 + fraction) * duration + delay;
      }));
      return animations.length;
    }, fraction);

    for (const [hour, asleep] of [[3, true], [21, false]]) {
      await page.clock.setFixedTime(new Date(`2026-12-01T${String(hour).padStart(2, '0')}:00:00`));
      for (const size of ['s', 'm', 'l']) {
        await page.evaluate(({ id, size, asleep }) => window.__uiGo('home', null,
          `S.pet.bg='${id}'; S.pet.size='${size}'; S.entries[0].date=${asleep ? 'T' : '"2026-11-29"'}`),
        { id, size, asleep });
        await allImagesLoaded(pet.locator('.mbgl'));
        await expect(pet.locator('.mbox svg')).toBeVisible();
        await expect(pet.locator('.mbox svg.lying')).toHaveCount(asleep ? 1 : 0);
        await expect(pet.locator('.mt .bub')).toBeVisible();
        await expect(pet.getByRole('button', { name: 'Сменить' })).toBeVisible();
        if (!asleep) await expect(pet.locator('[data-a=noSpend]')).toBeVisible();

        // Keep the foreground in the same frame and reuse one viewport clip for both shots.
        await pet.locator('.mstage').evaluate(async stage => {
          await Promise.all(stage.getAnimations({ subtree: true }).map(async animation => {
            animation.pause();
            await animation.ready;
          }));
        });
        for (const width of [320, 360, 393, 412, 480]) {
          await page.setViewportSize({ width, height: 740 });
          await pet.scrollIntoViewIfNeeded();
          const clip = await pet.boundingBox();
          expect(clip.y).toBeGreaterThanOrEqual(0);
          expect(clip.y + clip.height).toBeLessThanOrEqual(740);
          expect(await setPhase(0)).toBeGreaterThanOrEqual(5);
          const before = await page.screenshot({ clip, scale: 'css' });
          await setPhase(0.47);
          const after = await page.screenshot({ clip, scale: 'css' });
          expect(await changedPixels(page, before, after), `${width} px, ${size}, ${hour}:00`).toBeGreaterThan(65);
        }
      }
    }
  });
}

test('Сменить отдаёт кадр индикатору, защищает от двойного нажатия и восстанавливается после ошибки', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await seed(page, () => {
    S.seenVer = APP_VER;
    S.pet.bg = 'wizard';
    S.dayLimit = 200;
    S.planHistRestored = 1;
    S.planHistRestoreRev = PLAN_HIST_RESTORE_REV;
    S.g2L = 99;
  });
  const button = page.getByRole('button', { name: 'Сменить', exact: true });
  const dialog = page.getByRole('dialog');
  const box = await button.boundingBox();
  await page.evaluate(() => {
    window.__pickFrames = [];
    window.__pickAttempts = 0;
    window.__uiGo(null, null, `
      window.__pickRender = petSheet;
      petSheet = function () {
        if (++window.__pickAttempts === 1) throw new Error('test');
        return window.__pickRender();
      };
    `);
    window.__pickNativeFrame = window.requestAnimationFrame;
    window.requestAnimationFrame = callback => window.__pickFrames.push(callback);
  });
  await button.evaluate(button => { button.focus(); button.click(); });
  await expect(button).toBeDisabled();
  await expect(button).toHaveAttribute('aria-busy', 'true');
  await expect(button).toHaveCSS('position', 'relative');
  expect(await button.evaluate(button => getComputedStyle(button, '::before').animationName)).toBe('pet-pick-spin');
  expect(await button.boundingBox()).toEqual(box);
  await button.dispatchEvent('click');
  await page.evaluate(() => window.__pickFrames.shift()(performance.now()));
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => window.__pickAttempts)).toBe(0);
  const oldButton = await button.elementHandle();
  await page.evaluate(() => window.__uiGo('home', null));
  expect(await oldButton.evaluate(el => el.isConnected)).toBe(false);
  await oldButton.dispose();
  await expect(button).toBeDisabled();
  await expect(button).toHaveAttribute('aria-busy', 'true');

  await page.evaluate(() => {
    window.requestAnimationFrame = window.__pickNativeFrame;
    window.__pickFrames.shift()(performance.now());
  });
  await expect(page.getByRole('status')).toContainText('Не удалось открыть меню монстрика');
  await expect(button).toBeEnabled();
  await expect(button).toBeFocused();
  await expect(button).not.toHaveAttribute('aria-busy', 'true');
  await expect(dialog).toBeHidden();

  await button.click();
  await expect(dialog.getByRole('heading', { name: 'Твой монстрик' })).toBeVisible();
  expect(await page.evaluate(() => window.__pickAttempts)).toBe(2);
  await expect(button).toBeEnabled();
  expect(await button.boundingBox()).toEqual(box);
  await dialog.getByRole('button', { name: 'Отмена' }).click();

  await page.locator('.top [data-a=settings]').click();
  await dialog.locator('[data-a=settingsPage][data-v=look]').click();
  await dialog.getByRole('button', { name: 'Открыть', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Твой монстрик' })).toBeVisible();
  await page.goBack();
  await expect(dialog.getByRole('heading', { name: 'Оформление' })).toBeVisible();
});

test('Сменить, навигация и кнопки окна используют акцент темы, клавиатура видит фокус', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, () => {
    S.seenVer = APP_VER;
    S.pet.theme = 'frog';
    S.pet.bg = 'forest';
    // Use restored data so startup does not replace the button during the focus check.
    S.planHistRestored = 1;
    S.planHistRestoreRev = PLAN_HIST_RESTORE_REV;
  });

  const pick = page.getByRole('button', { name: 'Сменить', exact: true });
  const nav = page.locator('#tabs [data-v=plan]');
  const checkPress = async button => {
    await expect(button).toHaveCSS('-webkit-tap-highlight-color', 'rgba(0, 0, 0, 0)');
    await button.hover();
    await page.mouse.down();
    const press = await button.evaluate(el => {
      const probe = document.createElement('i');
      probe.style.color = 'color-mix(in srgb,var(--accent) 55%,var(--ink))';
      el.appendChild(probe);
      const accent = getComputedStyle(probe).color;
      probe.remove();
      const style = getComputedStyle(el);
      return el.matches(':active') && style.outlineColor === accent && style.outlineOffset === '-2px';
    });
    expect(press).toBe(true);
    await page.mouse.move(0, 0);
    await page.mouse.up();
  };
  await checkPress(pick);
  await checkPress(nav);
  await checkPress(page.locator('#tabs .plus'));
  const touch = await pick.evaluate(button => {
    button.scrollIntoView({ block: 'center' });
    const box = button.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touch] });
  await expect(pick).toHaveClass(/touch-pressed/);
  await expect(pick).toHaveCSS('outline-offset', '-2px');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await expect(pick).not.toHaveClass(/touch-pressed/);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await pick.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(pick).toBeFocused();
  await expect(pick).toHaveCSS('outline-style', 'solid');
  await pick.click();
  await checkPress(page.getByRole('button', { name: 'Сохранить', exact: true }));
});

test.describe('Офлайн', () => {
  test.use({ serviceWorkers: 'allow' });

  test('установленный PWA отдаёт сказочную графику из кеша', async ({ page, context }) => {
    await page.goto('/index.html');
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#app')).toBeVisible();
    const assets = [...magicBackgrounds.map(id => `backgrounds/${id}`), 'icons/chestMoon', 'icons/importExport', 'icons/prediction'];
    const results = await page.evaluate(paths => Promise.all(paths.map(async path => {
      const img = new Image();
      img.src = `assets/magic/${path}.webp`;
      await img.decode();
      return img.naturalWidth;
    })), assets);
    expect(results.every(width => width > 0)).toBe(true);
  });
});
