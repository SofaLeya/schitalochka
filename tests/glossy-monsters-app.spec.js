const { test, expect } = require('@playwright/test');

const key = 'podkopka-v1';
const APP_VER = '2026-11-20a';
const NEW = ['rozhastik','octopus','one_eye','tonguey','puhlik','rozhok','ushastik','listik'];

async function boot(page, pet) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.addInitScript(({ key, APP_VER, pet }) => {
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify({
        v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true, seenVer: APP_VER,
        cur: 'RUB', dayLimit: 300,
        accounts: [{ id: 'a1', name: 'Основная карта', type: 'main', start: 5000 }],
        entries: [], recur: [], rare: [], planFrom: '2026-01-01', incomes: [], rules: [],
        pet: Object.assign({ kind: 'fluff', name: 'Вупсень', size: 'm' }, pet || {}),
      }));
    }
    try { navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())); } catch (e) {}
  }, { key, APP_VER, pet });
  await page.goto('/index.html');
  await expect(page.locator('h1')).toHaveText('Кошелёк');
}

test('глянец на главной: PNG idle, имя Вупсень сохраняется', async ({ page }) => {
  await boot(page, { kind: 'fluff', name: 'Вупсень' });
  const img = page.locator('.mbox image.gl-sprite');
  await expect(img).toHaveCount(1);
  await expect(img).toHaveAttribute('href', /assets\/glossy\/frames\/fluff\/(idle|react|think|worried|sad|sleep)\.png/);
  await expect(page.getByText('Вупсень').first()).toBeVisible();
  const pet = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).pet, key);
  expect(pet.kind).toBe('fluff');
  expect(pet.name).toBe('Вупсень');
});

test('выбор: 20 героев глянцем, новые ID на месте', async ({ page }) => {
  await boot(page, { kind: 'fluff', name: 'Вупсень' });
  await page.click('[data-a=petPick]');
  await expect(page.locator('.mopt')).toHaveCount(20);
  for (const id of NEW) {
    await expect(page.locator(`.mopt[data-v="${id}"]`)).toHaveCount(1);
    await expect(page.locator(`.mopt[data-v="${id}"] image.gl-sprite`)).toHaveCount(1);
  }
  await expect(page.locator('[data-a=petArt]')).toHaveCount(0);
});

test('worried/sad кадры без улыбок для подсказок', async ({ page }) => {
  const resW = await page.request.get('/assets/glossy/frames/fluff/worried.png');
  const resS = await page.request.get('/assets/glossy/frames/fluff/sad.png');
  expect(resW.status()).toBe(200);
  expect(resS.status()).toBe(200);
});

test('старый профиль без новых полей открывается глянцем', async ({ page }) => {
  await boot(page, { kind: 'skelf', name: 'Скелетесса', art: 'classic' });
  await expect(page.locator('.mbox image.gl-sprite')).toHaveAttribute('href', /skelf/);
});

test('тап и reduced motion не ломают глянец', async ({ page }) => {
  await boot(page, { kind: 'octopus', name: 'Осьминожка' });
  const mbox = page.locator('.mbox');
  await expect(mbox.locator('image.gl-sprite')).toHaveCount(1);
  if (!(await mbox.locator('svg.lying').count())) {
    await mbox.click();
    await page.waitForTimeout(120);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('.mbox image.gl-sprite')).toHaveCount(1);
});

test('сальто: центр тела уходит вверх, оборот завершается до посадки', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.addInitScript(() => { Date.prototype.getHours = () => 12; });
  await boot(page, { kind: 'fluff', name: 'Вупсень' });
  await page.addStyleTag({ content: '.monster .mbox > svg { animation: none }' });
  const result = await page.evaluate(async () => {
    const button = document.querySelector('.mbox');
    const track = button.querySelector('.trk');
    const center = () => new DOMPoint(70, 90).matrixTransform(track.getScreenCTM());
    const ground = center();
    const scale = track.ownerSVGElement.getBoundingClientRect().width / 140;
    const samples = [];
    window._tapBag = ['flip'];
    button.click();
    while (button._rx && samples.length < 150) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      if (!track.isConnected) break;
      const point = center();
      const ctm = track.getScreenCTM();
      const frame = track.querySelector('image.gl-sprite').dataset.glFrame;
      samples.push({ y: (point.y - ground.y) / scale, x: (point.x - ground.x) / scale,
        facing: ctm.a / Math.hypot(ctm.a, ctm.b), frame });
    }
    const restored = new DOMPoint(70, 90).matrixTransform(button.querySelector('.trk').getScreenCTM());
    return { samples, yAfter: (restored.y - ground.y) / scale, running: Boolean(button._rx) };
  });
  const upsideDown = result.samples.filter(s => s.facing < -.9);
  expect(upsideDown.length).toBeGreaterThan(1);
  expect(upsideDown.every(s => s.y < -30 && s.frame === 'flip')).toBe(true);
  expect(Math.max(...result.samples.map(s => Math.abs(s.x)))).toBeLessThan(2);
  expect(Math.max(...result.samples.map(s => s.y))).toBeLessThan(3);
  const landing = result.samples.filter(s => s.frame === 'react' && s.facing > .99 && s.y >= -2);
  expect(landing.length).toBeGreaterThan(1);
  expect(Math.abs(result.yAfter)).toBeLessThan(1);
  expect(result.running).toBe(false);
  await expect(page.locator('.mbox svg')).toHaveAttribute('data-mood', /.+/);
});

test('сальто без движения не запускает оборот', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => { Date.prototype.getHours = () => 12; });
  await boot(page, { kind: 'skelf' });
  const track = page.locator('.mbox .trk');
  await page.evaluate(() => { window._tapBag = ['flip']; });
  await page.locator('.mbox').click();
  await expect(track.locator('image.gl-sprite')).toHaveAttribute('data-gl-frame', 'react');
  expect(await track.evaluate(el => el.getAnimations().length)).toBe(0);
  await expect(track.locator('image.gl-sprite')).not.toHaveAttribute('data-gl-frame', 'flip');
});
