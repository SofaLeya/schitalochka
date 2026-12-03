import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(__dirname, 'screens');
const root = path.join(__dirname, '../..');
const htmlPath = path.join(root, 'index.html');

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const page = await ctx.newPage();

const scenario = () => {
  try { closeSheet(true); } catch (e) {}
  T = '2026-07-15';
  S.demo = false; S.setup = 1; S.onb = 1; S.simple = false; S.rucal = {};
  S.entries = []; S.rules = []; S.recur = [];
  S.accounts = [
    { id: 'a1', name: 'Основная карта', type: 'main', start: 42000 },
    { id: 'cash1', name: 'Наличные', type: 'other', start: 1500 }
  ];
  S.incomes = [
    { id: 'job', name: 'Основная работа', day: 25, amt: 52000, source: { kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', amount: 104000, net: true, tax: 0, start: '2026-01-01', dates: [25, 10], share: 50, method: 'fixed', shift: false, secondId: 'job2', acc: 'a1' } },
    { id: 'job2', name: 'Основная работа · остаток', day: 10, amt: 52000, sourceParent: 'job' },
    { id: 'gig', name: 'Дизайн-проекты', day: 1, amt: 38000, source: { kind: 'freelance', planMode: 'manual', freq: 'irregular', basis: 'payment', amount: 38000, net: true, tax: 0, start: '2026-07-01', shift: false, overrides: { 'gig~2026-07-28': { amt: 18000, date: '2026-07-28' } } } },
    { id: 'tips', name: 'Чаевые', day: 1, amt: 800, source: { kind: 'side', planMode: 'auto', freq: 'daily', basis: 'payment', amount: 800, net: true, tax: 0, start: '2026-07-14', shift: false, acc: 'cash1' } }
  ];
  S.ui = { hideVacations: false };
  S.incomeVac = { v: 1 };
  save();
  tab = 'plan'; itab = 'inc'; ptab = 'm';
  render();
};

await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
await page.route(/\/index\.html(?:\?.*)?$/, async route => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const marker = '})();\n/* Новая версия на сайте:';
  if (!html.includes(marker)) throw Error('marker missing');
  await route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: html.replace(marker, 'window.__s1Shot = ' + scenario.toString() + ';\n' + marker),
  });
});
await page.goto('http://127.0.0.1:8765/index.html', { waitUntil: 'domcontentloaded' });
await page.evaluate(() => window.__s1Shot());
await page.waitForTimeout(250);
await page.screenshot({ path: path.join(out, 's1-01-incomes.png'), fullPage: false });

await page.click('[data-a=itab][data-v=pay]');
await page.waitForTimeout(150);
await page.screenshot({ path: path.join(out, 's1-02-payments.png'), fullPage: false });

await page.click('[data-a=itab][data-v=vac]');
await page.waitForTimeout(150);
await page.screenshot({ path: path.join(out, 's1-03-vacations-stub.png'), fullPage: false });

await page.click('[data-a=itab][data-v=inc]');
await page.click('[data-a=newPlan][data-k=i]');
await page.waitForSelector('#is_planMode');
await page.waitForTimeout(180);
await page.screenshot({ path: path.join(out, 's1-04-source-form.png'), fullPage: false });

await page.selectOption('#is_planMode', 'ledger');
await page.waitForTimeout(150);
await page.screenshot({ path: path.join(out, 's1-05-ledger-mode.png'), fullPage: false });

await browser.close();
console.log('stage1 shots done');
