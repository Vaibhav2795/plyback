import { defineConfig } from '@playwright/test';

const PORT = 3100;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    // The installed Chrome, so no browser download is needed.
    channel: 'chrome',
    serviceWorkers: 'block',
    timezoneId: 'UTC',
    locale: 'en-GB',
  },
  webServer: { command: `npm run build && npm start -- -p ${PORT}`, url: `http://localhost:${PORT}`, reuseExistingServer: false, timeout: 300_000 },
});
