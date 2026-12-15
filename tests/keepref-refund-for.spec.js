/**
 * keep-ref: сохранение возврата не сбрасывает for на удалённую покупку (P1 audit stage-4).
 */
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const KEY = 'podkopka-v1';
const MARKER = '})();\n/* Новая версия на сайте:';
const SHOT = path.join(__dirname, '../audit-stage4/artifacts');
fs.mkdirSync(SHOT, { recursive: true });

async function openApp(page, { T = '2026-12-15', accounts, entries, extra = {} } = {}) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    if (!html.includes(MARKER)) throw new Error('marker missing');
    const probe = `window.__KR={
      run(c){return eval('(function(){'+c+'\\n})()')},
      snap(){
        var LK=refLinks();
        return {
          main:Math.round(accBalN(accById('main'))*100)/100,
          life:Math.round(lifeNet(S.entries)*100)/100,
          day:Math.round(dayNet(T).v*100)/100,
          refunds:S.entries.filter(function(e){return e.cat==='refund'}).map(function(e){return {id:e.id,amt:e.amt,for:e.for,note:e.note}}),
          unlinked:unlinkedRefundTotal(S.entries,LK),
          linked:LK.linked
        };
      }
    };\n`;
    await route.fulfill({ response, body: html.replace(MARKER, probe + MARKER) });
  });
  const payload = Object.assign({
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true,
    g2L: 1, nopet: true, cur: 'RUB', dayLimit: 3000, planFrom: '2026-01-01',
    incomes: [], rules: [], recur: [], rare: [],
    accounts: accounts || [{ id: 'main', name: 'Карта', type: 'main', start: 50000 }],
    entries: entries || [],
  }, extra);
  await page.goto('/index.html');
  await page.evaluate(({ key, payload }) => localStorage.setItem(key, JSON.stringify(payload)), { key: KEY, payload });
  await page.reload();
  await page.waitForFunction(() => window.__KR);
  await page.evaluate(d => window.__KR.run('T=' + JSON.stringify(d) + ';save();render()'), T);
}

async function openRefund(page, id) {
  await page.evaluate(rid => window.__KR.run(
    "var r=S.entries.find(function(e){return e.id==='" + rid + "'});" +
    "if(!r)throw new Error('no refund');sh={id:r.id,d:entryDraft(r)};entrySheet();"
  ), id);
  await expect(page.locator('#f_for')).toBeVisible();
}

async function saveSheet(page) {
  await page.locator('#fm button[type=submit]').click();
  await expect(page.locator('#ov .sheet')).toBeHidden({ timeout: 8000 });
}

const seedGone = {
  accounts: [{ id: 'main', name: 'Карта', type: 'main', start: 50000 }],
  entries: [
    { id: 'r1', type: 'i', amt: 1500, cat: 'refund', date: '2026-12-15', acc: 'main', for: 'buy', note: 'Возврат' },
    { id: 'food', type: 'e', amt: 800, cat: 'cafe', date: '2026-12-15', acc: 'main', note: 'Обед' },
  ],
};

test('keep-ref: form shows Покупка удалена; note-only save keeps lifeNet 800', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, seedGone);

  const before = await page.evaluate(() => window.__KR.snap());
  expect(before.life).toBe(800);
  expect(before.refunds[0].for).toBe('buy');
  expect(before.main).toBe(50700);

  await openRefund(page, 'r1');
  await expect(page.locator('#f_for')).toHaveValue('buy');
  const gone = page.locator('#f_for option[value=buy]');
  await expect(gone).toHaveCount(1);
  await expect(gone).toHaveText('Покупка удалена');

  await page.screenshot({ path: path.join(SHOT, 'keepref-for-gone-390.png'), fullPage: false });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.screenshot({ path: path.join(SHOT, 'keepref-for-gone-320.png'), fullPage: false });
  await page.setViewportSize({ width: 390, height: 844 });

  await page.locator('#f_note').fill('Возврат (правка заметки)');
  await saveSheet(page);

  const after = await page.evaluate(() => window.__KR.snap());
  expect(after.refunds[0].for).toBe('buy');
  expect(after.refunds[0].note).toContain('правка');
  expect(after.life).toBe(800);
  expect(after.main).toBe(50700);
  expect(after.unlinked).toBe(1500);

  await page.reload();
  await page.waitForFunction(() => window.__KR);
  const re = await page.evaluate(() => window.__KR.snap());
  expect(re.refunds[0].for).toBe('buy');
  expect(re.life).toBe(800);
  expect(re.main).toBe(50700);
});

test('keep-ref: explicit unlink and rebind work; cross-month dangling for preserved', async ({ page }) => {
  await openApp(page, {
    accounts: [{ id: 'main', name: 'Карта', type: 'main', start: 40000 }],
    entries: [
      { id: 'nr', type: 'i', amt: 1500, cat: 'refund', date: '2026-12-15', acc: 'main', for: 'old', note: 'Возврат подписки' },
      { id: 'food', type: 'e', amt: 800, cat: 'cafe', date: '2026-12-15', acc: 'main', note: 'Обед' },
      { id: 'decBuy', type: 'e', amt: 2000, cat: 'tech', date: '2026-12-10', acc: 'main', note: 'Наушники' },
    ],
  });

  let s = await page.evaluate(() => window.__KR.snap());
  // dangling for: refund skipped in sumNet → 2000+800
  expect(s.life).toBe(2800);
  expect(s.day).toBe(800);

  // preserve on note save
  await openRefund(page, 'nr');
  await expect(page.locator('#f_for option[value=old]')).toHaveText('Покупка удалена');
  await page.locator('#f_note').fill('Возврат подписки · правка');
  await saveSheet(page);
  s = await page.evaluate(() => window.__KR.snap());
  expect(s.refunds.find(r => r.id === 'nr').for).toBe('old');
  expect(s.life).toBe(2800);

  // explicit unlink → for=none → refund reduces total spends
  await openRefund(page, 'nr');
  await page.selectOption('#f_for', '');
  await saveSheet(page);
  s = await page.evaluate(() => window.__KR.snap());
  expect(s.refunds.find(r => r.id === 'nr').for).toBe('none');
  expect(s.life).toBe(1300); // 2800-1500
  expect(s.main).toBe(38700); // 40000+1500-800-2000

  // rebind to decBuy → net 500 + food 800
  await openRefund(page, 'nr');
  await page.selectOption('#f_for', 'decBuy');
  await saveSheet(page);
  s = await page.evaluate(() => window.__KR.snap());
  expect(s.refunds.find(r => r.id === 'nr').for).toBe('decBuy');
  expect(s.life).toBe(1300);
  expect(s.linked.nr).toBe('decBuy');
});

test('keep-ref via UI delete then note save does not change budget', async ({ page }) => {
  await openApp(page, {
    accounts: [{ id: 'main', name: 'Карта', type: 'main', start: 50000 }],
    entries: [
      { id: 'buy', type: 'e', amt: 3000, cat: 'tech', date: '2026-12-10', acc: 'main', note: 'Наушники' },
      { id: 'r1', type: 'i', amt: 1500, cat: 'refund', date: '2026-12-15', acc: 'main', for: 'buy', note: 'Часть' },
      { id: 'food', type: 'e', amt: 800, cat: 'cafe', date: '2026-12-15', acc: 'main', note: 'Обед' },
    ],
  });

  const linkedLife = await page.evaluate(() => window.__KR.snap());
  expect(linkedLife.life).toBe(2300); // 3000-1500+800

  await page.evaluate(() => window.__KR.run(`
    var e=S.entries.find(function(x){return x.id==='buy'});
    sh={id:e.id,d:entryDraft(e)}; entrySheet();
  `));
  await page.locator('[data-a=askDel]').click();
  await page.locator('[data-a=delEntryKeepRef]').click();
  await expect(page.locator('#ov .sheet')).toBeHidden({ timeout: 5000 });

  const afterDel = await page.evaluate(() => window.__KR.snap());
  expect(afterDel.life).toBe(800);
  expect(afterDel.refunds[0].for).toBe('buy');
  expect(afterDel.main).toBe(50700);

  await openRefund(page, 'r1');
  await expect(page.locator('#f_for')).toHaveValue('buy');
  await page.locator('#f_note').fill('Часть · ок');
  await saveSheet(page);

  const afterSave = await page.evaluate(() => window.__KR.snap());
  expect(afterSave.life).toBe(800);
  expect(afterSave.refunds[0].for).toBe('buy');
  expect(afterSave.main).toBe(50700);
});
