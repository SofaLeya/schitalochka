const { test, expect } = require('@playwright/test');

const KEY = 'podkopka-v1';
const MARKER = '})();\n/* Новая версия на сайте:';
const ru = (a, b) => String(a).localeCompare(String(b), 'ru', { sensitivity: 'accent', numeric: true });
const sorted = labels => [...labels].sort(ru);

const accounts = [
  { id: 'main', name: 'Яндекс', type: 'main', start: 8000, live: true, planSpend: true },
  { id: 'otp', name: 'ОТП', type: 'other', start: 400, live: true, planSpend: true },
  { id: 'apple', name: 'Apple', type: 'other', start: 300, live: true, planSpend: true },
  { id: 'alpha1', name: 'Альфа', type: 'other', start: 200, live: true, planSpend: true },
  { id: 'alpha2', name: 'альфа', type: 'save', start: 50 },
  { id: 'same1', name: 'Касса', type: 'save', start: 10 },
  { id: 'same2', name: 'Касса', type: 'other', start: 15, live: true, planSpend: true },
  { id: 'empty', name: 'Пустая', type: 'save', start: 0 },
  { id: 'old', name: 'Архивная', type: 'other', start: 0, archived: true, archivedAt: '2026-11-01' },
];

const ccats = [
  { id: 'c_yacht', name: 'Яхта' },
  { id: 'c_apple', name: 'apple' },
  { id: 'c_abon', name: 'Абонемент' },
  { id: 'c_elka', name: 'Елка' },
  { id: 'c_yolka', name: 'Ёлка' },
  { id: 'c_in', name: 'Донаты', inc: true },
];

async function openApp(page, { width = 390, extra = {} } = {}) {
  await page.setViewportSize({ width, height: width === 320 ? 600 : 740 });
  await page.clock.setFixedTime(new Date(2026, 11, 13, 12));
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    if (!html.includes(MARKER)) throw new Error('marker missing');
    const probe = `window.__AS={
      accounts(){return S.accounts.map(a=>({id:a.id,name:a.name,archived:!!a.archived}))},
      cats(){return CATS.map(c=>c.id)},
      icats(){return ICATS.map(c=>c.id)},
      def(){return defAcc()},
      totals(){return {life:lifeNet(S.entries),cash:cashPlanSpent(T,T),bals:Object.fromEntries(S.accounts.map(a=>[a.id,accBalN(a)]))}},
      limits(){S.catLim={prod:3000,cafe:500,trans:2000};save();render()},
      catName(id){return (CMAP[id]||{}).name||id},
      accLabel(id){var a=accById(id);return a?accName(a):id},
      piAcc(sel){
        var box=document.createElement('div');
        box.innerHTML='<select>'+payoutIncomeAccOpts(sel)+'</select>';
        return [].map.call(box.querySelectorAll('option'),function(o){return {id:o.value,selected:o.selected,name:o.textContent}});
      }
    };\n`;
    await route.fulfill({ response, body: html.replace(MARKER, probe + MARKER) });
  });
  await page.addInitScript(({ key, accounts, ccats, extra }) => {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify(Object.assign({
      v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: false,
      g2L: 1, nopet: true, cur: 'RUB', dayLimit: 2000, planFrom: '2026-01-01',
      accounts, ccats, entries: [
        { id: 'food', type: 'e', cat: 'prod', amt: 120, date: '2026-12-12', note: 'Хлеб', acc: 'otp' },
      ],
      recur: [], incomes: [], rules: [], rare: [],
    }, extra)));
  }, { key: KEY, accounts, ccats, extra });
  await page.goto('/index.html');
  await page.waitForFunction(() => window.__AS);
}

const optionPairs = loc => loc.evaluateAll(opts => opts.map(o => [o.value, o.textContent]));
const labelsOf = pairs => pairs.map(([, t]) => t);
async function accNames(page, selector) {
  const ids = await page.locator(selector).evaluateAll(opts => opts.map(o => o.value).filter(Boolean));
  return page.evaluate(ids => ids.map(id => window.__AS.accLabel(id)), ids);
}
const closeSheet = page => page.locator('#ov [data-a=close]').first().click();
async function catNames(page, loc) {
  const ids = await loc.evaluateAll(btns => btns.map(b => b.dataset.cv));
  return page.evaluate(ids => ids.map(id => window.__AS.catName(id)), ids);
}

const liveIds = accounts.filter(a => (a.type === 'main' || (a.type === 'other' && a.live)) && !a.archived).map(a => a.id);
const lockedIds = ['alpha2', 'same1', 'empty', 'old'];

async function openPayoutSheet(page) {
  await page.locator('.tabs [data-a=tab][data-v=plan]').click();
  await page.getByRole('button', { name: 'Копилки', exact: true }).click();
  await expect.poll(async () => {
    if (await page.locator('#po_inc').isVisible().catch(() => false)) return true;
    const fold = page.locator('.pot-configured-pending');
    if (await fold.count() && !(await fold.evaluate(el => el.open).catch(() => false))) {
      await fold.locator('summary').click({ timeout: 1000 }).catch(() => {});
    }
    const btn = page.locator('[data-a=applyP]').first();
    if (!(await btn.isVisible().catch(() => false))) return false;
    await btn.click({ timeout: 1000 }).catch(() => {});
    return page.locator('#po_inc').isVisible().catch(() => false);
  }, { timeout: 15000 }).toBe(true);
}

async function snapshotState(page) {
  return page.evaluate(key => {
    const d = JSON.parse(localStorage.getItem(key));
    return {
      accountIds: d.accounts.map(a => a.id),
      accountNames: d.accounts.map(a => a.name),
      entry: d.entries.map(e => ({ id: e.id, acc: e.acc, cat: e.cat, amt: e.amt })),
      totals: window.__AS.totals(),
      def: window.__AS.def(),
      cats: window.__AS.cats(),
      icats: window.__AS.icats(),
    };
  }, KEY);
}

test('расход: категории, поиск, счета и сохранённый выбор', async ({ page }) => {
  await openApp(page);
  const before = await snapshotState(page);
  expect(before.def).toBe('main');
  expect(before.accountIds).toEqual(accounts.map(a => a.id));

  await page.locator('.tabs .plus').click();
  await expect(page.locator('#f_acc')).toHaveValue('main');
  const accOpts = await optionPairs(page.locator('#f_acc option'));
  const accIds = accOpts.map(([id]) => id);
  expect(accIds.includes('old')).toBeFalsy();
  expect(await accNames(page, '#f_acc option')).toEqual(sorted(await accNames(page, '#f_acc option')));
  expect(accIds.filter(id => id === 'same1' || id === 'same2')).toEqual(['same1', 'same2']);
  expect(accIds.indexOf('alpha1')).toBeLessThan(accIds.indexOf('alpha2'));
  expect(accIds.indexOf('main')).toBeLessThan(accIds.indexOf('apple'));

  await page.locator('#f_catq').click();
  const cats = await catNames(page, page.locator('#f_catl [data-cv]:not(.add)'));
  expect(cats).toEqual(sorted(cats));
  await page.locator('#f_catq').fill('е');
  const found = await catNames(page, page.locator('#f_catl [data-cv]:not(.add)'));
  expect(found.length).toBeGreaterThan(1);
  expect(found).toEqual(sorted(found));

  await closeSheet(page);
  await page.locator('.tabs [data-a=tab][data-v=hist]').click();
  await page.locator('#hlist [data-id=food]').click();
  await expect(page.locator('#f_acc')).toHaveValue('otp');
  await expect(page.locator('#f_cat')).toHaveValue('prod');

  const after = await snapshotState(page);
  expect(after.accountIds).toEqual(before.accountIds);
  expect(after.cats).toEqual(before.cats);
  expect(after.entry).toEqual(before.entry);
  expect(after.totals).toEqual(before.totals);
  expect(after.def).toBe('main');
});

test('доход, перевод и возврат: списки по алфавиту', async ({ page }) => {
  await openApp(page);
  await page.locator('.tabs .plus').click();
  await page.locator('#ov [data-a=stype][data-v=i]').click();
  await page.locator('#f_catq').click();
  const inc = await catNames(page, page.locator('#f_catl [data-cv]:not(.add)'));
  expect(inc).toEqual(sorted(inc));
  expect(await accNames(page, '#f_acc option')).toEqual(sorted(await accNames(page, '#f_acc option')));

  await page.locator('#ov [data-a=stype][data-v=t]').click();
  expect(await accNames(page, '#f_from option')).toEqual(sorted(await accNames(page, '#f_from option')));
  expect(await accNames(page, '#f_to option')).toEqual(sorted(await accNames(page, '#f_to option')));
  const from = await optionPairs(page.locator('#f_from option'));
  const to = await optionPairs(page.locator('#f_to option'));
  expect(from.some(([, t]) => t.includes('(долг)')) || to.some(([, t]) => t.includes('(долг)'))).toBeFalsy();

  await page.locator('#ov [data-a=stype][data-v=r]').click();
  expect(await accNames(page, '#f_acc option')).toEqual(sorted(await accNames(page, '#f_acc option')));
  expect(await page.locator('#f_for option').first().getAttribute('value')).toBe('');
});

test('регулярные платежи и фильтры сохраняют особые пункты и архив', async ({ page }) => {
  await openApp(page);
  await page.locator('.tabs [data-a=tab][data-v=plan]').click();
  const menu = page.getByRole('group', { name: 'Разделы плана' });
  if (await menu.count()) await menu.getByRole('button', { name: 'Платежи', exact: true }).click();
  await page.locator('[data-a=newPlan][data-k=r]').first().click();
  await expect(page.locator('#p_acc')).toHaveValue('main');
  expect(await accNames(page, '#p_acc option')).toEqual(sorted(await accNames(page, '#p_acc option')));
  const pCat = await optionPairs(page.locator('#p_cat option'));
  expect(labelsOf(pCat)).toEqual(sorted(labelsOf(pCat)));
  await closeSheet(page);

  await page.locator('.tabs [data-a=tab][data-v=hist]').click();
  await page.locator('[data-a=hFilt]').click();
  await page.locator('#ov details[data-k=c] summary').click();
  const cats = await optionPairs(page.locator('#h_c option'));
  expect(cats[0]).toEqual(['', 'Все']);
  expect(labelsOf(cats.slice(1))).toEqual(sorted(labelsOf(cats.slice(1))));
  await page.locator('#ov details[data-k=acc] summary').click();
  const accs = await optionPairs(page.locator('#h_acc option'));
  expect(accs[0][1].toLowerCase()).toBe('все');
  const rest = accs.slice(1);
  const archivedAt = rest.findIndex(([id]) => id === 'old');
  expect(archivedAt).toBeGreaterThan(-1);
  const activeNames = await page.evaluate(ids => ids.map(id => window.__AS.accLabel(id)), rest.slice(0, archivedAt).map(([id]) => id));
  const archivedNames = await page.evaluate(ids => ids.map(id => window.__AS.accLabel(id)), rest.slice(archivedAt).map(([id]) => id));
  expect(activeNames).toEqual(sorted(activeNames));
  expect(archivedNames).toEqual(sorted(archivedNames));
  expect(rest.slice(archivedAt).every(([id]) => accounts.find(a => a.id === id && a.archived))).toBeTruthy();
  expect(rest.slice(0, archivedAt).some(([id]) => id === 'old')).toBeFalsy();
});

test('доп. счета: доступные раньше недоступных, внутри группы по имени', async ({ page }) => {
  await openApp(page);
  await page.locator('.tabs .plus').click();
  await page.selectOption('#f_acc', 'main');
  await page.fill('#f_amt', '20000');
  await page.fill('#f_note', 'Крупная покупка');
  const more = page.locator('#f_funding [data-a=fundingOpen]');
  await expect(more).toBeVisible();
  const rows = page.locator('#f_funding_choices .funding-row');
  await expect.poll(async () => {
    if (await rows.count()) return true;
    const btn = page.locator('#f_funding [data-a=fundingOpen]');
    if (await btn.isVisible() && (await btn.getAttribute('aria-expanded')) !== 'true') await btn.click();
    return (await rows.count()) > 0;
  }, { timeout: 10000 }).toBe(true);
  await expect(rows.first()).toBeVisible();
  const names = await rows.evaluateAll(btns => btns.map(b => ({
    name: b.querySelector('span').textContent,
    disabled: b.disabled,
  })));
  const open = names.filter(x => !x.disabled).map(x => x.name);
  const shut = names.filter(x => x.disabled).map(x => x.name);
  expect(open).toEqual(sorted(open));
  expect(shut).toEqual(sorted(shut));
  expect(names.slice(0, open.length).every(x => !x.disabled)).toBeTruthy();
  expect(shut).toContain('Пустая');
});

test('мобильный список 320', async ({ page }) => {
  await openApp(page, { width: 320 });
  await page.locator('.tabs .plus').click();
  await page.locator('#f_catq').click();
  const cats = await catNames(page, page.locator('#f_catl [data-cv]:not(.add)'));
  expect(cats).toEqual(sorted(cats));
  const box = await page.locator('#ov .sheet').boundingBox();
  expect(box.width).toBeLessThanOrEqual(320);
});

test('лимиты и выбор копилки по алфавиту', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => window.__AS.limits());
  await page.locator('.tabs [data-a=tab][data-v=an]').click();
  await page.locator('[data-a=analysisSection][data-v=categories]').click();
  await page.locator('[data-a=catLim]').click();
  await page.locator('[data-a=climMove]').click();
  const from = await optionPairs(page.locator('#mv_f option'));
  expect(labelsOf(from).map(t => t.replace(/\s*\(.*\)$/, ''))).toEqual(sorted(labelsOf(from).map(t => t.replace(/\s*\(.*\)$/, ''))));
  const to = await optionPairs(page.locator('#mv_t option'));
  expect(labelsOf(to).map(t => t.replace(/\s*\(.*\)$/, ''))).toEqual(sorted(labelsOf(to).map(t => t.replace(/\s*\(.*\)$/, ''))));
  await closeSheet(page);

  await page.locator('.tabs [data-a=tab][data-v=plan]').click();
  await page.locator('[data-a=itab][data-v=save]').click();
  await page.locator('[data-a=potWizardPick]').first().click();
  await expect(page.getByRole('heading', { name: 'Какую копилку пополнять?' })).toBeVisible();
  const pots = await page.locator('.pot-plan-row .t').allTextContents();
  expect(pots).toEqual(sorted(pots));
});

test('выплата: .pi_acc и #po_from по алфавиту, выбор и доступность', async ({ page }) => {
  await openApp(page, { extra: {
    incomes: [{ id: 'pay', name: 'Зарплата', amt: 8000, day: 13, acc: 'otp' }],
    rules: [{ id: 'pot', name: 'Подушка', amt: 1500, day: 13, acc: 'empty' }],
  }});
  const before = await snapshotState(page);
  expect(before.accountIds).toEqual(accounts.map(a => a.id));

  await openPayoutSheet(page);
  await expect(page.locator('#po_from')).toBeVisible();
  const from = await optionPairs(page.locator('#po_from option'));
  expect(from[0]).toEqual(['', 'Выбери счёт']);
  const fromIds = from.slice(1).map(([id]) => id);
  expect([...fromIds].sort()).toEqual([...liveIds].sort());
  expect(fromIds.some(id => lockedIds.includes(id))).toBeFalsy();
  expect(await accNames(page, '#po_from option')).toEqual(sorted(await accNames(page, '#po_from option')));
  await expect(page.locator('#po_from')).toHaveValue('');
  await page.locator('#po_from').selectOption('otp');
  await expect(page.locator('#po_from')).toHaveValue('otp');

  await page.locator('[data-a=poDo]').click();
  const dlg = page.locator('.dlg.po-inc-dlg');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('.pi_acc')).toHaveValue('otp');
  const pi = await optionPairs(dlg.locator('.pi_acc option'));
  const piIds = pi.map(([id]) => id);
  expect([...piIds].sort()).toEqual([...liveIds].sort());
  expect(piIds.some(id => lockedIds.includes(id))).toBeFalsy();
  expect(await accNames(page, '.pi_acc option')).toEqual(sorted(await accNames(page, '.pi_acc option')));
  await dlg.locator('.pi_acc').selectOption('apple');
  await expect(dlg.locator('.pi_acc')).toHaveValue('apple');
  await dlg.locator('button.no').click();
  await expect(dlg).toHaveCount(0);
  await expect(page.locator('#po_from')).toHaveValue('otp');

  const savePick = await page.evaluate(() => window.__AS.piAcc('alpha2'));
  expect(savePick.map(o => o.id).sort()).toEqual([...liveIds, 'alpha2'].sort());
  expect(savePick.some(o => o.id === 'old' || o.id === 'empty' || o.id === 'same1')).toBeFalsy();
  expect(savePick.find(o => o.selected).id).toBe('alpha2');
  expect(savePick.map(o => o.name)).toEqual(sorted(savePick.map(o => o.name)));

  const after = await snapshotState(page);
  expect(after.accountIds).toEqual(before.accountIds);
  expect(after.totals).toEqual(before.totals);
});
