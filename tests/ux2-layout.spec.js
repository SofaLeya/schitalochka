const { test, expect } = require('@playwright/test');
const { seed, go, pageOverflowX, sheetOverflowX } = require('./helpers/ui-audit');
const { clickPlanMoreLink } = require('./helpers/plan-more');

async function standardWallet(page) {
  await seed(page, () => {
    S.seenVer = APP_VER;
    S.g2L = 9;
    S.cur = 'RUB';
    S.accounts = [
      { id: 'a1', type: 'main', name: 'Основная карта', start: 28450 },
      { id: 'a2', type: 'other', name: 'Вторая карта', start: 3400, live: true, planSpend: true },
      { id: 'pig', type: 'save', name: 'Отпуск', start: 8500, goal: 60000 },
    ];
    S.incomes = [{ id: 'salary', name: 'Зарплата', amt: 92000, day: 25 }];
    S.recur = [{ id: 'rent', name: 'Квартплата', amt: 22000, day: 10, cat: 'rent' }];
    S.entries = [{ id: 'coffee', type: 'e', amt: 260, cat: 'cafe', acc: 'a1', date: T, note: 'Кофе' }];
  });
}

for (const height of [480, 568]) {
  test(`стандартный монстрик целиком над навигацией на 320 × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await standardWallet(page);
    const art = page.locator('.monster .mbox > svg');
    await expect(art).toBeVisible();
    const [bounds, nav] = await Promise.all([art.boundingBox(), page.locator('#tabs').boundingBox()]);
    await expect(art).toHaveAttribute('height', '104');
    expect(Math.abs(bounds.height - 104)).toBeLessThan(0.1);
    if (height === 568) {
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(nav.y);
    } else {
      const bubble = page.locator('.monster .bub');
      const speech = await bubble.boundingBox();
      const scrollNeeded = Math.max(0, bounds.y + bounds.height - nav.y, speech.y + speech.height - nav.y);
      expect(scrollNeeded).toBeLessThanOrEqual(64);
      await page.evaluate(y => window.scrollBy(0, Math.ceil(y) + 1), scrollNeeded);
      for (const element of [art, bubble]) {
        const rect = await element.boundingBox();
        expect(rect.y).toBeGreaterThanOrEqual(0);
        expect(rect.y + rect.height).toBeLessThanOrEqual(nav.y);
      }
    }
    expect(await pageOverflowX(page)).toBe(false);
    await expect(page.locator('.hero .stat .tile-stars')).toHaveCount(3);
  });
}

test('денежные плитки занимают всю ширину и вмещают суммы на каждой ширине 320–430 px', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 320, height: 480 });
  await standardWallet(page);
  await go(page, 'home', null, 'S.accounts[0].start = 68450');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.hero .stat.main b')).toHaveText(/^\d \d{3}\u00a0₽$/);

  for (const action of ['Поправить остаток', 'Добавить карту']) {
    const rect = await page.getByRole('button', { name: action }).boundingBox();
    expect(rect.width, action).toBeGreaterThanOrEqual(44);
    expect(rect.height, action).toBeGreaterThanOrEqual(44);
  }

  for (const long of [false, true]) {
    if (long) {
      await go(page, 'home', null, `
        S.accounts[0].start = 123456789012;
        S.entries[0].amt = 1234567890;
      `);
    }
    for (let width = 320; width <= 430; width++) {
      await page.setViewportSize({ width, height: 480 });
      const { viewport, rowWidth, available, overflow, tiles } = await page.evaluate(() => {
        const grid = document.querySelector('.hero .stats');
        const hero = getComputedStyle(grid.parentElement);
        const amounts = [...grid.querySelectorAll('button')].map(tile => {
          const box = tile.getBoundingClientRect();
          const amount = tile.querySelector('b');
          const range = document.createRange();
          range.selectNodeContents(amount);
          const lines = [...range.getClientRects()];
          const stars = tile.querySelector('.tile-stars').getBoundingClientRect();
          return {
            width: box.width,
            height: box.height,
            text: amount.textContent,
            size: parseFloat(getComputedStyle(amount).fontSize),
            lineCount: lines.length,
            fits: lines.every(line => line.left >= box.left && line.right <= box.right
              && line.top >= box.top && line.bottom <= stars.top + 1),
          };
        });
        return {
          viewport: window.innerWidth,
          rowWidth: grid.getBoundingClientRect().width,
          available: grid.parentElement.clientWidth - parseFloat(hero.paddingLeft) - parseFloat(hero.paddingRight),
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          tiles: amounts,
        };
      });
      const scenario = `${width} px, ${long ? 'длинные' : 'обычные'} суммы`;
      expect(viewport, scenario).toBe(width);
      expect(tiles, scenario).toHaveLength(3);
      expect(Math.abs(rowWidth - available), scenario).toBeLessThan(1);
      expect(overflow, scenario).toBe(false);
      for (const tile of tiles) {
        expect(Math.abs(tile.width - tile.height), scenario).toBeLessThan(0.5);
        expect(Math.abs(tiles[0].width - tile.width), scenario).toBeLessThan(0.5);
        expect(tile.fits, scenario + ' · ' + tile.text).toBe(true);
        expect(tile.size, scenario).toBeGreaterThanOrEqual(long ? 14 : 15);
        if (!long) expect(tile.lineCount, scenario).toBe(1);
      }
    }
  }
});

test('иконка предсказания остаётся рядом с названием на всех ширинах 320–430 px', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.setFixedTime(new Date(2026, 8, 10, 12));
  await standardWallet(page);
  const forecast = page.locator('.hero [data-a=fcOpen]');
  await go(page, 'home', null, `
    T = '2026-09-10';
    S.entries[0].date = T;
    S.incomes[0].day = 30;
  `);
  await expect(forecast.locator('small')).toHaveText('до 30 сентября');
  await page.evaluate(() => document.fonts.ready);

  for (const mode of ['обычный текст', 'крупный текст', 'увеличенный системный шрифт']) {
    if (mode === 'крупный текст') {
      await go(page, 'home', null, "localStorage.setItem('sch-big', '1'); bigApply()");
      await expect(page.locator('html')).toHaveClass(/bigtext/);
    }
    if (mode === 'увеличенный системный шрифт') {
      await page.addStyleTag({ content: '.hero .fcb{font-size:20px}.hero .fcb small{font-size:16px}' });
    }
    for (let width = 320; width <= 430; width++) {
      await page.setViewportSize({ width, height: 568 });
      const { viewport, aligned, inBounds } = await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(resolve));
        const button = document.querySelector('.hero [data-a=fcOpen]');
        const [title, end] = button.children;
        const [date, arrow] = end.children;
        const icon = title.firstElementChild.getBoundingClientRect();
        const name = title.lastElementChild.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(date);
        const lines = [...range.getClientRects()];
        const row = button.getBoundingClientRect();
        const arrowBox = arrow.getBoundingClientRect();
        return {
          viewport: window.innerWidth,
          aligned: icon.width > 0 && icon.right <= name.left + 1
            && icon.top < name.bottom && name.top < icon.bottom,
          inBounds: icon.left >= row.left && arrowBox.right <= row.right && lines.length > 0
            && lines.every(line => line.left >= row.left && line.right <= arrowBox.left
              && (line.left >= name.right || line.top >= name.bottom)
              && line.top >= row.top && line.bottom <= row.bottom),
        };
      });
      const scenario = `${width} px · ${mode}`;
      expect(viewport, scenario).toBe(width);
      expect(aligned, scenario).toBe(true);
      expect(inBounds, scenario).toBe(true);
    }
  }
});

test('обзор копилки открывает перевод на выбранный счёт', async ({ page }) => {
  await standardWallet(page);
  await page.locator('.ux-wallet-nav [data-a=walletPage][data-v=save]').click();
  await page.locator('.ux-wallet-page .ux-account-row[data-acc=pig] [data-a=accountDetails]').click();
  await expect(page.locator('#ov .ux-value')).toContainText('8 500');
  await expect(page.getByRole('progressbar', { name: 'Прогресс накопления' })).toHaveAttribute('aria-valuenow', '14');
  await expect(page.locator('#ov')).toContainText('14%');
  await expect(page.locator('#ov')).toContainText(/Осталось накопить 51\s500/);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Пополнить' }).click();
  await expect(dialog.locator('#f_from')).toHaveValue('a1');
  await expect(dialog.locator('#f_to')).toHaveValue('pig');
  await expect(await sheetOverflowX(page)).toBe(false);
});

test('фильтры открываются отдельно и применяют выбранный счёт', async ({ page }) => {
  await standardWallet(page);
  await page.locator('#tabs [data-v=hist]').click();
  await expect(page.locator('#hlist')).toContainText('Кофе');
  await page.getByRole('button', { name: 'Фильтры' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('summary').filter({ hasText: 'Счёт' }).click();
  await dialog.locator('#h_acc').selectOption('a2');
  await dialog.getByRole('button', { name: 'Применить' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#hlist')).not.toContainText('Кофе');
});

test('новая навигация открывает план, анализ и настройки на 320 px', async ({ page }) => {
  // ui-audit seed uses 1 December 2026; keep the browser's month aligned.
  await page.clock.setFixedTime(new Date(2026, 11, 1, 12));
  await page.setViewportSize({ width: 320, height: 568 });
  await standardWallet(page);
  await page.locator('#tabs [data-v=plan]').click();
  const plan = page.getByRole('group', { name: 'Разделы плана' });
  await expect(plan.getByRole('button')).toHaveText(['Доходы', 'Платежи', 'Копилки']);
  for (const name of ['Доходы', 'Платежи', 'Копилки']) {
    await plan.getByRole('button', { name, exact: true }).click();
    expect(await pageOverflowX(page), name).toBe(false);
    await page.getByRole('button', { name: 'Назад к плану' }).click();
  }
  for (const name of ['Дневной бюджет', 'Отпуска']) {
    await clickPlanMoreLink(page, name);
    expect(await pageOverflowX(page), name).toBe(false);
    await page.getByRole('button', { name: 'Назад к плану' }).click();
  }
  await page.locator('#tabs [data-v=an]').click();
  await page.getByRole('button', { name: 'Категории', exact: true }).click();
  await expect(page.locator('[data-a=catHist]')).not.toHaveCount(0);
  await page.getByRole('button', { name: 'Динамика', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Расходы по дням месяца' })).toBeVisible();
  await page.getByRole('button', { name: 'Настройки', exact: true }).click();
  await page.locator('.ux-settings[data-v=look]').click();
  await page.locator('[data-a=optMotion]').click();
  await expect(page.locator('html')).toHaveClass(/ux-motion-off/);
  expect(await sheetOverflowX(page)).toBe(false);
});

for (const count of [1, 2, 5, 10]) {
  test(`карты в свободных деньгах: ${count}, остатки и состояние раскрытия`, async ({ page, browser, baseURL }) => {
    await page.setViewportSize({ width: 320, height: 480 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await standardWallet(page);
    await go(page, 'home', null, `
      S.accounts = S.accounts.filter(a => a.type !== 'other');
      for (let i=1;i<${count};i++) S.accounts.push({
        id:'card'+i, type:'other', live:true, planSpend:true, cur:i%2?'USD':'EUR',
        start:1234567.89, name:'Длинное название банковской карты '+i
      });
      S.accounts.push({id:'outside',type:'other',start:500,live:false},
        {id:'archive',type:'other',start:0,live:true,archived:true});
      saveLocal();
      window.walletCalculation=()=>JSON.stringify([balance(),dayLimit(),fcCalc()]);
    `);
    const toggle=page.locator('[data-a=walletCards]');
    if (count === 1) {
      await expect(toggle).toHaveCount(0);
      return;
    }
    const before=await page.evaluate(() => window.walletCalculation());
    await expect(toggle).toContainText(count === 2 ? '2 карты' : count + ' карт');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.hcard').first()).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toContainText('Свернуть');
    const cards=page.locator('#wallet-cards .hcard');
    await expect(cards).toHaveCount(count);
    await expect(cards.last()).toContainText(count % 2 ? '€' : '$');
    expect(await pageOverflowX(page)).toBe(false);
    if (count >= 5) expect(await page.locator('.hero .hcards').evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => window.walletCalculation())).toBe(before);
    const restarted=await browser.newContext({
      baseURL, storageState:await page.context().storageState(), serviceWorkers:'block', reducedMotion:'reduce',
    });
    try {
      const resumed=await restarted.newPage();
      await resumed.route(url => !['localhost','127.0.0.1'].includes(url.hostname), route => route.abort());
      await resumed.goto('/index.html');
      const resumedToggle=resumed.locator('[data-a=walletCards]');
      await expect(resumedToggle).toHaveAttribute('aria-expanded', 'true');
      await resumedToggle.click();
      await resumed.reload();
      await expect(resumedToggle).toHaveAttribute('aria-expanded', 'false');
    } finally { await restarted.close(); }
  });
}

test('черновик фильтров можно сбросить и отменить, поисковый запрос остаётся', async ({ page }) => {
  await standardWallet(page);
  await page.locator('#tabs [data-v=hist]').click();
  await page.locator('#h_q').fill('Кофе');
  const dialog=page.getByRole('dialog');
  async function filters() {
    await page.locator('[data-a=hFilt]').click();
    await dialog.locator('summary').filter({ hasText: 'Счёт' }).click();
  }
  await filters();
  await dialog.locator('#h_acc').selectOption('a2');
  await dialog.getByRole('button', { name: 'Применить' }).click();
  await expect(page.locator('#hlist [data-id=coffee]')).toHaveCount(0);
  await filters();
  await dialog.getByRole('button', { name: 'Сбросить' }).click();
  await expect(dialog.locator('#h_acc')).toHaveValue('');
  await expect(page.locator('#hlist [data-id=coffee]')).toHaveCount(0);
  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#hlist [data-id=coffee]')).toHaveCount(0);
  await expect(page.locator('#h_q')).toHaveValue('Кофе');
  await filters();
  await expect(dialog.locator('#h_acc')).toHaveValue('a2');
  await dialog.getByRole('button', { name: 'Сбросить' }).click();
  await dialog.getByRole('button', { name: 'Применить' }).click();
  await expect(page.locator('#h_q')).toHaveValue('Кофе');
  await expect(page.locator('#hlist [data-id=coffee]')).toBeVisible();
});

test('Назад из вложенного окна возвращает в подраздел, затем в меню настроек', async ({ page }) => {
  await standardWallet(page);
  await page.locator('.top [data-a=settings]').click();
  const dialog=page.getByRole('dialog');
  await dialog.getByRole('button', { name: /^Деньги и бюджет/ }).click();
  await expect(dialog.getByRole('heading', { name: 'Деньги и бюджет' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: /^Оформление/ })).toHaveCount(0);
  await dialog.locator('[data-a=curOpen]').click();
  await expect(dialog.locator('#s_cur')).toBeVisible();
  await page.goBack();
  await expect(dialog.getByRole('heading', { name: 'Деньги и бюджет' })).toBeVisible();
  await page.goBack();
  await expect(dialog.getByRole('heading', { name: 'Настройки' })).toBeVisible();
  await dialog.getByRole('button', { name: /^Оформление/ }).click();
  await dialog.getByRole('button', { name: 'Назад в настройки' }).click();
  await expect(dialog.getByRole('heading', { name: 'Настройки' })).toBeVisible();
  await page.goBack();
  await expect(dialog).toBeHidden();
});

test('карта открывает обзор, отдельная кнопка открывает правку', async ({ page }) => {
  await standardWallet(page);
  await page.locator('[data-a=walletCards]').click();
  await page.locator('.hcard[data-id=a2]').click();
  const dialog=page.getByRole('dialog');
  await expect(dialog.getByRole('heading', {name:'Вторая карта'})).toBeVisible();
  await expect(dialog.getByRole('heading', {name:'Последние операции'})).toBeVisible();
  await expect(dialog.locator('#a_start')).toHaveCount(0);
  await dialog.getByRole('button', {name:'Настройки',exact:true}).click();
  await expect(dialog.locator('#a_start')).toHaveValue('3400');
});

test('свёрнутые карты и все размеры монстрика помещаются по ширине во всех темах', async ({ page }) => {
  await standardWallet(page);
  await go(page, 'home', null, 'window.uxThemes=Object.keys(PTHEME);window.uxSizes=PSIZES.map(x=>x.id)');
  const { uxThemes, uxSizes } = await page.evaluate(() => ({ uxThemes: window.uxThemes, uxSizes: window.uxSizes }));
  expect(uxThemes).toHaveLength(20);
  expect(uxSizes).toEqual(['s','m','l']);
  for (const viewport of [{ width: 320, height: 480 }, { width: 320, height: 568 }, { width: 480, height: 800 }]) {
    await page.setViewportSize(viewport);
    for (const theme of uxThemes) for (const size of uxSizes) {
      await go(page, 'home', null, 'S.pet.theme='+JSON.stringify(theme)+';S.pet.size='+JSON.stringify(size));
      expect(await pageOverflowX(page), `${viewport.width}×${viewport.height} ${theme} ${size}`).toBe(false);
      await expect(page.locator('[data-a=walletCards]')).toHaveAttribute('aria-expanded', 'false');
    }
  }
});

test('добавление и архивирование нулевой карты обновляют счётчик без изменения остатка', async ({ page }) => {
  await standardWallet(page);
  const balance=page.locator('.hero .big');
  const before=await balance.innerText();
  const toggle=page.locator('[data-a=walletCards]');
  await expect(toggle).toContainText('2 карты');
  await page.getByRole('button', {name:'Добавить карту'}).click();
  const dialog=page.getByRole('dialog');
  await dialog.locator('#a_name').fill('Новая тестовая карта');
  await dialog.locator('#a_start').fill('0');
  await dialog.getByRole('button', {name:'Сохранить',exact:true}).click();
  await expect(toggle).toContainText('3 карты');
  await expect(balance).toHaveText(before);
  await toggle.click();
  await page.locator('.hcard').filter({hasText:'Новая тестовая карта'}).click();
  await dialog.getByRole('button',{name:'Настройки',exact:true}).click();
  await dialog.locator('[data-a=askDel]').click();
  await dialog.getByRole('button',{name:'В архив',exact:true}).click();
  await expect(toggle).toContainText('2 карты');
  await expect(page.locator('.hcard')).toHaveCount(2);
  await expect(balance).toHaveText(before);
  const archived=await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).accounts
    .find(account => account.name === 'Новая тестовая карта').archived);
  expect(archived).toBeTruthy();
});


test('дополнительные способы резервного копирования явно подписаны и раскрываются', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await standardWallet(page);
  await page.locator('.top [data-a=settings]').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /^Синхронизация и копии/ }).click();
  const toggle = dialog.getByRole('button', { name: 'Автокопии и копии в Telegram' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog.locator('#tip_bk')).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(dialog.locator('#tip_bk')).toBeVisible();
  await expect(dialog.locator('#tip_bk')).toContainText('Автокопии в браузере');
  expect(await sheetOverflowX(page)).toBe(false);
  await toggle.click();
  await expect(dialog.locator('#tip_bk')).toBeHidden();
});


test('как считается доступна без подробностей разбора', async ({ page }) => {
  // ui-audit seed uses 1 December 2026; keep the browser's month aligned.
  await page.clock.setFixedTime(new Date(2026, 11, 1, 12));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, () => {
    S.cur = 'RUB';
    S.seenVer = APP_VER;
    S.g2L = 9;
    S.setup = 1;
    S.onb = 1;
    S.unameAsked = 1;
    S.demo = false;
    S.simple = false;
    S.accounts = [{ id: 'a1', type: 'main', name: 'Карта', start: 10000 }];
    S.incomes = [];
    S.recur = [];
    S.rules = [];
    S.entries = [{ id: 'e1', type: 'e', amt: 200, cat: 'cafe', acc: 'a1', date: T, note: 'Кофе' }];
  });
  await go(page, 'an', null, () => { analysisSection = 'overview'; });
  await expect(page.locator('text=Разбор месяца')).toBeVisible();
  await expect(page.locator('.ux-month-more')).toHaveCount(0);
  const tip = page.locator('[data-a=tip][data-v=rv]');
  await expect(tip).toBeVisible();
  await tip.click();
  const box = page.locator('#tip_rv');
  await expect(box).toBeVisible();
  await expect(box).toContainText('Считается по твоим записям');
});
