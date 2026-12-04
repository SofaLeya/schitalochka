import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(__dirname, 'screens');
const base = 'http://127.0.0.1:8765/docs/universal-income-vacations/preview-vacations.html';

const shots = [
  { file: 'vac-ux-01-main.png', qs: 'scene=main' },
  { file: 'vac-ux-02-add.png', qs: 'scene=add' },
  { file: 'vac-ux-03-pick.png', qs: 'scene=pick' },
  { file: 'vac-ux-04-detail.png', qs: 'scene=detail' },
  { file: 'vac-ux-05-balance.png', qs: 'scene=bal' },
  { file: 'vac-ux-06-year.png', qs: 'scene=year&year=2026' },
  { file: 'vac-ux-07-pick-emp.png', qs: 'scene=pick', open: 'pickEmpDetail', openId: 'p1' },
];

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

for (const s of shots) {
  await page.goto(`${base}?${s.qs}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(250);
  if (s.open) {
    const sel = s.openId
      ? `[data-a="${s.open}"][data-id="${s.openId}"]`
      : `[data-a="${s.open}"]`;
    await page.click(sel);
    await page.waitForSelector('#ov:not([hidden]) .sheet');
    await page.waitForTimeout(180);
  }
  await page.screenshot({ path: path.join(out, s.file), fullPage: false });
  console.log('wrote', s.file);
}

/* 320 compact check */
await page.setViewportSize({ width: 320, height: 640 });
await page.goto(`${base}?scene=main`, { waitUntil: 'networkidle' });
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(out, 'vac-ux-08-320.png'), fullPage: false });
console.log('wrote vac-ux-08-320.png');

await browser.close();
console.log('vacations UX shots done');
