const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '../docs/glossy-monsters');

test('превью глянца: idle+sleep fluff/skelf и ассеты на месте', async ({ page }) => {
  for (const id of ['fluff', 'skelf']) {
    expect(fs.existsSync(path.join(root, 'assets/idle', id + '.png'))).toBeTruthy();
    expect(fs.existsSync(path.join(root, 'assets/sleep', id + '.png'))).toBeTruthy();
  }
  await page.goto('/docs/glossy-monsters/preview.html');
  await expect(page.locator('h1')).toContainText('Глянцевые');
  await expect(page.locator('#r320 .card')).toHaveCount(4);
  await expect(page.locator('#r390 .card')).toHaveCount(4);
  await expect(page.locator('img[src*="idle/fluff.png"]')).toHaveCount(2);
  await expect(page.locator('img[src*="sleep/skelf.png"]')).toHaveCount(2);
});
