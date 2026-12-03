import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(__dirname, 'screens');
const base = 'http://127.0.0.1:8765/docs/universal-income-vacations/preview-autofill.html';

const shots = [
  { file: 'af-01-settings.png', qs: 'scene=settings&shot=1' },
  { file: 'af-02-ok.png', qs: 'scene=ok&shot=1', open: 'openOk' },
  { file: 'af-03-short.png', qs: 'scene=short&shot=1', open: 'openShort' },
  { file: 'af-04-carry.png', qs: 'scene=carry&shot=1' },
  { file: 'af-05-next.png', qs: 'scene=next&shot=1', open: 'openNext' },
];

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await (await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
})).newPage();

for (const s of shots) {
  await page.goto(`${base}?${s.qs}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(200);
  if (s.open) {
    await page.click(`[data-a="${s.open}"]`);
    await page.waitForSelector('#ov:not([hidden]) .sheet');
    await page.waitForTimeout(150);
  }
  if (s.scroll === 'end') {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(120);
  }
  await page.screenshot({ path: path.join(out, s.file), fullPage: false });
  console.log('wrote', s.file);
}

await browser.close();
console.log('autofill shots done');
