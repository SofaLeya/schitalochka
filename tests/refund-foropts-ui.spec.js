/**
 * UI: выбор траты для возврата через #f_for (не прямой for= в seed сценария сохранения).
 * Межмесячная привязка, сохранение без изменений, отвязка, копейки.
 */
const { test, expect } = require('@playwright/test');
const path = require('path');
const { mkdirSync } = require('fs');

const KEY = 'podkopka-v1';
const MARKER = '})();\n/* Новая версия на сайте:';
const SHOT = '/tmp/sch-foropts-fix/screens';
mkdirSync(SHOT, { recursive: true });

async function openApp(page, { T = '2026-12-02', accounts, entries = [], extra = {} } = {}) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    if (!html.includes(MARKER)) throw new Error('marker missing');
    const probe = `window.__RF={
      T(){return T},
      setT(d){T=d;save();render()},
      run(code){return eval('(function(){'+code+'\\n})()')},
      bal(){return Math.round(accBal(accById('main'))*100)/100},
      bals(){return Object.fromEntries(S.accounts.map(a=>[a.id,Math.round(accBal(a)*100)/100]))},
      back(id){var e=S.entries.find(x=>x.id===id);if(!e)return null;var LK=refLinks(),b=backOf(e,LK);return{back:b.back,pend:b.pend,net:netOf(e,LK),linked:LK.linked}},
      entry(id){var e=S.entries.find(x=>x.id===id);return e?{id:e.id,for:e.for,date:e.date,amt:e.amt,type:e.type,cat:e.cat,note:e.note,split:e.split}:null},
      refunds(){return S.entries.filter(function(x){return x.cat==='refund'}).map(function(e){return{id:e.id,for:e.for,date:e.date,amt:e.amt,note:e.note}})},
      day(){return dayNet(T).v},
      life(){return lifeNet(S.entries)},
      links(){return refLinks().linked}
    };\n`;
    await route.fulfill({ response, body: html.replace(MARKER, probe + MARKER) });
  });
  const payload = Object.assign({
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: false,
    g2L: 1, cur: 'RUB', dayLimit: 2000, planFrom: '2026-01-01',
    incomes: [], rules: [], recur: [], rare: [],
    accounts: accounts || [{ id: 'main', name: 'Карта', type: 'main', start: 10000, live: true, planSpend: true }],
    entries
  }, extra);
  await page.goto('/index.html');
  await page.evaluate(({ key, payload }) => {
    localStorage.setItem(key, JSON.stringify(payload));
  }, { key: KEY, payload });
  await page.reload();
  await page.waitForFunction(() => window.__RF);
  await page.evaluate(d => window.__RF.setT(d), T);
}

async function openRefund(page) {
  await page.locator('.tabs .plus').click();
  await page.locator('#ov .sheet').waitFor({ state: 'visible' });
  await page.locator('#ov [data-a=stype][data-v=r]').click().catch(async () => {
    await page.locator('#ov button', { hasText: 'Вернули' }).first().click();
  });
  await expect(page.locator('#f_for')).toBeVisible();
}

async function submit(page) {
  await page.locator('#fm button[type=submit]').click();
  await expect(page.locator('#ov .sheet')).toBeHidden({ timeout: 8000 });
}

async function snap(page, name) {
  const p = path.join(SHOT, name + '.png');
  await page.screenshot({ path: p, fullPage: false });
  return p;
}

test.describe('refund forOpts UI', () => {
  test.describe.configure({ mode: 'serial' });

  test('межмесячный возврат: выбор ноябрьской покупки из списка, 400+600', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 740 });
    await openApp(page, {
      T: '2026-12-02',
      entries: [
        { id: 'novBuy', type: 'e', amt: 2500, cat: 'cafe', note: 'Ужин ноябрь', date: '2026-11-30', acc: 'main', split: 1000 }
      ]
    });
    expect(await page.evaluate(() => window.__RF.bal())).toBe(7500);
    expect((await page.evaluate(() => window.__RF.back('novBuy'))).pend).toBe(1000);

    // Picker shows November buy
    await openRefund(page);
    await page.fill('#f_amt', '400');
    const opts = await page.locator('#f_for option').evaluateAll(os => os.map(o => ({ v: o.value, t: o.textContent })));
    const nov = opts.find(o => o.v === 'novBuy') || opts.find(o => /Ужин ноябрь|30\s*ноя/i.test(o.t || ''));
    expect(nov, `novBuy in picker: ${JSON.stringify(opts)}`).toBeTruthy();
    await page.selectOption('#f_for', nov.v);
    await snap(page, 'dec-refund-picker-390');
    await submit(page);

    expect(await page.evaluate(() => window.__RF.bal())).toBe(7900);
    const mid = await page.evaluate(() => window.__RF.back('novBuy'));
    expect(mid.pend).toBeCloseTo(600, 5);
    const r400 = await page.evaluate(() => window.__RF.refunds().find(x => x.amt === 400));
    expect(r400.for).toBe('novBuy');
    expect(r400.date).toBe('2026-12-02');

    // Second refund 600 via picker again
    await openRefund(page);
    await page.fill('#f_amt', '600');
    await page.selectOption('#f_for', 'novBuy');
    await submit(page);
    expect(await page.evaluate(() => window.__RF.bal())).toBe(8500);
    const done = await page.evaluate(() => window.__RF.back('novBuy'));
    expect(done.pend).toBeCloseTo(0, 5);
    expect(done.net).toBeCloseTo(1500, 5);
  });

  test('320px: ноябрьская покупка доступна в списке', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openApp(page, {
      T: '2026-12-02',
      entries: [
        { id: 'novBuy', type: 'e', amt: 2500, cat: 'cafe', note: 'Ужин ноябрь', date: '2026-11-30', acc: 'main', split: 1000 }
      ]
    });
    await openRefund(page);
    await snap(page, 'dec-refund-picker-320');
    await expect(page.locator('#f_for option[value=novBuy]')).toHaveCount(1);
    await page.locator('#ov [data-a=close]').first().click().catch(() => page.keyboard.press('Escape'));
  });

  test('связанный возврат: сохранить без изменений и reload не снимают for', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 740 });
    await openApp(page, {
      T: '2026-12-02',
      entries: [
        { id: 'novBuy', type: 'e', amt: 2500, cat: 'cafe', note: 'Ужин ноябрь', date: '2026-11-30', acc: 'main', split: 1000 },
        { id: 'r400', type: 'i', amt: 400, cat: 'refund', note: 'Часть', date: '2026-12-02', acc: 'main', for: 'novBuy' }
      ]
    });
    await page.locator('.tabs [data-v=hist]').click();
    await page.locator('#hlist [data-id=r400]').click();
    await expect(page.locator('#f_for')).toHaveValue('novBuy');
    await snap(page, 'linked-edit-shows-nov');
    await submit(page);
    const afterSave = await page.evaluate(() => window.__RF.entry('r400'));
    expect(afterSave.for).toBe('novBuy');
    expect(afterSave.date).toBe('2026-12-02');
    expect((await page.evaluate(() => window.__RF.entry('novBuy'))).date).toBe('2026-11-30');

    await page.reload();
    await page.waitForFunction(() => window.__RF);
    const raw = await page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('podkopka-v1') || '{}');
      const r = (d.entries || []).find(e => e.id === 'r400');
      const b = (d.entries || []).find(e => e.id === 'novBuy');
      return { for: r && r.for, rDate: r && r.date, rAmt: r && r.amt, bDate: b && b.date, bAmt: b && b.amt, bId: b && b.id, rId: r && r.id };
    });
    expect(raw).toEqual({
      for: 'novBuy', rDate: '2026-12-02', rAmt: 400,
      bDate: '2026-11-30', bAmt: 2500, bId: 'novBuy', rId: 'r400'
    });
  });

  test('декабрь→январь без split; same-month; отвязка и смена покупки', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 740 });
    await openApp(page, {
      T: '2027-01-05',
      accounts: [{ id: 'main', name: 'Карта', type: 'main', start: 10000, live: true, planSpend: true }],
      entries: [
        { id: 'decBuy', type: 'e', amt: 2000, cat: 'prod', note: 'Продукты дек', date: '2026-12-20', acc: 'main' },
        { id: 'janBuy', type: 'e', amt: 800, cat: 'cafe', note: 'Кофе янв', date: '2027-01-05', acc: 'main' }
      ]
    });
    expect(await page.evaluate(() => window.__RF.bal())).toBe(7200);

    // Cross-year link via picker
    await openRefund(page);
    await page.fill('#f_amt', '300');
    await expect(page.locator('#f_for option[value=decBuy]')).toHaveCount(1);
    await page.selectOption('#f_for', 'decBuy');
    await snap(page, 'jan-picker-has-dec');
    await submit(page);
    const r1 = await page.evaluate(() => window.__RF.refunds().find(x => x.amt === 300));
    expect(r1.for).toBe('decBuy');
    expect(r1.date).toBe('2027-01-05');
    expect(await page.evaluate(() => window.__RF.bal())).toBe(7500);

    // Same-month control
    await openRefund(page);
    await page.fill('#f_amt', '100');
    await page.selectOption('#f_for', 'janBuy');
    await submit(page);
    const r2 = await page.evaluate(() => window.__RF.refunds().find(x => x.amt === 100));
    expect(r2.for).toBe('janBuy');

    // Intentional unlink
    await page.locator('.tabs [data-v=hist]').click();
    await page.locator(`#hlist [data-id="${r1.id}"]`).click();
    await expect(page.locator('#f_for')).toHaveValue('decBuy');
    await page.selectOption('#f_for', '');
    await submit(page);
    expect((await page.evaluate(id => {
      const e = window.__RF.entry(id);
      return !e.for || e.for === 'none' ? 'none' : e.for;
    }, r1.id))).toBe('none');

    // Change purchase: link jan refund to decBuy instead
    const janRefId = r2.id;
    await page.locator(`#hlist [data-id="${janRefId}"]`).click();
    await page.selectOption('#f_for', 'decBuy');
    await submit(page);
    expect((await page.evaluate(id => window.__RF.entry(id).for, janRefId))).toBe('decBuy');

    // History / day / life sanity
    const metrics = await page.evaluate(() => ({
      day: window.__RF.day(),
      life: window.__RF.life(),
      bal: window.__RF.bal(),
      link: window.__RF.links()
    }));
    expect(metrics.bal).toBe(7600); // 10000-2000-800+300+100
    expect(metrics.day).toBeGreaterThanOrEqual(0);
  });

  test('поиск траты за пределами OLD_CAP=60: связать, сохранить, reload (390 и 320)', async ({ page }) => {
    const entries = [];
    // 65 покупок в прошлых месяцах (новее → старше); oldFar — самая старая, вне первых 60
    for (let i = 0; i < 65; i++) {
      const day = 28 - (i % 27);
      const month = 10 - Math.floor(i / 28); // 10, then 9...
      const m = Math.max(1, month);
      const date = `2026-${String(m).padStart(2, '0')}-${String(Math.max(1, day)).padStart(2, '0')}`;
      entries.push({
        id: `old${i}`,
        type: 'e',
        amt: 100 + i,
        cat: 'cafe',
        note: i === 64 ? 'Иголка архив 777' : `Покупка ${i}`,
        date,
        acc: 'main'
      });
    }
    // ensure unique oldest date earlier than the rest
    entries[64].date = '2025-03-15';
    entries[64].amt = 777;
    entries[64].id = 'oldFar';

    async function linkViaSearch(viewport, shot) {
      await page.setViewportSize(viewport);
      await openApp(page, { T: '2026-12-02', entries: entries.map(e => ({ ...e })) });
      await openRefund(page);
      await expect(page.locator('#f_forq')).toBeHidden();
      await expect(page.locator('[data-a=forSearch]')).toBeVisible();
      await expect(page.locator('#f_for option[value=oldFar]')).toHaveCount(0);
      await page.fill('#f_amt', '50');
      await page.locator('[data-a=forSearch]').click();
      await expect(page.locator('#f_forq')).toBeVisible();
      await expect(page.locator('[data-a=forSearch]')).toHaveAttribute('aria-expanded', 'true');
      await page.fill('#f_forq', 'Иголка архив');
      await expect(page.locator('#f_for option[value=oldFar]')).toHaveCount(1);
      await page.selectOption('#f_for', 'oldFar');
      await snap(page, shot);
      await submit(page);
      const saved = await page.evaluate(() => window.__RF.refunds().find(x => x.amt === 50));
      expect(saved.for).toBe('oldFar');
      expect(saved.date).toBe('2026-12-02');
      await page.reload();
      await page.waitForFunction(() => window.__RF);
      const raw = await page.evaluate(() => {
        const d = JSON.parse(localStorage.getItem('podkopka-v1') || '{}');
        const r = (d.entries || []).find(e => e.cat === 'refund' && e.amt === 50);
        return { for: r && r.for, date: r && r.date, amt: r && r.amt };
      });
      expect(raw).toEqual({ for: 'oldFar', date: '2026-12-02', amt: 50 });
    }

    await linkViaSearch({ width: 390, height: 740 }, 'search-oldfar-390');
    await linkViaSearch({ width: 320, height: 568 }, 'search-oldfar-320');
  });

  test('копейки 250,33 и повторное сохранение через UI', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 740 });
    await openApp(page, {
      T: '2026-12-02',
      entries: []
    });
    await page.locator('.tabs .plus').click();
    await page.fill('#f_amt', '250,33');
    await page.fill('#f_note', 'Кофе копейки');
    const qcat = page.locator('#ov [data-a=qcat]').first();
    if (await qcat.count()) await qcat.click();
    else await page.evaluate(() => window.__RF.run("if(sh&&sh.d){sh.d.cat='cafe';sh.d.manual=true}"));
    await submit(page);
    const note = 'Кофе копейки';
    let st = await page.evaluate(n => window.__RF.run(`
      var list=S.entries.filter(function(x){return x.note===${JSON.stringify(n)}});
      return {n:list.length,amt:list[0]&&list[0].amt,bal:Math.round(accBal(accById('main'))*100)/100};
    `), note);
    expect(st.n).toBe(1);
    expect(st.amt).toBeCloseTo(250.33, 2);
    expect(st.bal).toBeCloseTo(10000 - 250.33, 2);

    await page.locator('.tabs [data-v=hist]').click();
    await page.locator('#hlist [data-id]').filter({ hasText: note }).first().click();
    await submit(page); // save unchanged
    st = await page.evaluate(n => window.__RF.run(`
      var list=S.entries.filter(function(x){return x.note===${JSON.stringify(n)}});
      return {n:list.length,amt:list[0]&&list[0].amt,bal:Math.round(accBal(accById('main'))*100)/100};
    `), note);
    expect(st.n).toBe(1);
    expect(st.amt).toBeCloseTo(250.33, 2);
    expect(st.bal).toBeCloseTo(9749.67, 2);

    await page.reload();
    await page.waitForFunction(() => window.__RF);
    const after = await page.evaluate(n => {
      const d = JSON.parse(localStorage.getItem('podkopka-v1') || '{}');
      const list = (d.entries || []).filter(x => x.note === n);
      return { n: list.length, amt: list[0] && list[0].amt };
    }, note);
    expect(after.n).toBe(1);
    expect(after.amt).toBeCloseTo(250.33, 2);
  });
});
