const { defineConfig } = require('@playwright/test');
const path = require('node:path');
module.exports = defineConfig({
  testDir: './web-tests',
  // Reine Aufnahme-Specs (*.capture.spec.cjs) laufen nur über capture:web.
  testIgnore: process.env.CAPTURE_WEB_SCREENSHOTS === 'true' ? [] : ['**/*.capture.spec.cjs'],
  outputDir: path.resolve(__dirname, '../../../../build/android-radio/web-tests/results'),
  reporter: [['list'], ['html', { outputFolder: '../../../../build/android-radio/web-tests/report', open: 'never' }]],
  timeout: 20_000,
  fullyParallel: true,
  workers: 2,
  retries: 0,
  use: { baseURL: 'http://127.0.0.1:18765', locale: 'de-DE', timezoneId: 'Europe/Berlin',
    reducedMotion: 'reduce', serviceWorkers: 'block', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  webServer: { command: 'node serve-web.cjs --test', url: 'http://127.0.0.1:18765/public/',
    reuseExistingServer: false, timeout: 15_000 },
});
