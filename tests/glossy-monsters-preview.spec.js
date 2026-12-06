const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '../docs/glossy-monsters');
const ALL = [
  'fluff','puff','slime','rat','mouse','frog','duck','cat','skel','skelf','straw','cher',
  'rozhastik','octopus','one_eye','tonguey','puhlik','rozhok','ushastik','listik'
];

test('превью глянца: 20 idle+sleep на месте, Мохнатик = fluff', async ({ page }) => {
  for (const id of ALL) {
    expect(fs.existsSync(path.join(root, 'assets/idle', id + '.png')), id + ' idle').toBeTruthy();
    expect(fs.existsSync(path.join(root, 'assets/sleep', id + '.png')), id + ' sleep').toBeTruthy();
  }
  const man = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  expect(man.sprites.fluff.name).toBe('Мохнатик');
  expect(Object.keys(man.sprites).length).toBe(20);

  await page.goto('/docs/glossy-monsters/preview.html');
  await expect(page.locator('h1')).toContainText('20');
  await expect(page.locator('#r320 .card')).toHaveCount(40);
  await expect(page.locator('#r390 .card')).toHaveCount(40);
  await expect(page.locator('img[src*="idle/fluff.png"]')).toHaveCount(2);
  await expect(page.locator('img[src*="idle/listik.png"]')).toHaveCount(2);
});
