const { defineConfig } = require('@playwright/test');
const path = require('path');

module.exports = defineConfig({
  testDir: './tests/ui-audit',
  testMatch: '**/ui-audit-full.spec.js',
  timeout: 60000,
  retries: 0,
  workers: 1,
  fullyParallel: false,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'ui-audit-out/playwright-report' }],
    ['json', { outputFile: 'ui-audit-out/results.json' }],
  ],
  outputDir: 'ui-audit-out/test-results',
  expect: {
    toHaveScreenshot: {
      // без ослабления: ловим реальные регрессии, эталон обновляется явно
      maxDiffPixelRatio: 0.02,
      animations: 'disabled',
    },
  },
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  webServer: {
    command: 'python3 -m http.server 8765',
    url: 'http://localhost:8765/index.html',
    reuseExistingServer: true,
  },
  use: {
    baseURL: 'http://localhost:8765',
    viewport: { width: 360, height: 740 },
    serviceWorkers: 'block',
    launchOptions: process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] }
      : {},
  },
});
