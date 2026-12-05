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
        const original = [ydMeta, ydDownload, ydUpload];
        let version = 'remote', uploaded;
        ydMeta = async () => ({ modified: version });
        ydDownload = async () => ({ data: remote });
        ydUpload = async (_, data) => { uploaded = JSON.parse(data).data; version = 'merged'; };
        try {
          ydBaseSet(base);
          ydSet({ tok: 'fixture', mod: 'base', bk: T, chg: 1, sent: 0 });
          await ydSync();
          return { state: YD.st, uploaded };
        } finally {
          ydSet({ tok: undefined });
          [ydMeta, ydDownload, ydUpload] = original;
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
  if (!(await page.locator('#f_acc').isVisible())) await page.locator('#f_more summary').click();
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
  await expect(funding(page).getByRole('button', { name: '+ Ещё счёт', exact: true })).toBeVisible();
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
  await page.locator('[data-a=toggle][data-id=bill]:not([data-v])').click();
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
  const add = funding(page).getByRole('button', { name: '+ Ещё счёт', exact: true });
  await add.click();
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

  await add.click();
  await funding(page).getByRole('button', { name: /Резервная карта.*30 \$/ }).click();
  const other = funding(page).locator('.funding-source').filter({ hasText: 'Резервная карта' });
  await other.locator('input').fill('800');
  await expect(funding(page)).toContainText(/С основного счёта\s*1\s200 ₽/);
  await other.getByRole('button', { name: 'Убрать Резервная карта' }).click();
  await expect(funding(page)).toContainText(/С основного счёта\s*2\s000 ₽/);
  await add.click();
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
  await page.locator('#fm [data-a=sdate][data-v=y]').click();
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

test('форма траты: sticky Сохранить/Отмена и поле доступно при узком viewport', async ({ page }) => {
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
  await expect(sheet).toBeVisible();
  const stick = sheet.locator('.stickb');
  await expect(stick.getByRole('button', { name: 'Отмена' })).toBeVisible();
  await expect(stick.getByRole('button', { name: 'Сохранить' })).toBeVisible();

  const css = await sheet.evaluate(el => {
    const s = getComputedStyle(el);
    const b = getComputedStyle(el.querySelector('.stickb'));
    return { scrollPad: s.scrollPaddingBottom, position: b.position, z: b.zIndex, overflowY: s.overflowY };
  });
  expect(css.position).toBe('sticky');
  expect(Number.parseFloat(css.z)).toBeGreaterThanOrEqual(2);
  expect(Number.parseFloat(css.scrollPad)).toBeGreaterThanOrEqual(58);
  expect(['auto', 'scroll', 'overlay']).toContain(css.overflowY);

  const more = page.locator('#f_more');
  if (!(await more.evaluate(el => el.open))) await more.locator('summary').click();
  const amount = page.locator('#f_fa_0');
  await amount.focus();
  await amount.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  /* имитация занятого низа экрана клавиатурой: видимая область листа укорочена */
  await sheet.evaluate(el => { el.style.maxHeight = '320px'; });
  await amount.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  const layout = await page.evaluate(() => {
    const field = document.getElementById('f_fa_0').getBoundingClientRect();
    const stick = document.querySelector('#ov .expense-sheet .stickb').getBoundingClientRect();
    const sheet = document.querySelector('#ov .expense-sheet');
    return {
      fieldTop: field.top,
      fieldBottom: field.bottom,
      stickTop: stick.top,
      canScroll: sheet.scrollHeight > sheet.clientHeight + 1,
      stickVisible: stick.bottom <= sheet.getBoundingClientRect().bottom + 1,
    };
  });
  expect(layout.canScroll).toBe(true);
  expect(layout.stickVisible).toBe(true);
  expect(layout.fieldBottom).toBeLessThanOrEqual(layout.stickTop + 2);
  expect(layout.fieldTop).toBeGreaterThan(0);
  await expect(amount).toBeFocused();
});
