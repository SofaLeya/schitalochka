const { test, expect } = require('@playwright/test');
const { WIDTHS, seed, go, pageOverflowX } = require('./helpers/ui-audit');

const palettes = ['fluff', 'puff', 'slime', 'rat', 'mouse', 'frog', 'duck', 'cat', 'skel', 'skelf', 'straw', 'cher'];

test.describe('Жесты уведомлений', () => {
  test.use({ hasTouch: true, isMobile: true });

  test('свайпы в обе стороны, возврат, прокрутка и отмена траты', async ({ page, context }) => {
    await seed(page, () => {
      S.seenVer = APP_VER;
      S.g2L = 2;
      S.planHistRestoreRev = PLAN_HIST_RESTORE_REV;
      S.planHistRestored = 1;
    });
    const notice = page.locator('#toast');
    const undo = notice.getByRole('button', { name: 'Отменить' });
    const touch = await context.newCDPSession(page);
    const position = () => notice.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m41);
    async function drag(from, dx, dy) {
      const { x, y, width, height } = await from.boundingBox();
      const start = { x: x + width / 2, y: y + height / 2 };
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      for (const step of [.25, .6, 1]) {
        await touch.send('Input.dispatchTouchEvent', {
          type: 'touchMove', touchPoints: [{ x: start.x + dx * step, y: start.y + dy * step }],
        });
      }
      await expect.poll(position).toBe(dx);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    async function addExpense(note) {
      await page.locator('#tabs .plus').click();
      await page.locator('#fm').evaluate((form, note) => {
        form.querySelector('#f_amt').value = '12';
        form.querySelector('#f_note').value = note;
        form.querySelector('#f_cat').value = 'cafe';
        form.requestSubmit();
      }, note);
      await expect(page.locator('#ov .sheet')).toBeHidden();
      await expect(undo).toBeVisible();
    }

    await addExpense('Левый свайп');
    await drag(undo, -24, 0);
    await expect(notice).toBeVisible();
    await expect.poll(position).toBe(0);
    await drag(undo, -110, 0);
    await expect(notice).toHaveClass(/leaving/);
    await expect(notice).toBeHidden();

    await addExpense('Правый свайп');
    await drag(notice.locator('span'), 110, 0);
    await expect(notice).toBeHidden();
    expect(await pageOverflowX(page)).toBe(false);

    await addExpense('Отмена касанием');
    // Chromium can consume the first tap to stop an ongoing inertial scroll.
    await page.evaluate(() => {
      window.toastScrollEnded = new Promise(resolve => {
        document.addEventListener('scrollend', resolve, { once: true });
      });
    });
    await drag(undo, 0, -145);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
    await page.evaluate(async () => { await window.toastScrollEnded; });
    await expect(undo).toBeVisible();
    await undo.tap();
    await expect(notice).toContainText('Запись отменена');
    await page.locator('#tabs [data-v=hist]').tap();
    await expect(notice).toBeHidden();
    await expect(page.getByText('Левый свайп', { exact: true })).toBeVisible();
    await expect(page.getByText('Правый свайп', { exact: true })).toBeVisible();
    await expect(page.getByText('Отмена касанием', { exact: true })).toHaveCount(0);
  });
});

for (const motion of ['normal', 'system', 'app']) {
  test(`таймеры, замена при свайпе и анимация (${motion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion === 'system' ? 'reduce' : 'no-preference' });
    await seed(page, () => {
      S.seenVer = APP_VER;
      S.g2L = 2;
      S.planHistRestoreRev = PLAN_HIST_RESTORE_REV;
      S.planHistRestored = 1;
    });
    if (motion === 'app') await go(page, null, null, () => { localStorage.setItem('sch-motion', 'off'); });
    const notice = page.locator('#toast');
    await page.clock.install();
    await go(page, null, null, "toast('Старое');");
    await page.clock.runFor(2500);
    await go(page, null, null, "toast('Смахни');");
    await page.clock.runFor(400);
    const { x, y, width, height } = await notice.boundingBox();
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width / 2 + 110, y + height / 2);
    await page.mouse.up();
    if (motion === 'normal') await expect(notice).toHaveClass(/leaving/);
    else await expect(notice).toBeHidden();
    await go(page, null, null, "toast('Следующее', false, function(){});");
    await page.clock.runFor(6000);
    await expect(notice).toContainText('Следующее');
    await expect(notice).toBeVisible();
    await page.clock.runFor(1100);
    await expect(notice).toBeHidden();
    await go(page, null, null, "toast('Обычное');");
    await page.clock.runFor(2900);
    await expect(notice).toBeHidden();
  });
}

for (const colorScheme of ['light', 'dark']) {
  test(`уведомление и свёрнутый прогресс на 320–480 px, 12 палитр, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await seed(page, () => {
      S.seenVer = APP_VER;
      S.nopet = true;
      S.dayLimit = 1500;
      S.entries = [];
      S.noSpend = [];
      S.g2From = '';
      uiFold('prog', true);
    });
    const results = [];
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 740 });
      const failures = await page.evaluate(({ palettes, colorScheme }) => {
        const failures = [];
        document.documentElement.dataset.theme = colorScheme;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        function pixel(color, backdrop) {
          ctx.clearRect(0, 0, 1, 1);
          if (backdrop) {
            ctx.fillStyle = backdrop;
            ctx.fillRect(0, 0, 1, 1);
          }
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, 1, 1);
          return ctx.getImageData(0, 0, 1, 1).data;
        }
        function luminance(rgb) {
          const [r, g, b] = Array.from(rgb, value => {
            const s = value / 255;
            return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
          });
          return .2126 * r + .7152 * g + .0722 * b;
        }
        function contrast(ink, surface) {
          const a = luminance(pixel(ink)) + .05;
          const b = luminance(surface) + .05;
          return Math.max(a, b) / Math.min(a, b);
        }
        for (const palette of palettes) {
          for (const [level, remaining] of [[1, 1], [6, 60], [42, 1234], [123456, 8765432]]) {
            window.__uiGo('home', null, `S.pet.theme='${palette}'; S.g2L=${level}; S.g2Stars=${40 * level ** 2 - remaining};`);
            const summary = document.querySelector('.prog .midsum');
            const stars = summary.querySelector('.prog-stars');
            const range = document.createRange();
            range.selectNodeContents(stars);
            const lines = [...range.getClientRects()];
            const bounds = summary.getBoundingClientRect();
            const lineHeight = parseFloat(getComputedStyle(summary).lineHeight);
            if (stars.textContent !== `${remaining} ★` || lines.length !== 1 ||
                lines[0].right > bounds.right + 1 || (level <= 6 && summary.offsetHeight > lineHeight + 1)) {
              failures.push([palette, level, summary.textContent, {
                height: summary.offsetHeight, lineHeight, width: bounds.width, starLines: lines.length,
                starOverflow: lines.at(-1)?.right - bounds.right,
              }]);
            }
          }
          const backgrounds = [];
          for (const bad of [false, true]) {
            window.__uiGo(null, null, `toast('Проверка сообщения', ${bad}, function(){});`);
            const notice = document.querySelector('#toast');
            const rect = notice.getBoundingClientRect();
            const css = getComputedStyle(notice);
            const button = getComputedStyle(notice.querySelector('button'));
            backgrounds.push(css.backgroundColor);
            const tabsTop = document.querySelector('#tabs .plus').getBoundingClientRect().top;
            const alpha = pixel(css.backgroundColor)[3] / 255;
            if (rect.left < 0 || rect.right > innerWidth || rect.bottom > tabsTop ||
                alpha < .8 || alpha > .95 || css.backdropFilter === 'none' ||
                ['#000', '#fff'].some(bg => contrast(css.color, pixel(css.backgroundColor, bg)) < 4.5) ||
                contrast(button.color, pixel(button.backgroundColor)) < 4.5) {
              failures.push([palette, bad ? 'ошибка' : 'успех', css.backgroundColor]);
            }
          }
          if (backgrounds[0] === backgrounds[1]) failures.push([palette, 'одинаковые смысловые цвета']);
        }
        return failures;
      }, { palettes, colorScheme });
      results.push(...failures.map(failure => [width, ...failure]));
    }
    expect(results).toEqual([]);
  });
}
