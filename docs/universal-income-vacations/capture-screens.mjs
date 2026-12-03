import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(__dirname, 'screens');
const base = 'http://127.0.0.1:8765/docs/universal-income-vacations/preview.html';
const shot = 'shot=1';

const shots = [
  { file: '01-payments.png', qs: `view=pay&ptab=m&${shot}` },
  { file: '02-income.png', qs: `view=income&${shot}` },
  { file: '03-vacations.png', qs: `view=vac&persona=tk&${shot}`, scrollPage: 'end' },
  { file: '04-add-employment.png', qs: `view=income&sheet=src-tk&kind=tk&${shot}`, scrollSheet: 'tk' },
  { file: '05-add-ip-npd.png', qs: `view=income&sheet=src-ip&kind=ip&${shot}`, scrollSheet: 'tk' },
  { file: '06-add-daily.png', qs: `view=income&sheet=src-daily&${shot}` },
  { file: '07-add-irregular.png', qs: `view=income&sheet=src-irregular&${shot}` },
  { file: '08-vacation-card.png', qs: `view=vac&persona=tk&sheet=vac-card&${shot}` },
  { file: '09-pick-dates.png', qs: `view=vac&persona=tk&sheet=pick&${shot}`, scrollSheet: 'end' },
  { file: '10-year-forecast.png', qs: `view=income&sheet=year&${shot}`, scrollSheet: 'end' },
  { file: '11-income-empty.png', qs: `view=empty&${shot}` },
  { file: '12-vacations-flex.png', qs: `view=vac&persona=flex&${shot}`, scrollPage: 'end' },
  { file: '13-payments-plan.png', qs: `view=pay&ptab=p&${shot}` },
  { file: '14-year-month.png', qs: `view=income&sheet=month-6&${shot}` },
];

const sizes = [
  { name: '320x568', width: 320, height: 568 },
  { name: '360x800', width: 360, height: 800 },
  { name: '390x844', width: 390, height: 844 },
  { name: '412x915', width: 412, height: 915 },
];

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

async function shoot(viewport, list, prefix) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  for (const s of list) {
    await page.goto(`${base}?${s.qs}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(200);
    if (s.qs.includes('sheet=')) {
      await page.waitForSelector('#ov:not([hidden]) .sheet', { timeout: 5000 });
      await page.waitForTimeout(120);
      if (s.scrollSheet === 'end') {
        await page.evaluate(() => {
          const b = document.querySelector('.sheet-body');
          if (b) b.scrollTop = b.scrollHeight;
        });
        await page.waitForTimeout(100);
      } else if (s.scrollSheet === 'tk') {
        await page.evaluate(() => {
          const d = document.querySelector('.sheet-body details.block');
          if (d) d.scrollIntoView({ block: 'center' });
        });
        await page.waitForTimeout(100);
      }
    } else if (s.scrollPage === 'end') {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(150);
    }
    const dest = path.join(out, prefix ? `${prefix}-${s.file}` : s.file);
    await page.screenshot({ path: dest, fullPage: false });
    console.log('wrote', path.basename(dest));
  }
  await context.close();
}

await shoot({ width: 390, height: 844 }, shots, '');
for (const sz of sizes) {
  await shoot({ width: sz.width, height: sz.height }, [
    { file: `check-income.png`, qs: `view=income&${shot}` },
    { file: `check-sheet.png`, qs: `view=income&sheet=src-tk&${shot}` },
  ], sz.name);
}

await browser.close();
console.log('done');
