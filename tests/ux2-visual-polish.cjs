#!/usr/bin/env node
/**
 * Визуальный аудит UX 2.0 (кроме согласованной главной).
 * Запуск: node tests/ux2-visual-polish.cjs [outdir]
 */
const { createServer } = require('node:http');
const { readFile, mkdir, writeFile } = require('node:fs/promises');
const { resolve, extname, sep, relative } = require('node:path');
const { chromium } = require('playwright');
const { seed, go, shot, pageOverflowX, sheetOverflowX, tapIssues, waitSheetReady } = require('./helpers/ui-audit');

const out = resolve(process.argv[2] || 'docs/ux-2.0/polish-gallery');
const root = resolve(__dirname, '..');
const WIDTHS = [[320, 568], [390, 844]];
const findings = [];

async function serve(dir) {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
  const server = createServer(async (req, res) => {
    try {
      const path = resolve(dir, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
      if (!path.startsWith(dir + sep)) return res.writeHead(404).end();
      const body = await readFile(path);
      res.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((done, reject) => server.once('error', reject).listen(0, '127.0.0.1', done));
  return server;
}

function richSeed() {
  S.cur = 'RUB';
  S.mrate = { USD: 90, EUR: 100 };
  S.seenVer = APP_VER;
  S.g2L = 9;
  S.setup = 1; S.onb = 1; S.unameAsked = 1; S.demo = false; S.simple = false;
  S.accounts = [
    { id: 'a1', type: 'main', name: 'Основная карта', start: 28450.75, live: true, planSpend: true },
    { id: 'foreign', type: 'other', name: 'Карта для путешествий', start: 125.7, cur: 'USD', live: true, planSpend: true },
    { id: 'pig', type: 'save', name: 'Отпуск', start: 8500, goal: 60000 },
    { id: 'debt', type: 'debt', name: 'Кредит', start: -16000 },
  ];
  S.incomes = [{
    id: 'salary', name: 'Зарплата', amt: 92000, day: 25, cur: 'RUB',
    source: { kind: 'salary', freq: 'monthly', basis: 'payment', amount: 92000, net: true, tax: 0, start: '2026-01-01', dates: [10, 25], interval: 1, unit: 'days', quantity: 1, share: 50, days: [], hours: 8, method: 'fixed', shift: false, secondId: '', cur: 'RUB' },
  }];
  S.recur = [
    { id: 'rent', name: 'Квартплата', amt: 22000, day: 10, cat: 'rent' },
    { id: 'phone', name: 'Связь', amt: 650, day: 5, cat: 'comm' },
  ];
  S.rules = [{ id: 'r1', name: 'В отпуск', amt: 5000, acc: 'pig', on: true }];
  S.entries = [
    { id: 'coffee', type: 'e', amt: 260, cat: 'cafe', acc: 'a1', date: T, note: 'Кофе' },
    { id: 'pay', type: 'i', amt: 46000, cat: 'salary', acc: 'a1', date: '2026-11-25', note: 'Аванс', src: 'salary' },
    { id: 'xfer', type: 't', amt: 3000, from: 'a1', to: 'pig', date: '2026-11-26', note: 'В копилку' },
    { id: 'fx', type: 'e', amt: 1200, cat: 'shop', acc: 'foreign', date: '2026-11-28', note: 'Сувенир', oc: 'USD', oa: 13.2 },
  ];
  S.rare = [{ id: 'rare1', name: 'Страховка', amt: 4500, month: 3, cat: 'other' }];
  S.vac = S.vac || {};
  S.vac.balances = { salary: { '2026': { paid: 28, unpaid: 0 } } };
  S.vac.periods = [{ id: 'v1', from: '2026-07-01', to: '2026-07-14', status: 'confirmed', employers: ['salary'] }];
}

async function metrics(page, label) {
  const ox = await pageOverflowX(page);
  const sx = await sheetOverflowX(page);
  const taps = await tapIssues(page, '#ov .sheet:not([hidden])') || [];
  const tiny = taps.filter(t => t.h < 36 || t.w < 36);
  const layout = await page.evaluate(() => {
    const sheet = document.querySelector('#ov .sheet:not([hidden])');
    const root = sheet || document.querySelector('#app') || document.body;
    const cards = [...root.querySelectorAll('.card')].map(el => {
      const r = el.getBoundingClientRect();
      return { h: Math.round(r.height), t: (el.querySelector('h2,h3,.t') || el).textContent.trim().slice(0, 40) };
    }).filter(c => c.h > 220);
    const amounts = [...root.querySelectorAll('.amt, .bigsum, .midsum, .stat b, .ux-value')].map(el => {
      const cs = getComputedStyle(el);
      return { fs: parseFloat(cs.fontSize), t: el.textContent.trim().slice(0, 24) };
    }).filter(a => a.fs && a.fs < 13 && a.t);
    const nested = [...root.querySelectorAll('.card .card, .note .note, .list .card')].length;
    return { tallCards: cards.slice(0, 6), smallAmounts: amounts.slice(0, 8), nested };
  });
  if (ox) findings.push({ sev: 'P0', screen: label, issue: 'horizontal overflow' });
  if (sx) findings.push({ sev: 'P0', screen: label, issue: 'sheet horizontal overflow' });
  if (tiny.length) findings.push({ sev: 'P2', screen: label, issue: 'мелкие tap-targets', detail: tiny.slice(0, 5) });
  if (layout.tallCards.length) findings.push({ sev: 'P2', screen: label, issue: 'высокие карточки >220px', detail: layout.tallCards });
  if (layout.smallAmounts.length) findings.push({ sev: 'P2', screen: label, issue: 'мелкие суммы <13px', detail: layout.smallAmounts });
  if (layout.nested) findings.push({ sev: 'P3', screen: label, issue: 'вложенные плашки: ' + layout.nested });
}

async function capture(page, dir, name) {
  const file = resolve(dir, name + '.png');
  await shot(page, file);
  await metrics(page, name);
  return file;
}

async function safeClick(page, sel) {
  const loc = page.locator(sel).first();
  if (await loc.count()) await loc.click();
}

const scenes = [
  { id: 'hist', label: 'История', run: async page => { await go(page, 'hist'); } },
  { id: 'hist-filters', label: 'Фильтры истории', run: async page => {
    await go(page, 'hist');
    await page.locator('[data-a=hFilt]').click();
    await waitSheetReady(page);
  }},
  { id: 'entry-new', label: 'Новая трата', run: async page => {
    await go(page, 'home');
    await page.locator('[data-a=newEntry]').click();
    await waitSheetReady(page);
  }},
  { id: 'entry-edit', label: 'Редактирование записи', run: async page => {
    await go(page, 'hist');
    await page.locator('#hlist [data-id=coffee]').click();
    await waitSheetReady(page);
  }},
  { id: 'entry-more', label: 'Трата · Дополнительно', run: async page => {
    await go(page, 'home');
    await page.locator('[data-a=newEntry]').click();
    await waitSheetReady(page);
    await safeClick(page, 'summary:has-text("Дополнительно"), [data-a=more], details summary');
  }},
  { id: 'accounts-list', label: 'Счета на кошельке (ниже героя)', run: async page => {
    await go(page, 'home');
    await page.locator('.ux-account-row[data-acc=pig]').scrollIntoViewIfNeeded();
  }},
  { id: 'acc-overview', label: 'Обзор карты', run: async page => {
    await go(page, 'home');
    await page.locator('[data-a=walletCards]').click();
    await page.locator('.hcard[data-id=foreign]').click();
    await waitSheetReady(page);
  }},
  { id: 'save-overview', label: 'Обзор копилки', run: async page => {
    await go(page, 'home');
    await page.locator('.ux-account-row[data-acc=pig] .row').click();
    await waitSheetReady(page);
  }},
  { id: 'debt-overview', label: 'Обзор долга', run: async page => {
    await go(page, 'home');
    await page.locator('.ux-account-row[data-acc=debt] .row').click();
    await waitSheetReady(page);
  }},
  { id: 'acc-edit', label: 'Настройки счёта', run: async page => {
    await go(page, 'home');
    await page.locator('.ux-account-row[data-acc=pig] .row').click();
    await waitSheetReady(page);
    await page.getByRole('button', { name: 'Настройки', exact: true }).click();
    await waitSheetReady(page);
  }},
  { id: 'plan-cal', label: 'План · Календарь', run: async page => { await go(page, 'plan', 'm', () => { itab = 'pay'; }); } },
  { id: 'plan-inc', label: 'План · Доходы', run: async page => { await go(page, 'plan', null, () => { itab = 'inc'; }); } },
  { id: 'plan-pay', label: 'План · Платежи', run: async page => { await go(page, 'plan', 'p', () => { itab = 'pay'; }); } },
  { id: 'plan-save', label: 'План · Копилки', run: async page => { await go(page, 'plan', null, () => { itab = 'save'; }); } },
  { id: 'plan-vac', label: 'План · Отпуска', run: async page => { await go(page, 'plan', null, () => { itab = 'vac'; }); } },
  { id: 'plan-budget', label: 'План · Бюджет', run: async page => { await go(page, 'plan', null, () => { itab = 'budget'; }); } },
  { id: 'income-edit', label: 'Редактор дохода', run: async page => {
    await go(page, 'plan', null, () => { itab = 'inc'; });
    await safeClick(page, '[data-a=editPlan][data-k=i], [data-a=editIncome], .list [data-a=editPlan]');
    await waitSheetReady(page);
  }},
  { id: 'payout-dist', label: 'Раскладка выплаты', run: async page => {
    await go(page, 'home', null, () => {
      S.entries.push({ id: 'pay2', type: 'i', amt: 46000, cat: 'salary', acc: 'a1', date: T, note: 'Зарплата', src: 'salary', dist: false });
      save();
    });
    const btn = page.locator('[data-a=payDist], [data-a=distOpen], button:has-text("Разложить")').first();
    if (await btn.count()) { await btn.click(); await waitSheetReady(page); }
    else {
      await go(page, 'plan', 'm', () => { itab = 'pay'; });
      await safeClick(page, '[data-a=payOpen], [data-a=markPay], button:has-text("Пришло")');
      await waitSheetReady(page);
    }
  }},
  { id: 'an-overview', label: 'Анализ · Обзор', run: async page => { await go(page, 'an', null, () => { analysisSection = 'overview'; }); } },
  { id: 'an-cats', label: 'Анализ · Категории', run: async page => { await go(page, 'an', null, () => { analysisSection = 'categories'; }); } },
  { id: 'an-trend', label: 'Анализ · Динамика', run: async page => { await go(page, 'an', null, () => { analysisSection = 'trend'; }); } },
  { id: 'fc', label: 'Предсказание', run: async page => {
    await go(page, 'home');
    await page.locator('[data-a=fcOpen]').click();
    await waitSheetReady(page);
  }},
  { id: 'fc-plans', label: 'Предсказание · Мои планы', run: async page => {
    await go(page, 'home');
    await page.locator('[data-a=fcOpen]').click();
    await waitSheetReady(page);
    await safeClick(page, '[data-a=fcPlans], button:has-text("Мои планы")');
    await waitSheetReady(page);
  }},
  { id: 'settings', label: 'Настройки', run: async page => {
    await go(page, 'home');
    await page.locator('.top [data-a=settings]').click();
    await waitSheetReady(page);
  }},
  { id: 'settings-money', label: 'Настройки · Деньги', run: async page => {
    await go(page, 'home');
    await page.locator('.top [data-a=settings]').click();
    await waitSheetReady(page);
    await page.getByRole('button', { name: /^Деньги и бюджет/ }).click();
    await waitSheetReady(page);
  }},
  { id: 'settings-look', label: 'Настройки · Оформление', run: async page => {
    await go(page, 'home');
    await page.locator('.top [data-a=settings]').click();
    await waitSheetReady(page);
    await page.getByRole('button', { name: /^Оформление/ }).click();
    await waitSheetReady(page);
  }},
  { id: 'settings-backup', label: 'Настройки · Копии', run: async page => {
    await go(page, 'home');
    await page.locator('.top [data-a=settings]').click();
    await waitSheetReady(page);
    await page.getByRole('button', { name: /^Синхронизация и копии/ }).click();
    await waitSheetReady(page);
  }},
  { id: 'settings-help', label: 'Настройки · Помощь', run: async page => {
    await go(page, 'home');
    await page.locator('.top [data-a=settings]').click();
    await waitSheetReady(page);
    await page.getByRole('button', { name: /^Помощь/ }).click();
    await waitSheetReady(page);
  }},
  { id: 'help', label: 'Справка', run: async page => {
    await go(page, 'home');
    await page.locator('[data-a=help]').click();
    await waitSheetReady(page);
  }},
  { id: 'wardrobe', label: 'Гардероб монстрика', run: async page => {
    await go(page, 'home');
    await page.locator('[data-a=petPick]').click();
    await waitSheetReady(page);
  }},
  { id: 'onboarding', label: 'Онбординг', run: async page => {
    await go(page, 'home', null, () => {
      S.setup = 0; S.onb = 0; S.demo = false; S.entries = []; S.accounts = [{ id: 'a1', type: 'main', name: 'Карта', start: 0 }];
      sh = { step: 1, d: { bal: '', lim: '', kind: 'fluff', name: '', irr: 0, mode: '' } };
    });
    await page.evaluate(() => { if (typeof onbSheet === 'function') onbSheet(); });
    await waitSheetReady(page);
  }},
  { id: 'kb-entry-320', label: 'Форма траты + короткая высота (клавиатура)', run: async page => {
    await page.setViewportSize({ width: 320, height: 360 });
    await go(page, 'home');
    await page.locator('[data-a=newEntry]').click();
    await waitSheetReady(page);
    await page.locator('#f_amt, #e_amt, input[inputmode=decimal]').first().focus();
  }},
];

const themeScenes = [
  { id: 'theme-hist', label: 'История', run: async page => { await go(page, 'hist'); } },
  { id: 'theme-plan', label: 'План · Доходы', run: async page => { await go(page, 'plan', null, () => { itab = 'inc'; }); } },
  { id: 'theme-an', label: 'Анализ', run: async page => { await go(page, 'an', null, () => { analysisSection = 'overview'; }); } },
  { id: 'theme-settings', label: 'Настройки', run: async page => {
    await go(page, 'home');
    await page.locator('.top [data-a=settings]').click();
    await waitSheetReady(page);
  }},
];

(async () => {
  await mkdir(out, { recursive: true });
  const server = await serve(root);
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const rows = [];
  try {
    for (const [width, height] of WIDTHS) {
      const context = await browser.newContext({
        baseURL: 'http://127.0.0.1:' + server.address().port,
        viewport: { width, height },
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      try {
        for (const scene of scenes) {
          const page = await context.newPage();
          try {
            await seed(page, richSeed);
            await go(page, 'home');
            await page.addStyleTag({ content: '#toast{display:none!important}' });
            if (scene.id !== 'kb-entry-320') await page.setViewportSize({ width, height });
            await scene.run(page);
            const file = await capture(page, resolve(out, 'shots'), `${width}x${height}-${scene.id}`);
            rows.push({ size: `${width}x${height}`, id: scene.id, label: scene.label, file: relative(out, file) });
          } catch (err) {
            findings.push({ sev: 'P1', screen: `${width}x${height}-${scene.id}`, issue: String(err.message || err) });
            rows.push({ size: `${width}x${height}`, id: scene.id, label: scene.label + ' (ошибка)', file: null, error: String(err.message || err) });
          } finally { await page.close(); }
        }
      } finally { await context.close(); }
    }

    // темы: 320×568, несколько экранов
    const themes = await (async () => {
      const context = await browser.newContext({
        baseURL: 'http://127.0.0.1:' + server.address().port,
        viewport: { width: 320, height: 568 },
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      const page = await context.newPage();
      await seed(page, richSeed);
      await go(page, 'home', null, 'window.__uxThemes=Object.keys(PTHEME)');
      const list = await page.evaluate(() => window.__uxThemes || []);
      await context.close();
      return list;
    })();

    for (const theme of themes) {
      const context = await browser.newContext({
        baseURL: 'http://127.0.0.1:' + server.address().port,
        viewport: { width: 320, height: 568 },
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      try {
        for (const scene of themeScenes) {
          const page = await context.newPage();
          try {
            await seed(page, () => { richSeed(); S.pet.theme = theme; S.pet.kind = theme; });
            await go(page, 'home', null, () => { applyPetTheme(); });
            await page.addStyleTag({ content: '#toast{display:none!important}' });
            await scene.run(page);
            const file = await capture(page, resolve(out, 'themes'), `320x568-${theme}-${scene.id}`);
            rows.push({ size: '320x568', id: `${theme}-${scene.id}`, label: `Тема ${theme} · ${scene.label}`, file: relative(out, file) });
          } catch (err) {
            findings.push({ sev: 'P1', screen: `${theme}-${scene.id}`, issue: String(err.message || err) });
          } finally { await page.close(); }
        }
      } finally { await context.close(); }
    }

    await writeFile(resolve(out, 'findings.json'), JSON.stringify(findings, null, 2));
    const html = `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>UX 2.0 визуальный аудит</title>
<style>
body{margin:0;background:#16121f;color:#f4eefc;font:15px/1.4 system-ui,sans-serif}
header{padding:1rem 1.25rem;border-bottom:1px solid #ffffff22;position:sticky;top:0;background:#16121fee;backdrop-filter:blur(8px)}
h1{margin:0 0 .35rem;font-size:1.25rem} p{margin:0;color:#cbbfde}
main{padding:1rem;display:grid;gap:1rem}
section{border:1px solid #ffffff18;border-radius:14px;padding:.75rem;background:#1e1830}
section h2{margin:0 0 .6rem;font-size:1rem}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:.75rem}
figure{margin:0} img{width:100%;border-radius:10px;background:#000;display:block}
figcaption{font-size:12px;margin-top:.35rem;color:#cbbfde}
.find{padding:.5rem .65rem;border-radius:10px;background:#2a1f3d;margin:.35rem 0;font-size:13px}
.P0{border-left:3px solid #ff6b6b}.P1{border-left:3px solid #ffb020}.P2{border-left:3px solid #7ec8ff}.P3{border-left:3px solid #9aa}
</style>
<header><h1>Schitalochka UX 2.0 — визуальный аудит</h1>
<p>Главная исключена. Ширины 320/390, темы, формы и вложенные окна. Автонаходки: ${findings.length}.</p></header>
<main>
<section><h2>Автонаходки</h2>
${findings.length ? findings.map(f => `<div class="find ${f.sev}"><b>${f.sev}</b> · ${f.screen}: ${f.issue}${f.detail ? '<br><code>'+JSON.stringify(f.detail).slice(0,280)+'</code>' : ''}</div>`).join('') : '<p>Критических автонаходок нет — смотри скриншоты вручную.</p>'}
</section>
${['320x568','390x844','320x568-themes'].map(group => {
  const items = group.endsWith('themes')
    ? rows.filter(r => r.file && r.file.includes('themes/'))
    : rows.filter(r => r.size === group && r.file && r.file.includes('shots/'));
  if (!items.length) return '';
  return `<section><h2>${group}</h2><div class="grid">${items.map(i =>
    `<figure><a href="${i.file}" target="_blank"><img loading="lazy" src="${i.file}" alt="${i.label}"></a><figcaption>${i.label}<br><code>${i.id}</code></figcaption></figure>`
  ).join('')}</div></section>`;
}).join('')}
</main>`;
    await writeFile(resolve(out, 'index.html'), html);
    console.log(JSON.stringify({ shots: rows.filter(r => r.file).length, findings: findings.length, out }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
