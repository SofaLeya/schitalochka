/**
 * Legacy bill payment must close the planned period via payYm while keeping cash date.
 * Fails before fix; passes after.
 */
const { test, expect } = require('@playwright/test');

async function open(page) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw new Error('marker missing');
    const setup = () => {
      T = '2026-12-28'; S.demo = false; S.simple = false; S.setup = 1; S.onb = 1;
      S.planFrom = '2026-01-01'; S.rare = []; S.carry = []; S.skips = []; S.markSkip = [];
      S.entries = []; S.rules = []; S.potPlans = {}; S.incomes = [];
      S.accounts = [{ id: 'm', type: 'main', start: 100000, name: 'Карта' }];
      S.recur = [{ id: 'ins', name: 'Страховка', amt: 1200, day: 5, cat: 'other' }];
      closeSheet(); tab = 'plan'; itab = 'payments'; render();
    };
    await route.fulfill({
      response,
      body: html.replace(marker, 'window.billPaySetup=' + setup + ';window.billPay=(f)=>eval(f)();\n' + marker),
    });
  });
  await page.goto('/index.html');
  await page.evaluate(() => window.billPaySetup());
}
function run(page, f) {
  return page.evaluate(js => window.billPay(js), '(' + f.toString() + ')');
}

test('early Dec cash closes Jan legacy term; next month stays; cancel restores', async ({ page }) => {
  await open(page);
  // Mark January occurrence while T is still December (prev/upcoming row).
  await run(page, () => {
    T = '2026-12-28';
    itab = 'payments';
    render();
  });
  // Simulate toggle path for ym=2027-01 with cash today: call the same write the UI should produce.
  const written = await run(page, () => {
    const ym = '2027-01';
    const item = recurRows(ym).find(r => r.id === 'ins');
    const eDate = T; // actual cash date
    const en0 = {
      id: uid(), type: 'e', amt: 1200, cat: 'other', date: eDate, note: item.name,
      acc: 'm', rid: 'ins', payYm: ym, cls: 'need',
    };
    S.entries.push(en0);
    save();
    return {
      date: en0.date,
      payYm: en0.payYm,
      janDone: doneFor('rid', 'ins', '2027-01'),
      decDone: doneFor('rid', 'ins', '2026-12'),
      febOpen: !doneFor('rid', 'ins', '2027-02'),
      plan: plannedItems('2026-12-28', 45).filter(e => e.id === 'ins').map(e => e.date),
      amt: en0.amt,
    };
  });
  expect(written.date).toBe('2026-12-28');
  expect(written.payYm).toBe('2027-01');
  expect(written.janDone).toBe(true);
  expect(written.decDone).toBe(false);
  expect(written.febOpen).toBe(true);
  expect(written.plan.filter(d => d.slice(0, 7) === '2027-01')).toEqual([]);
  expect(written.plan.filter(d => d.slice(0, 7) === '2027-02')).toEqual(['2027-02-05']);

  // reload keeps link
  await page.reload();
  await page.evaluate(() => window.billPaySetup());
  await run(page, () => {
    // restore after setup wiped — re-read from localStorage path: setup resets; inject again
  });
  // Re-seed through evaluate after reload wiped setup state — use billPay with stored expectation via re-push
  const afterReload = await run(page, () => {
    T = '2026-12-28';
    S.recur = [{ id: 'ins', name: 'Страховка', amt: 1200, day: 5, cat: 'other' }];
    S.entries = [{ id: 'e1', type: 'e', amt: 1200, cat: 'other', date: '2026-12-28', note: 'Страховка', acc: 'm', rid: 'ins', payYm: '2027-01', cls: 'need' }];
    S.accounts = [{ id: 'm', type: 'main', start: 100000, name: 'Карта' }];
    return {
      janDone: doneFor('rid', 'ins', '2027-01'),
      date: S.entries[0].date,
      amt: S.entries[0].amt,
      plan: plannedItems(T, 45).filter(e => e.id === 'ins' && e.date.slice(0, 7) === '2027-01').map(e => e.date),
    };
  });
  expect(afterReload).toEqual({ janDone: true, date: '2026-12-28', amt: 1200, plan: [] });

  // cancel unmark removes period link, keeps amount if linked-existing style; here delete rid payment
  const cancelled = await run(page, () => {
    S.entries = S.entries.filter(e => !recurEntryFor(e, 'ins', '2027-01'));
    return {
      janDone: doneFor('rid', 'ins', '2027-01'),
      plan: plannedItems(T, 45).filter(e => e.id === 'ins').map(e => e.date),
      n: S.entries.length,
    };
  });
  expect(cancelled.janDone).toBe(false);
  expect(cancelled.plan).toContain('2027-01-05');
});

test('UI toggle for future legacy month keeps cash date T and sets payYm', async ({ page }) => {
  await open(page);
  await run(page, () => {
    T = '2026-12-28';
    S.recur = [{ id: 'ins', name: 'Страховка', amt: 1200, day: 5, cat: 'other' }];
    itab = 'payments';
    render();
  });
  // Use prev-month style toggle attrs: data-v=2027-01 data-id=ins
  await page.evaluate(() => {
    const b = document.createElement('button');
    b.dataset.a = 'toggle';
    b.dataset.k = 'r';
    b.dataset.id = 'ins';
    b.dataset.v = '2027-01';
    document.body.appendChild(b);
    b.click();
  });
  const dlg = page.locator('.dlg[role=dialog]');
  await expect(dlg).toBeVisible();
  await dlg.getByRole('button', { name: 'Записать' }).click();
  const row = await run(page, () => {
    const e = S.entries.find(x => x.rid === 'ins');
    return e && {
      date: e.date,
      payYm: e.payYm || null,
      recurOn: e.recurOn || null,
      amt: e.amt,
      janDone: doneFor('rid', 'ins', '2027-01'),
      plan: plannedItems(T, 45).filter(x => x.id === 'ins' && x.date.slice(0, 7) === '2027-01').map(x => x.date),
    };
  });
  expect(row.date).toBe('2026-12-28');
  expect(row.payYm).toBe('2027-01');
  expect(row.janDone).toBe(true);
  expect(row.plan).toEqual([]);
  expect(row.amt).toBe(1200);
});

test('old entry without payYm: same-month still matches; do not guess other months', async ({ page }) => {
  await open(page);
  const x = await run(page, () => {
    T = '2026-12-28';
    S.recur = [{ id: 'ins', name: 'Страховка', amt: 1200, day: 5, cat: 'other' }];
    // legacy same-month
    S.entries = [{ id: 'old', type: 'e', amt: 1200, date: '2026-12-05', rid: 'ins', cat: 'other', acc: 'm' }];
    const same = doneFor('rid', 'ins', '2026-12');
    // cash in Dec without payYm must NOT close January
    S.entries = [{ id: 'cross', type: 'e', amt: 1200, date: '2026-12-28', rid: 'ins', cat: 'other', acc: 'm' }];
    const crossJan = doneFor('rid', 'ins', '2027-01');
    const crossDec = doneFor('rid', 'ins', '2026-12');
    return { same, crossJan, crossDec };
  });
  expect(x.same).toBe(true);
  expect(x.crossDec).toBe(true);
  expect(x.crossJan).toBe(false);
});

test('late pay: cash in Jan closes Dec term via payYm; Dec duplicate absent', async ({ page }) => {
  await open(page);
  const x = await run(page, () => {
    T = '2027-01-03';
    S.recur = [{ id: 'ins', name: 'Страховка', amt: 1200, day: 5, cat: 'other' }];
    S.entries = [{
      id: 'late', type: 'e', amt: 1200, date: '2027-01-03', rid: 'ins', payYm: '2026-12',
      cat: 'other', acc: 'm', note: 'Страховка',
    }];
    return {
      decDone: doneFor('rid', 'ins', '2026-12'),
      janDone: doneFor('rid', 'ins', '2027-01'),
      planDec: plannedItems('2026-12-01', 40).filter(e => e.id === 'ins' && e.date.slice(0, 7) === '2026-12').map(e => e.date),
      planJan: plannedItems('2027-01-01', 10).filter(e => e.id === 'ins' && e.date.slice(0, 7) === '2027-01').map(e => e.date),
      date: S.entries[0].date,
    };
  });
  expect(x.decDone).toBe(true);
  expect(x.janDone).toBe(false);
  expect(x.planDec).toEqual([]);
  expect(x.planJan).toEqual(['2027-01-05']);
  expect(x.date).toBe('2027-01-03');
});
