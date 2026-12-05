const { createServer } = require('node:http');
const { readFile, mkdir, writeFile } = require('node:fs/promises');
const { resolve, extname, sep } = require('node:path');
const { chromium } = require('playwright');
const { seed, go, shot } = require('./helpers/ui-audit');

const before = resolve(process.argv[2]);
const output = resolve(process.argv[3]);
const after = resolve(__dirname, '..');

async function serve(root) {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.png': 'image/png', '.webp': 'image/webp' };
  const server = createServer(async (req, res) => {
    try {
      const path = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
      if (!path.startsWith(root + sep)) return res.writeHead(404).end();
      const body = await readFile(path);
      res.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((done, reject) => server.once('error', reject).listen(0, '127.0.0.1', done));
  return server;
}

const scenes = {
  wallet: async () => {},
  cards: async (page, next) => { if (next) await page.locator('[data-a=walletCards]').click(); },
  accounts: async page => {
    await page.locator('.ux-account-row[data-acc=pig]').scrollIntoViewIfNeeded();
  },
  overview: async (page, next) => {
    await page.locator(next ? '.ux-account-row[data-acc=pig] .row' : '.ux-account-row[data-acc=pig] [data-a=accountDetails]').click();
  },
  edit: async (page, next) => {
    await scenes.overview(page, next);
    await page.locator('#ov [data-a=editAcc]').click();
  },
  filters: async page => {
    await page.locator('#tabs [data-v=hist]').click();
    await page.locator('[data-a=hFilt]').click();
    await page.locator('#ov .fgrp[data-k=acc] > summary').click();
    await page.locator('#h_acc').selectOption('foreign');
  },
  settings: async page => { await page.locator('.top [data-a=settings]').click(); },
  'debt-overview': async (page, next) => {
    await page.locator('.ux-account-row[data-acc=debt] '+(next ? '.row' : '[data-a=accountDetails]')).click();
  },
  'account-overview': async (page, next) => {
    await scenes.cards(page, next);
    await page.locator('.hcard[data-id=foreign]').click();
  },
  'budget-help': async page => {
    await page.locator('.home-detail-link').click();
    await page.locator('#ov [data-a=planOpen]').click();
  },
};

const settingsSections = {
  money: 'Деньги и бюджет', planning: 'Планирование', categories: 'Категории и шаблоны',
  reminders: 'Напоминания', look: 'Оформление', backup: 'Синхронизация и копии',
  import: 'Импорт и экспорт', help: 'Помощь', about: 'О приложении', erase: 'Удаление данных',
};
for (const id of Object.keys(settingsSections)) {
  scenes['settings-'+id] = async (page, next) => {
    await scenes.settings(page);
    await page.locator(next ? '[data-a=settingsPage][data-v='+id+']' : '.ux-settings[data-k='+id+'] > summary').click();
  };
}
const labels={
  wallet:'Кошелёк со свёрнутыми картами', cards:'Кошелёк с раскрытыми картами', accounts:'Счета, копилки и долги',
  overview:'Обзор копилки', edit:'Редактирование копилки', filters:'Фильтры истории', settings:'Меню настроек',
  'account-overview':'Обзор карты', 'debt-overview':'Обзор долга', 'budget-help':'Подсказка о бюджете',
};

async function capture(browser, root, side) {
  const server = await serve(root);
  try {
    for (const [width, height] of [[320, 480], [320, 568], [390, 844]]) {
      const context = await browser.newContext({
        baseURL: 'http://127.0.0.1:' + server.address().port,
        viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block',
      });
      try {
        for (const [name, scene] of Object.entries(scenes)) {
          const page = await context.newPage();
          await seed(page, () => {
            S.cur='RUB';S.mrate={USD:90};S.seenVer=APP_VER;S.g2L=9;
            S.accounts=[
              {id:'a1',type:'main',name:'Основная карта',start:28450},
              {id:'foreign',type:'other',name:'Карта для путешествий',start:125.7,cur:'USD',live:true,planSpend:true},
              {id:'pig',type:'save',name:'Отпуск',start:8500,goal:60000},
              {id:'debt',type:'debt',name:'Кредит',start:-16000},
            ];
          });
          await go(page, 'home');
          await page.addStyleTag({ content: '#toast{display:none!important}' });
          await scene(page, side === 'after');
          await shot(page, resolve(output, side, `${width}x${height}-${name}.png`));
          await page.close();
        }
      } finally { await context.close(); }
    }
  } finally { server.close(); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  try {
    await Promise.all([capture(browser, before, 'before'), capture(browser, after, 'after')]);
    await mkdir(output, { recursive: true });
    const rows = [];
    for (const size of ['320x480', '320x568', '390x844']) {
      for (const name of Object.keys(scenes)) {
        rows.push(`<details><summary>${size} · ${labels[name]||settingsSections[name.slice(9)]}</summary><div><img loading="lazy" src="before/${size}-${name}.png" alt="До"><img loading="lazy" src="after/${size}-${name}.png" alt="После"></div></details>`);
      }
    }
    await writeFile(resolve(output, 'comparison.html'), '<!doctype html><html lang="ru"><meta charset="utf-8"><title>Schitalochka UX 2.0: до и после</title><style>body{background:#181028;color:white;font:16px system-ui;margin:1rem}div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}img{width:100%;max-width:390px}summary{cursor:pointer;padding:.5rem}</style><h1>Schitalochka UX 2.0</h1><p>До слева, после справа.</p>'+rows.join('')+'</html>');
    console.log(`Captured ${Object.keys(scenes).length * 6} screenshots`);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
