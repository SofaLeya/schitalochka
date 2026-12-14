const { readFile } = require('node:fs/promises');
const { test, expect } = require('@playwright/test');

const storageKey = 'podkopka-v1';
const initialAccounts = [
  { id: 'main', name: 'Основная карта', type: 'main', start: 80 },
  { id: 'trip', name: 'Отпуск', type: 'save', start: 61 },
  { id: 'other', name: 'Резервная карта', type: 'other', start: 20 },
  { id: 'gifts', name: 'Подарки', type: 'save', start: 10 },
];

async function openApp(page, { simple = true, accounts = initialAccounts, bank = false, payment = false, entries = [], rare = [], extra = {} } = {}) {
  await page.route(url => !/^(localhost|127\.0\.0\.1)$/.test(url.hostname), route => route.abort());
  await page.route('**/index.html', async route => {
    const response = await route.fetch();
    const html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    const probe = `window.fundingTest = {
      totals() {
        return {
          balances: Object.fromEntries(S.accounts.map(a => [a.id, accBalN(a)])),
          life: lifeNet(S.entries), cash: cashPlanSpent(T,T), freeBefore: balanceBefore(T),
          category: categoryAnalysis(S.entries), gross: sum(S.entries,'e'), trips: goalPace(accById('trip'))
        };
      },
      planOf(id){var x=S.entries.find(function(e){return e.id===id});var LK=refLinks();return x?{plan:lifeNetL([x],LK),free:cashLifeAmount(x),day:lifeNet(S.entries.filter(function(e){return e.date===T})),cash:cashPlanSpent(T,T)}:null},
      themes: () => Object.keys(PTHEME),
      backup: () => ydPack(),
      restore: () => migrate(JSON.parse(ydPack()).data),
      exportText: () => exportText('all'),
      merge3, validFunding, getToday: () => T, doneFor,
      async syncFixture(base, remote) {
        const original = [ydMeta, ydDownload, ydUpload, ydListDevPacks, ydDir, ydDownloadPath];
        let version = 'remote', uploaded;
        ydMeta = async () => ({ modified: version });
        ydDownload = async () => ({ data: uploaded || remote });
        ydUpload = async (_, data) => { uploaded = JSON.parse(data).data; version = 'merged'; };
        ydListDevPacks = async () => [];
        ydDir = async () => {};
        ydDownloadPath = async () => { throw { code: 404 }; };
        try {
          ydBaseSet(base);
          ydSet({ tok: 'fixture', mod: 'base', bk: T, chg: 1, sent: 0, dev: 'test' });
          await ydSync();
          for (let i = 0; i < 10 && (YD.st === 'wait' || ydDirty()); i++) {
            await new Promise(r => setTimeout(r, 350));
          }
          return { state: YD.st, uploaded, msg: YD.msg, dirty: ydDirty() };
        } finally {
          ydSet({ tok: undefined });
          [ydMeta, ydDownload, ydUpload, ydListDevPacks, ydDir, ydDownloadPath] = original;
        }
      }
    };\n`;
    if (!html.includes(marker)) throw Error('Test hook insertion point missing');
    await route.fulfill({ response, body: html.replace(marker, probe + marker) });
  });
  await page.addInitScript(({ key, simple, accounts, bank, payment, entries, rare, extra }) => {
    if (localStorage.getItem(key)) return;
    const t = new Date();
    const date = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
    localStorage.setItem(key, JSON.stringify(Object.assign({
      v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple,
      cur: 'RUB', accounts, entries: entries.map(entry => ({ ...entry, date: entry.date || date })), dayLimit: 100,
      recur: payment ? [{ id: 'bill', amt: 100, name: 'Интернет', cat: 'conn', day: t.getDate(), acc: 'trip' }] : [],
      rare, planFrom: date, incomes: [], rules: [],
      bankQ: bank ? [{ id: 'bank1', type: 'e', amt: 100, note: 'Пятёрочка', raw: 'Покупка 100 ₽ в Пятёрочка', date }] : [],
    }, extra)));
  }, { key: storageKey, simple, accounts, bank, payment, entries, rare, extra });
  await page.goto('/index.html');
}

const snapshot = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);
const totals = page => page.evaluate(() => window.fundingTest.totals());
const funding = page => page.locator('#f_funding');
const submit = page => page.locator('#fm button[type=submit]').click();

async function chooseAccount(page, id) {
  await page.selectOption('#f_acc', id);
}

async function chooseAdditional(page, name) {
  await funding(page).getByRole('button', { name: 'Добрать с другого счёта' }).click();
  await funding(page).getByRole('button', { name }).click();
}

test('история и форма отдельно показывают сумму покупки и вклад в дневной план', async ({ page }) => {
  const accounts = initialAccounts.map(a => a.id === 'trip' ? { ...a, name: 'Бьюти' } : a);
  const entries = [
    { id: 'salary', type: 'i', cat: 'salary', acc: 'main', amt: 32000 },
    { id: 'transfer', type: 't', from: 'main', to: 'trip', amt: 3000 },
    { id: 'ordinary', type: 'e', cat: 'food', acc: 'main', amt: 240 },
    { id: 'salon', type: 'e', cat: 'beauty', note: 'Салон', acc: 'main', amt: 1390, funding: [
      { acc: 'main', amt: 890, nat: 890, cur: 'RUB' },
      { acc: 'trip', amt: 500, nat: 500, cur: 'RUB' },
    ] },
  ];
  await openApp(page, { accounts, entries });
  await page.locator('.tabs [data-v=hist]').click();
  const history = page.locator('#hlist');
  const row = history.locator('[data-id=salon]');
  await expect(history.locator('[data-id=salary]')).toContainText('32 000 ₽');
  await expect(history.locator('[data-id=transfer]')).toContainText('Основная карта → Бьюти');
  await expect(history.locator('[data-id=ordinary]')).not.toContainText('В план дня:');
  await expect(row).toContainText('Всего 1 390 ₽');
  await expect(row).toContainText('Основная карта 890 ₽ · Бьюти 500 ₽');
  await expect(row).toContainText('В план дня: 890 ₽');
  await row.click();
  await expect(funding(page)).toContainText('В план дня: 890 ₽');
  await expect(page.locator('#f_fa_0')).toHaveValue('500');
  await page.fill('#f_note', 'Салон после работы');
  await submit(page);
  await expect(row).toContainText('Салон после работы');
  await expect(row).toContainText('В план дня: 890 ₽');
  expect((await snapshot(page)).entries.find(e => e.id === 'salon').funding).toEqual(entries[3].funding);
});

test('одна покупка из трёх источников, редактирование и удаление', async ({ page }) => {
  await openApp(page);
  await page.locator('.tabs .plus').click();
  await chooseAccount(page, 'trip');
  await page.fill('#f_note', 'Пятёрочка');
  await page.fill('#f_amt', '100');
  await expect(funding(page)).toContainText('Не хватает 39 ₽');
  await chooseAdditional(page, /Резервная карта.*20 ₽/);
  await expect(funding(page)).toContainText('Не хватает 19 ₽');
  await submit(page);
  await expect(page.locator('#f_err')).toBeVisible();
  expect((await snapshot(page)).entries).toHaveLength(0);
  await funding(page).getByRole('button', { name: 'Добрать из свободных средств' }).click();
  await expect(funding(page)).toContainText('Распределение по источникам');
  await expect(funding(page)).toContainText('Основная карта19 ₽');
  await expect(funding(page)).not.toContainText('Не хватает');
  await submit(page);
  await expect(page.locator('#ov')).toBeHidden();
  const state = await snapshot(page);
  expect(state.entries).toHaveLength(1);
  const [entry] = state.entries;
  expect(entry).toMatchObject({ amt: 100, type: 'e', cat: 'prod', note: 'Пятёрочка' });
  expect(entry.funding.map(({ acc, amt }) => [acc, amt])).toEqual([['trip', 61], ['other', 20], ['main', 19]]);
  expect(await totals(page)).toEqual({
    balances: { main: 61, trip: 0, other: 0, gifts: 10 },
    life: 19, cash: 19, freeBefore: 80, category: { prod: 100 }, gross: 100, trips: -61,
  });

  await page.reload();
  await page.click('.tabs [data-a=tab][data-v=hist]');
  const row = page.locator(`[data-a=edit][data-id="${entry.id}"]`);
  await expect(row).toHaveCount(1);
  await row.click();
  await expect(funding(page).locator('.funding-source').filter({ hasText: 'Резервная карта' }).locator('input')).toHaveValue('20');
  await page.fill('#f_amt', '171,01');
  await chooseAdditional(page, /Подарки.*10 ₽/);
  await expect(funding(page)).toContainText('Не хватает 0,01 ₽');
  await submit(page);
  expect((await snapshot(page)).entries[0].amt).toBe(100);

  await page.fill('#f_amt', '165');
  await expect(funding(page)).toContainText('Подарки4 ₽');
  await submit(page);
  expect((await snapshot(page)).entries).toHaveLength(1);
  expect(await totals(page)).toMatchObject({
    balances: { main: 0, trip: 0, other: 0, gifts: 6 },
    life: 80, cash: 80, category: { prod: 165 }, gross: 165,
  });
  await row.click();
  await page.locator('[data-a=askDel]').click();
  await page.locator('[data-a=delEntry]').click();
  expect((await snapshot(page)).entries).toHaveLength(0);
  expect(await totals(page)).toMatchObject({
    balances: { main: 80, trip: 61, other: 20, gifts: 10 },
    life: 0, cash: 0, category: {}, gross: 0,
  });
});

test('покупка ровно на остаток сохраняется в прежнем формате', async ({ page }) => {
  await openApp(page);
  await page.locator('.tabs .plus').click();
  await chooseAccount(page, 'trip');
  await page.fill('#f_note', 'Пятёрочка');
  await page.fill('#f_amt', '61');
  await page.locator('#f_acc').click();
  await expect(page.getByRole('button', { name: 'Оплатить с нескольких счетов' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#f_acc')).toBeFocused();
  await expect(funding(page)).not.toContainText('С основного счёта');
  await expect(funding(page)).not.toContainText('Распределение по источникам');
  await submit(page);
  const [entry] = (await snapshot(page)).entries;
  expect(entry).toMatchObject({ amt: 61, acc: 'trip' });
  expect(entry.funding).toBeUndefined();
  expect(await totals(page)).toMatchObject({ balances: { trip: 0 }, life: 0, gross: 61 });
});

test('архив задействованного счёта сохраняет покупку и её распределение', async ({ page }) => {
  await openApp(page);
  await page.locator('.tabs .plus').click();
  await chooseAccount(page, 'trip');
  await page.fill('#f_note', 'Пятёрочка');
  await page.fill('#f_amt', '161');
  await chooseAdditional(page, /Резервная карта.*20 ₽/);
  await funding(page).getByRole('button', { name: 'Добрать из свободных средств' }).click();
  await submit(page);
  const [entry] = (await snapshot(page)).entries;

  await page.locator('.ux-wallet-nav [data-a=walletPage][data-v=cards]').click();
  await page.locator('.ux-wallet-page [data-a=editAcc][data-id=other]').click();
  await page.locator('#ov [data-a=askDel]').click();
  await page.locator('#ov [data-a=delAcc]').click();
  await expect(page.locator('.ux-wallet-page h3')).toHaveText('Другие карты');
  await page.click('[data-a=walletBack]');
  const archived = await snapshot(page);
  expect(archived.accounts.find(a => a.id === 'other').archived).toBe(true);
  expect(archived.entries).toEqual([entry]);
  expect(await totals(page)).toMatchObject({ balances: { main: 0, trip: 0, other: 0 }, category: { prod: 161 }, life: 80 });

  await page.click('.tabs [data-a=tab][data-v=hist]');
  await page.locator(`[data-a=edit][data-id="${entry.id}"]`).click();
  await expect(page.locator('#ov .sheet')).toContainText('Резервная карта (архив)20 ₽');
});

test('скрытое банковское уведомление, ручная покупка и отметка платежа сохраняют учёт', async ({ page }) => {
  await openApp(page, { simple: false, bank: true, payment: true });
  await expect(page.locator('[data-a=bankAdd][data-id=bank1]')).toHaveCount(0);
  await page.locator('.tabs .plus').click();
  await chooseAccount(page, 'main');
  await page.fill('#f_note', 'Пятёрочка');
  await page.fill('#f_amt', '100');
  await expect(funding(page)).toContainText('Не хватает 20 ₽');
  await chooseAdditional(page, /Резервная карта.*20 ₽/);
  await submit(page);
  expect((await snapshot(page)).bankQ).toEqual([expect.objectContaining({ id: 'bank1' })]);
  expect(await totals(page)).toMatchObject({ life: 80, cash: 80, gross: 100 });

  await page.click('.tabs [data-a=tab][data-v=plan]');
  const ym = await page.evaluate(() => window.fundingTest.getToday().slice(0, 7));
  await page.getByRole('group',{name:'Разделы плана'}).getByRole('button',{name:'Платежи',exact:true}).click();
  await page.locator('.plan-bills').locator(`[data-a=toggle][data-id=bill][data-v="${ym}"]`).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Записать' }).click();
  await expect(funding(page)).toContainText('Не хватает 39 ₽');
  await chooseAdditional(page, /Подарки.*10 ₽/);
  await expect(funding(page)).toContainText('Не хватает 29 ₽');
  await page.fill('#f_amt', '71');
  await submit(page);
  expect((await snapshot(page)).entries).toHaveLength(2);
  expect((await snapshot(page)).entries[1]).toMatchObject({ rid: 'bill', amt: 71, cat: 'conn', note: 'Интернет' });
  expect(await page.evaluate(ym => window.fundingTest.doneFor('rid', 'bill', ym), ym)).toBe(true);
  expect(await totals(page)).toMatchObject({ cash: 80, life: 80, gross: 171, category: { prod: 100, conn: 71 } });
});

test('валютные списания и сумма покупки переживают экспорт, восстановление и конфликт синхронизации', async ({ page }) => {
  const accounts = initialAccounts.map(a => a.id === 'other' ? { ...a, cur: 'USD', start: 0.25 } : a);
  await openApp(page, { accounts });
  await page.locator('.tabs .plus').click();
  await chooseAccount(page, 'trip');
  await page.fill('#f_note', 'Пятёрочка');
  await page.fill('#f_amt', '100');
  await chooseAdditional(page, /Резервная карта.*0,25/);
  await funding(page).getByRole('button', { name: 'Добрать из свободных средств' }).click();
  await expect(funding(page)).toContainText('0,25 $');
  await submit(page);
  expect(await totals(page)).toMatchObject({ balances: { main: 61, trip: 0, other: 0 }, cash: 19 });
  const [entry] = (await snapshot(page)).entries;
  const result = await page.evaluate(entry => {
    const { merge3, validFunding, backup, restore, exportText } = window.fundingTest;
    const remote = { ...entry, amt: 101, funding: entry.funding.map(p => p.acc === 'main' ? { ...p, amt: 20, nat: 20 } : p) };
    const local = { ...entry, note: 'Уточнение' };
    const merged = merge3(entry, local, remote);
    const conflict = merge3(entry, { ...local, amt: 61, funding: undefined }, remote);
    return {
      restored: restore().entries[0], exported: JSON.parse(backup()).data.entries[0],
      text: exportText(), merged, valid: validFunding(merged), conflict,
    };
  }, entry);
  expect(result.restored).toEqual(entry);
  expect(result.exported).toEqual(entry);
  expect(result.text).toContain('расходы 100 (со свободных денег 19, из копилок 61, с других счетов 20)');
  expect(result.text).toContain('Резервная карта 0,25 $ (≈ 20 ₽)');
  expect(result.merged).toMatchObject({ amt: 101, note: 'Уточнение' });
  expect(result.valid).toBe(true);
  expect(result.conflict).toMatchObject({ amt: 61, note: 'Уточнение' });
  expect(result.conflict.funding).toBeUndefined();

  await page.click('.tabs [data-a=tab][data-v=an]');
  await page.locator('[data-a=csvOpen]').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-a=csvGo]').click(),
  ]);
  const csv = await readFile(await download.path(), 'utf8');
  expect(csv.trim().split('\r\n')).toHaveLength(2);
  expect(csv).toContain('Расход;Продукты;100;Пятёрочка');
  expect(csv).toContain('Отпуск 61 ₽ / Резервная карта 0,25 $ (≈ 20 ₽) / Основная карта 19 ₽');
});

test('выбор источников помещается на узком экране во всех темах', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const accounts = initialAccounts.map(a => a.id === 'other'
    ? { ...a, name: 'Длинное название запасного счёта для крупных покупок' } : a);
  await openApp(page, { accounts });
  await page.locator('.tabs .plus').click();
  await chooseAccount(page, 'trip');
  await page.fill('#f_amt', '100');
  await funding(page).getByRole('button', { name: 'Добрать с другого счёта' }).click();
  await expect(funding(page).locator('#f_sources')).toBeVisible();
  const layouts = await page.evaluate(() => {
    const root = document.documentElement;
    const panel = document.querySelector('#f_funding');
    root.classList.add('cheer', 'bigtext');
    return window.fundingTest.themes().map(theme => {
      root.dataset.pet = theme;
      const bounds = panel.getBoundingClientRect();
      return { theme, visible: bounds.width > 0, fits: panel.scrollWidth <= panel.clientWidth && bounds.right <= innerWidth };
    });
  });
  expect(layouts.length).toBeGreaterThan(1);
  for (const { theme, visible, fits } of layouts) expect(visible && fits, theme).toBe(true);
});

test('ручные суммы с копилкой и валютным счётом сохраняются при изменении даты, заметки и синхронизации', async ({ page }) => {
  const accounts = [
    { ...initialAccounts[0], start: 8500 },
    { ...initialAccounts[1], name: 'Бьюти', start: 4200 },
    { ...initialAccounts[2], cur: 'USD', start: 30 },
  ];
  await openApp(page, { accounts });
  await page.locator('.tabs .plus').click();
  await page.fill('#f_note', 'Пятёрочка');
  await page.fill('#f_amt', '5000');
  await expect(funding(page)).not.toContainText('С основного счёта');
  await page.locator('#f_acc').click();
  await page.getByRole('button', { name: 'Оплатить с нескольких счетов' }).click();
  await funding(page).getByRole('button', { name: /Бьюти.*4\s200 ₽/ }).click();
  const beauty = funding(page).locator('.funding-source').filter({ hasText: 'Бьюти' });
  await beauty.locator('input').fill('4300');
  await expect(beauty.locator('.funding-short')).toHaveText('На «Бьюти» не хватает 100 ₽');
  await expect(funding(page).locator('#f_funding_status')).not.toContainText(/не хватает\s+4\s*300 ₽/i);
  await submit(page);
  await expect(page.locator('#f_err')).toHaveText('На «Бьюти» не хватает 100 ₽');
  expect((await snapshot(page)).entries).toHaveLength(0);
  await beauty.locator('input').fill('');
  await expect(beauty).toContainText('Укажи сумму или убери счёт.');
  await expect(funding(page).getByRole('button', { name: /Добрать/ })).toHaveCount(0);
  await submit(page);
  expect((await snapshot(page)).entries).toHaveLength(0);
  await beauty.locator('input').fill('3000');
  await expect(funding(page)).toContainText(/С основного счёта\s*2\s000 ₽/);

  await funding(page).getByRole('button', { name: '+ Ещё счёт', exact: true }).click();
  await funding(page).getByRole('button', { name: /Резервная карта.*30 \$/ }).click();
  const other = funding(page).locator('.funding-source').filter({ hasText: 'Резервная карта' });
  await other.locator('input').fill('800');
  await expect(funding(page)).toContainText(/С основного счёта\s*1\s200 ₽/);
  await other.getByRole('button', { name: 'Убрать Резервная карта' }).click();
  await expect(funding(page)).toContainText(/С основного счёта\s*2\s000 ₽/);
  await funding(page).getByRole('button', { name: '+ Ещё счёт', exact: true }).click();
  await funding(page).getByRole('button', { name: /Резервная карта.*30 \$/ }).click();
  await other.locator('input').fill('800');
  await submit(page);
  await expect(page.locator('#ov')).toBeHidden();
  const base = await snapshot(page);
  const [entry] = base.entries;
  expect(entry).toMatchObject({ amt: 5000, acc: 'main' });
  expect(entry.funding).toEqual([
    { acc: 'main', amt: 1200, nat: 1200, cur: 'RUB' },
    { acc: 'trip', amt: 3000, nat: 3000, cur: 'RUB' },
    { acc: 'other', amt: 800, nat: 10, cur: 'USD' },
  ]);
  expect(await totals(page)).toMatchObject({ balances: { main: 7300, trip: 1200, other: 20 }, gross: 5000, life: 1200 });

  await page.reload();
  await page.click('.tabs [data-a=tab][data-v=hist]');
  const row = page.locator(`[data-a=edit][data-id="${entry.id}"]`);
  await expect(row).toHaveCount(1);
  await row.click();
  await expect(beauty.locator('input')).toHaveValue('3000');
  await expect(other.locator('input')).toHaveValue('800');
  await page.fill('#f_note', 'Пятёрочка, уточнение');
  const date = new Date(entry.date + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() - 1);
  await page.getByRole('button', { name: 'Сегодня', exact: true }).click();
  await page.locator('#pk [data-d="' + date.toISOString().slice(0, 10) + '"]').first().click();
  await submit(page);
  await expect(page.locator('#ov')).toBeHidden();
  const edited = (await snapshot(page)).entries[0];
  expect(edited.date).not.toBe(entry.date);
  expect(edited.funding).toEqual(entry.funding);
  expect(edited.id).toBe(entry.id);

  const sync = await page.evaluate(base => {
    const remote = structuredClone(base);
    remote.entries[0].cls = 'mind';
    remote.entries[0].clsSet = true;
    return fundingTest.syncFixture(base, remote);
  }, base);
  expect(sync.state).toBe('ok');
  expect(sync.uploaded.entries).toEqual([expect.objectContaining({
    id: entry.id, funding: entry.funding, date: edited.date, note: edited.note, cls: 'mind',
  })]);

  await row.click();
  await page.locator('[data-a=askDel]').click();
  await page.locator('[data-a=delEntry]').click();
  expect((await snapshot(page)).entries).toHaveLength(0);
  expect(await totals(page)).toMatchObject({ balances: { main: 8500, trip: 4200, other: 30 }, gross: 0 });
});

test('В план дня: возврат, редкое, обязательный платёж, planSpend≠live и FX', async ({ page }) => {
  const accounts = [
    { id: 'main', name: 'Основная карта', type: 'main', start: 20000 },
    { id: 'trip', name: 'Бьюти', type: 'save', start: 5000 },
    { id: 'vtb', name: 'ВТБ', type: 'other', start: 3000, live: false, planSpend: true },
    { id: 'usd', name: 'Dollar', type: 'other', start: 50, cur: 'USD', live: true, planSpend: true },
  ];
  const entries = [
    {
      id: 'salon', type: 'e', cat: 'beauty', note: 'Салон', acc: 'main', amt: 1390,
      funding: [
        { acc: 'main', amt: 890, nat: 890, cur: 'RUB' },
        { acc: 'trip', amt: 500, nat: 500, cur: 'RUB' },
      ],
    },
    { id: 'back', type: 'i', cat: 'refund', note: 'Возврат: Салон', acc: 'main', amt: 200, for: 'salon' },
    {
      id: 'rareBuy', type: 'e', cat: 'gift', note: 'Ноутбук', acc: 'main', amt: 2000,
      funding: [
        { acc: 'main', amt: 1200, nat: 1200, cur: 'RUB' },
        { acc: 'trip', amt: 800, nat: 800, cur: 'RUB' },
      ],
    },
    {
      id: 'bill', type: 'e', cat: 'conn', note: 'Интернет', acc: 'main', amt: 700, rid: 'bill',
      funding: [
        { acc: 'main', amt: 400, nat: 400, cur: 'RUB' },
        { acc: 'trip', amt: 300, nat: 300, cur: 'RUB' },
      ],
    },
    {
      id: 'cardPlan', type: 'e', cat: 'trans', note: 'Метро', acc: 'vtb', amt: 150,
      funding: [
        { acc: 'vtb', amt: 100, nat: 100, cur: 'RUB' },
        { acc: 'trip', amt: 50, nat: 50, cur: 'RUB' },
      ],
    },
    {
      id: 'fxBuy', type: 'e', cat: 'cafe', note: 'Coffee', acc: 'usd', amt: 900,
      funding: [
        { acc: 'usd', amt: 900, nat: 10, cur: 'USD' },
        { acc: 'trip', amt: 0, nat: 0, cur: 'RUB' },
      ],
    },
  ];
  /* fxBuy с нулевым вторым источником не multi — пересоберём без нуля */
  entries[5] = {
    id: 'fxBuy', type: 'e', cat: 'cafe', note: 'Coffee', acc: 'main', amt: 1800,
    funding: [
      { acc: 'main', amt: 900, nat: 900, cur: 'RUB' },
      { acc: 'usd', amt: 900, nat: 10, cur: 'USD' },
    ],
  };

  await openApp(page, {
    accounts,
    entries,
    rare: [{ id: 'r1', name: 'Ноутбук', cat: 'gift', amt: 120000 }],
    extra: { rates: { USD: 90 } },
  });
  await page.locator('.tabs [data-v=hist]').click();
  const history = page.locator('#hlist');

  const math = await page.evaluate(() => ({
    salon: fundingTest.planOf('salon'),
    rare: fundingTest.planOf('rareBuy'),
    bill: fundingTest.planOf('bill'),
    card: fundingTest.planOf('cardPlan'),
    fx: fundingTest.planOf('fxBuy'),
  }));

  /* возврат уменьшает вклад в дневной план пропорционально доле с plan-счетов */
  expect(math.salon.plan).toBeCloseTo(890 - 200 * (890 / 1390), 5);
  expect(math.salon.free).toBe(890);
  expect(math.salon.day).toBeCloseTo(math.salon.plan + 100 + 1800, 5);
  expect(math.salon.cash).toBeCloseTo(890 + 1800 - 200 * (890 / 1390), 5);

  expect(math.rare).toMatchObject({ plan: 0, free: 0 });
  expect(math.bill).toMatchObject({ plan: 0, free: 0 });
  expect(math.card).toMatchObject({ plan: 100, free: 0 });
  expect(math.fx).toMatchObject({ plan: 1800, free: 1800 });

  const salonText = await history.locator('[data-id=salon]').innerText();
  expect(salonText).toMatch(/В план дня:/);
  expect(salonText).toMatch(/после возвратов/);
  expect(salonText).not.toMatch(/со свободных денег/);
  await expect(history.locator('[data-id=rareBuy]')).toContainText('В план дня: 0 ₽');
  await expect(history.locator('[data-id=bill]')).toContainText('В план дня: 0 ₽');
  await expect(history.locator('[data-id=cardPlan]')).toContainText('В план дня: 100 ₽');
  await expect(history.locator('[data-id=cardPlan]')).toContainText('со свободных денег: 0 ₽');
  await expect(history.locator('[data-id=fxBuy]')).toContainText('В план дня: 1 800 ₽');
  await expect(history.locator('[data-id=fxBuy]')).toContainText('Всего 1 800 ₽');
});

test('форма траты: Сохранить, закрытие и поле доступны при укороченной видимой области', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 360, height: 560 });
  await openApp(page, {
    accounts: [
      { id: 'main', name: 'Основная карта', type: 'main', start: 80 },
      { id: 'trip', name: 'Бьюти', type: 'save', start: 61 },
      { id: 'other', name: 'Резервная карта', type: 'other', start: 20 },
    ],
    entries: [{
      id: 'salon', type: 'e', cat: 'beauty', note: 'Салон', acc: 'main', amt: 1390,
      funding: [
        { acc: 'main', amt: 890, nat: 890, cur: 'RUB' },
        { acc: 'trip', amt: 500, nat: 500, cur: 'RUB' },
      ],
    }],
  });
  await page.locator('.tabs [data-v=hist]').click();
  await page.locator('#hlist [data-id=salon]').click();
  const sheet = page.locator('#ov .expense-sheet');
  const save = sheet.getByRole('button', { name: 'Сохранить' });
  const close = sheet.getByRole('button', { name: 'Закрыть' });
  const amount = page.locator('#f_fa_0');
  await amount.focus();

  // Layout viewport stays full height when the Android browser resizes only the visual viewport.
  await page.evaluate(() => {
    Object.defineProperty(visualViewport, 'height', { configurable: true, value: 320 });
    visualViewport.dispatchEvent(new Event('resize'));
  });
  const layout = await sheet.evaluate(el => {
    const body = el.querySelector('.expense-body');
    const field = el.querySelector('#f_fa_0').getBoundingClientRect();
    const footer = el.querySelector('.expense-footer').getBoundingClientRect();
    return {
      fieldTop: field.top,
      fieldBottom: field.bottom,
      bodyTop: body.getBoundingClientRect().top,
      footerTop: footer.top,
      footerBottom: footer.bottom,
      canScroll: body.scrollHeight > body.clientHeight + 1,
    };
  });
  expect(layout.canScroll).toBe(true);
  expect(layout.footerBottom).toBeLessThanOrEqual(320);
  expect(layout.fieldBottom).toBeLessThanOrEqual(layout.footerTop);
  expect(layout.fieldTop).toBeGreaterThanOrEqual(layout.bodyTop);
  await expect(amount).toBeFocused();
  await expect(save).toBeInViewport();
  await expect(close).toBeInViewport();
});

test('ожидаемый возврат и режим учёта сохраняются при выборе даты и счёта и при редактировании', async ({ page }) => {
  const accounts = initialAccounts.map(a => ({ ...a, start: 2000 }));
  await openApp(page, { accounts });
  await page.locator('.tabs .plus').click();
  const share = page.getByRole('switch', { name: 'Делю с кем-то' });
  const refund = page.getByLabel('Сколько вернут');
  const mode = page.locator('[data-a=expenseMode]');
  await expect(share).toBeVisible();
  await expect(refund).toBeHidden();
  await page.fill('#f_amt', '1200');
  await page.getByLabel('На что', { exact: true }).fill('Пятёрочка');
  await expect(page.locator('#f_cat')).toHaveValue('prod');
  await share.check();
  await refund.fill('325,50');
  const today = await page.evaluate(() => window.fundingTest.getToday());
  const yesterday = new Date(today + 'T12:00:00Z');
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const date = yesterday.toISOString().slice(0, 10);
  await page.getByRole('button', { name: 'Сегодня', exact: true }).click();
  await page.locator('#pk [data-d="' + date + '"]').first().click();
  await expect(page.locator('#f_date_label')).toHaveText('Вчера');
  await page.locator('#f_acc').click();
  await page.getByRole('dialog', { name: 'Счёт' }).getByRole('option', { name: /Резервная карта/ }).click();

  for (const [current, next] of [
    ['В бюджете', 'Только изменить остаток'],
    ['Только изменить остаток', 'Только в истории'],
    ['Только в истории', 'В бюджете'],
    ['В бюджете', 'Только изменить остаток'],
  ]) {
    await mode.click();
    const menu = page.getByRole('dialog', { name: 'Как учесть' });
    await expect(menu.locator('[aria-selected=true]')).toContainText(current);
    await expect(menu.locator('[aria-selected=true] .ck')).toHaveText('✓');
    await menu.getByRole('option', { name: new RegExp(next) }).click();
    await expect(menu).toBeHidden();
    await expect(mode).toContainText(next);
    await expect(refund).toHaveValue('325,50');
  }
  await submit(page);
  const [entry] = (await snapshot(page)).entries;
  expect(entry).toMatchObject({ amt: 1200, acc: 'other', date, split: 325.5, skip: true, nobal: false });
  await page.locator('.tabs [data-v=hist]').click();
  await page.locator('#hlist [data-id="' + entry.id + '"]').click();
  await expect(page.locator('#f_amt')).toHaveValue('1200');
  await expect(page.locator('#f_acc')).toHaveValue('other');
  await expect(page.locator('#f_date_label')).toHaveText('Вчера');
  await expect(share).toBeChecked();
  await expect(refund).toHaveValue('325.5');
  await expect(mode).toContainText('Только изменить остаток');
  await page.getByRole('button', { name: 'Половина' }).click();
  await expect(refund).toHaveValue('600');
  await mode.click();
  await page.getByRole('option', { name: /Только в истории/ }).click();
  await submit(page);
  expect((await snapshot(page)).entries[0]).toMatchObject({ id: entry.id, split: 600, skip: true, nobal: true });
});

for (const [view, width] of [['i', 320], ['r', 390]]) {
  test(`«Как учесть» под датой, выбор и сохранение режима: ${view}, ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    const accounts = initialAccounts.map(a => ({ ...a, start: 2000 }));
    const entries = [{ id: 'purchase', type: 'e', cat: 'prod', amt: 800, acc: 'main', note: 'Продукты' }];
    await openApp(page, { accounts, entries });
    await page.locator('.tabs .plus').click();
    const sheet = page.locator('#ov .entry-tabs-sheet');
    const mode = sheet.getByRole('button', { name: /Как учесть/ });
    await sheet.locator('[data-a=stype][data-v=t]').click();
    await expect(mode).toHaveCount(0);
    await sheet.locator(`[data-a=stype][data-v=${view}]`).click();
    await expect(sheet.locator('.entry-date ~ [data-a=expenseMode]')).toBeVisible();
    await expect(sheet.getByText('Дополнительно', { exact: true })).toHaveCount(0);
    await expect(sheet.locator('#f_acc')).toHaveCount(1);
    await expect(mode).toContainText('В бюджете');

    await page.locator('#f_amt').fill('300');
    if (view === 'r') await page.locator('#f_for').selectOption('purchase');
    else {
      await page.getByLabel('Откуда доход').fill('Зарплата');
      await expect(page.locator('#f_cat')).toHaveValue('salary');
    }
    await page.locator('#f_acc').selectOption('other');
    const initial = await totals(page);

    const modes = [
      ['В бюджете', 'Только изменить остаток', true, false],
      ['Только изменить остаток', 'Только в истории', true, true],
      ['Только в истории', 'В бюджете', false, false],
    ];
    let entry;
    for (const [current, next, skip, nobal] of modes) {
      await mode.click();
      const menu = page.getByRole('dialog', { name: 'Как учесть' });
      await expect(menu.getByRole('option')).toHaveCount(3);
      await expect(menu.locator('[aria-selected=true]')).toContainText(current);
      await expect(sheet).toHaveAttribute('inert', '');
      await menu.getByRole('option', { name: new RegExp(next) }).click();
      await expect(menu).toBeHidden();
      await expect(mode).toBeFocused();
      await expect(mode).toContainText(next);
      await expect(page.locator('#f_amt')).toHaveValue('300');
      if (view === 'r') await expect(page.locator('#f_for')).toHaveValue('purchase');
      await submit(page);
      await expect(sheet).toBeHidden();
      const saved = (await snapshot(page)).entries.find(e => e.id !== 'purchase');
      if (entry) expect(saved.id).toBe(entry.id);
      entry = saved;
      expect(entry).toMatchObject({ type: 'i', cat: view === 'r' ? 'refund' : 'salary', acc: 'other', amt: 300 });
      expect([!!entry.skip, !!entry.nobal]).toEqual([skip, nobal]);
      if (view === 'r') expect(entry.for).toBe('purchase');
      expect((await totals(page)).balances.other).toBe(initial.balances.other + (nobal ? 0 : 300));
      await page.locator('.tabs [data-v=hist]').click();
      await page.locator(`#hlist [data-id="${entry.id}"]`).click();
      await expect(mode).toContainText(next);
    }
  });
}

for (const [width, height] of [[320, 600], [390, 740]]) {
  test(`базовые поля всех вкладок записи видны без прокрутки на ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => { window.BarcodeDetector = class {}; });
    await openApp(page, { simple: false, entries: [
      { id: 'y1', type: 'i', cat: 'salary', acc: 'main', amt: 42, note: 'Зарплата' },
      { id: 'y2', type: 'i', cat: 'refund', acc: 'main', amt: 24, note: 'За продукты' },
    ] });
    await page.locator('.tabs .plus').click();
    const sheet = page.locator('#ov .entry-tabs-sheet');
    const body = sheet.locator('.entry-body');
    const geometry = async () => body.evaluate(el => ({
      scroll: el.scrollTop, overflow: el.scrollHeight - el.clientHeight,
      head: el.closest('.sheet').querySelector('.expense-headbar').getBoundingClientRect().y,
      amount: el.querySelector('.amtrow').getBoundingClientRect().toJSON(),
      dateHeight: el.querySelector('[data-a=expenseDate]').getBoundingClientRect().height,
      noteHeight: el.querySelector('#f_note').getBoundingClientRect().height,
    }));
    await sheet.evaluate(el => Promise.allSettled(el.getAnimations().map(a => a.finished)));
    const baseline = await geometry();
    for (const [tab, fields] of [['i', '#f_catq, #f_acc'], ['r', '#f_for, #f_acc'], ['t', '#f_from, #f_to'], ['e', '#f_catq, #f_acc']]) {
      await sheet.locator(`[data-a=stype][data-v=${tab}]`).click();
      const bounds = await body.boundingBox();
      const inputs = body.locator(`#f_note, [data-a=expenseDate], [data-a=expenseMode], ${fields}`);
      for (const input of await inputs.all()) {
        const box = await input.boundingBox();
        expect(box.y, await input.getAttribute('id')).toBeGreaterThanOrEqual(bounds.y - 1);
        expect(box.y + box.height, await input.getAttribute('id')).toBeLessThanOrEqual(bounds.y + bounds.height + 1);
      }
      const g = await geometry();
      expect(g.scroll).toBe(0);
      if (tab !== 'e') expect(g.overflow, tab).toBeLessThanOrEqual(1);
      expect(g.head).toBe(baseline.head);
      expect(g.amount).toEqual(baseline.amount);
      expect(g.dateHeight).toBe(baseline.dateHeight);
      expect(g.noteHeight).toBe(baseline.noteHeight);
      if (tab !== 't') {
        await expect(body.locator('.expense-tools [data-a=amtMore]')).toHaveCount(1);
        await expect(body.locator('.expense-tools [data-a=qrScan]')).toHaveCount(1);
      }
      await expect(sheet.getByRole('button', { name: 'Сохранить', exact: true })).toBeInViewport();
    }
  });
}

test('обычная трата из копилки входит в категорию, не увеличивая дневной или категорийный расход', async ({page}) => {
  const accounts = initialAccounts.map(a => ({...a, start: 10000}));
  const entries = [
    {id:'pharmacy-main',type:'e',cat:'pharm',amt:719,acc:'main',note:'Покупка с карты'},
    {id:'pharmacy-pot',type:'e',cat:'pharm',amt:2740,acc:'trip',note:'Покупка из копилки'},
  ];
  await openApp(page,{accounts,entries,extra:{catLim:{pharm:2000}}});
  expect(await totals(page)).toMatchObject({
    balances:{main:9281,trip:7260},life:719,cash:719,gross:3459,category:{pharm:3459}
  });
  await page.locator('#tabs [data-v=an]').click();
  await expect(page.getByRole('heading',{name:'Все расходы'}).locator('..')).toContainText('3 459 ₽');
  await page.getByRole('button',{name:'Категории',exact:true}).click();
  const cat=page.locator('[data-a=catHist][data-v=pharm]');
  await expect(cat.locator('.amt')).toHaveText('3 459 ₽');
  await expect(cat).toContainText('719 ₽ по лимиту из 2 000 ₽');
  await expect(cat.locator('.amt')).not.toHaveClass(/\bout\b/);
  await cat.click();
  await expect(page.locator('#hlist [data-id=pharmacy-pot]')).toBeVisible();
  expect((await snapshot(page)).entries.find(e=>e.id==='pharmacy-pot')).toMatchObject(entries[1]);
});

test('траты из копилки учитывают возвраты, но не переводы и не скрытые из расчётов записи', async ({page}) => {
  const accounts=initialAccounts.map(a=>a.id==='trip'?{...a,archived:true,start:6000}:a);
  const entries=[
    {id:'exp',type:'e',cat:'pharm',amt:1000,acc:'trip',rid:'bill'},
    {id:'linked',type:'i',cat:'refund',for:'exp',amt:200,acc:'trip'},
    {id:'unlinked',type:'i',cat:'refund',for:'none',amt:150,acc:'trip'},
    {id:'proxy',type:'e',cat:'pharm',amt:500,acc:'trip',skip:true},
    {id:'history-only',type:'e',cat:'pharm',amt:900,acc:'trip',skip:true,nobal:true},
    {id:'transfer',type:'t',amt:20,from:'main',to:'trip'},
    {id:'reserve-card',type:'e',cat:'gift',amt:15,acc:'other'},
  ];
  await openApp(page,{accounts,entries});
  expect(await totals(page)).toMatchObject({life:0,cash:0,category:{pharm:800}});
  await page.locator('#tabs [data-v=an]').click();
  await page.getByRole('button',{name:'Категории',exact:true}).click();
  await expect(page.locator('[data-a=catHist][data-v=pharm] .amt')).toHaveText('800 ₽');
  await expect(page.locator('[data-summary=unlinked-refunds] .amt')).toHaveText('+150 ₽');
  await expect(page.locator('[data-a=catHist][data-v=gift]')).toHaveCount(0);
});
