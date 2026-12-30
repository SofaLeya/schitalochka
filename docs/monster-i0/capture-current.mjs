#!/usr/bin/env node
/**
 * И0: реальные PNG текущих SVG-монстриков из index.html (prod UI не меняем).
 * Функции живут внутри IIFE — вставляем probe по тому же маркеру, что и тесты.
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, 'current');
mkdirSync(outDir, { recursive: true });

const KINDS = [
  ['fluff', 'Мохнатик'],
  ['puff', 'Пушистик'],
  ['slime', 'Слизень'],
  ['rat', 'Крыска'],
  ['mouse', 'Мышка'],
  ['frog', 'Лягушонок'],
  ['duck', 'Утёнок'],
  ['cat', 'Котик'],
  ['skel', 'Скелетон'],
  ['skelf', 'Скелетесса'],
  ['straw', 'Клубничка'],
  ['cher', 'Вишенка'],
];
const MOODS = ['happy', 'calm', 'joy', 'hungry'];

const browser = await chromium.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] }
  : {});
const page = await browser.newPage({ viewport: { width: 520, height: 520 } });

const marker = '})();\n/* Новая версия на сайте:';
await page.route(/\/index\.html(?:\?.*)?$/, async (route) => {
  const response = await route.fetch();
  const html = await response.text();
  if (!html.includes(marker)) throw new Error('probe marker missing');
  const probe = `window.__i0Cap = function(kind, mood){
    document.body.innerHTML = '';
    document.body.style.cssText = 'margin:0;background:#1a1228;display:flex;align-items:center;justify-content:center;min-height:100vh';
    var wrap = document.createElement('div');
    wrap.id = 'cap';
    wrap.style.cssText = 'width:280px;height:280px;display:flex;align-items:center;justify-content:center';
    wrap.innerHTML = monster(mood, 260, kind, 0, '', {acc:[], hue:0, auto:false});
    document.body.appendChild(wrap);
    return true;
  };
  window.__i0Kinds = function(){ return MONS.map(function(m){ return {id:m.id, name:m.name, about:m.about}; }); };
`;
  await route.fulfill({ response, body: html.replace(marker, probe + marker) });
});

await page.goto('http://127.0.0.1:8765/index.html', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => typeof window.__i0Cap === 'function');

const catalog = await page.evaluate(() => window.__i0Kinds());
console.log('MONS', JSON.stringify(catalog));

for (const [id, name] of KINDS) {
  for (const mood of MOODS) {
    await page.evaluate(([k, m]) => window.__i0Cap(k, m), [id, mood]);
    await page.waitForTimeout(60);
    await page.locator('#cap').screenshot({ path: join(outDir, `${id}_${mood}.png`) });
  }
  // основной портрет для галереи «сейчас»
  await page.evaluate(([k]) => window.__i0Cap(k, 'happy'), [id]);
  await page.waitForTimeout(60);
  await page.locator('#cap').screenshot({ path: join(outDir, `${id}.png`) });
  console.log('ok', id, name);
}

await browser.close();
console.log('done ->', outDir);
