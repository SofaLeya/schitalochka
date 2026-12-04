import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import http from 'http';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(__dirname, 'screens');
const root = path.join(__dirname, '../..');
const htmlPath = path.join(root, 'index.html');

const scenario = () => {
  try { closeSheet(true); } catch (e) {}
  T = '2027-03-15';
  S.demo = false; S.setup = 1; S.onb = 1; S.simple = false; S.rucal = {};
  S.seenVer = typeof APP_VER !== 'undefined' ? APP_VER : 1;
  S.entries = []; S.rules = []; S.recur = []; S.leaveLog = [];
  S.accounts = [{ id: 'a1', name: 'Карта', type: 'main', start: 42000 }];
  S.incomes = [
    { id: 'empA', name: 'Работа A', day: 25, amt: 100000, source: { kind: 'tk', planMode: 'auto', freq: 'monthly', basis: 'payment', amount: 100000, net: true, tax: 0, start: '2026-01-01', dates: [25], calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 28 } },
    { id: 'empB', name: 'Работа B', day: 20, source: { kind: 'tk', planMode: 'auto', freq: 'twice', basis: 'month', amount: 0, net: false, tax: 13, start: '2026-01-01', dates: [20, 5], method: 'hours', days: [1, 3], hours: 2, share: 50, fullRateSalary: 50000, calendar: 'ru', restPolicy: 'paidLeave', leaveDaysYear: 28, leaveBalance: 20 } }
  ];
  S.periods = [
    { id: 'v1', kind: 'vac', from: '2027-06-14', to: '2027-06-20', status: 'planned', sourceIds: ['empA', 'empB'], policies: { empA: 'paidLeave', empB: 'paidLeave' } },
    { id: 'd1', kind: 'vac', from: '2027-08-02', to: '2027-08-08', status: 'draft', sourceIds: ['empA'], policies: { empA: 'paidLeave' } }
  ];
  S.ui = { hideVacations: false, vacYear: 2027 };
  S.unameAsked = 1;
  save();
  tab = 'plan'; itab = 'vac'; ptab = 'm';
  render();
  window.__openVacMore = function(id){ vacMoreSheet(id); };
  window.__openVacAdd = function(){ vacAddSheet(); };
  window.__openVacPick = function(){ vacPickSheet(); };
  window.__renderVac = function(){ tab = 'plan'; itab = 'vac'; render(); };
};

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/' || url === '/index.html') {
    let html = fs.readFileSync(htmlPath, 'utf8');
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) {
      res.writeHead(500); res.end('marker missing'); return;
    }
    html = html.replace(marker, 'window.__vacProd = ' + scenario.toString() + ';\n' + marker);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
    return;
  }
  res.writeHead(404); res.end('no');
});
await new Promise(r => server.listen(8766, '127.0.0.1', r));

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
await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
await page.goto('http://127.0.0.1:8766/index.html', { waitUntil: 'domcontentloaded' });
await page.evaluate(() => window.__vacProd());
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(out, 'vac-prod-01-main.png'), fullPage: false });
console.log('wrote vac-prod-01-main.png');

await page.evaluate(() => window.__openVacAdd());
await page.waitForSelector('#vac_prev .amt, #vac_prev b');
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(out, 'vac-prod-02-add.png'), fullPage: false });
console.log('wrote vac-prod-02-add.png');
await page.evaluate(() => {
  try { closeSheet(true); } catch (e) {}
  var o = document.getElementById('ov');
  if (o) { o.hidden = true; o.innerHTML = ''; }
  if (typeof NAV !== 'undefined') NAV.sheet = false;
});
await page.waitForTimeout(80);

await page.evaluate(() => window.__openVacPick());
await page.waitForSelector('#vac_pick_days');
await page.waitForTimeout(180);
await page.screenshot({ path: path.join(out, 'vac-prod-03-pick.png'), fullPage: false });
console.log('wrote vac-prod-03-pick.png');

await page.click('[data-a="vacPickRun"]');
await page.waitForSelector('#vac_pick_res .t');
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(out, 'vac-prod-04-pick-results.png'), fullPage: false });
console.log('wrote vac-prod-04-pick-results.png');
await page.evaluate(() => {
  try { closeSheet(true); } catch (e) {}
  var o = document.getElementById('ov');
  if (o) { o.hidden = true; o.innerHTML = ''; }
  if (typeof NAV !== 'undefined') NAV.sheet = false;
});
await page.waitForTimeout(80);

await page.evaluate(() => window.__openVacMore('v1'));
await page.waitForSelector('#ov .sheet');
await page.waitForTimeout(180);
await page.screenshot({ path: path.join(out, 'vac-prod-05-detail.png'), fullPage: false });
console.log('wrote vac-prod-05-detail.png');
await page.evaluate(() => {
  try { closeSheet(true); } catch (e) {}
  var o = document.getElementById('ov');
  if (o) { o.hidden = true; o.innerHTML = ''; }
  if (typeof NAV !== 'undefined') NAV.sheet = false;
});
await page.waitForTimeout(80);

await page.setViewportSize({ width: 320, height: 640 });
await page.evaluate(() => window.__renderVac());
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(out, 'vac-prod-06-320.png'), fullPage: false });
console.log('wrote vac-prod-06-320.png');

await browser.close();
server.close();
console.log('vac-prod shots done');
