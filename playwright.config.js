// Playwright config for the Budgety e2e suite.
// Run against a running container: BASE_URL=http://127.0.0.1:8080/ npx playwright test
// (see README "End-to-end tests"). workers: 1 keeps it light on small machines.
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  timeout: 30000,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: process.env.BASE_URL || 'http://127.0.0.1:8080/',
    browserName: 'chromium',
    headless: true,
    trace: 'retain-on-failure',
  },
});
