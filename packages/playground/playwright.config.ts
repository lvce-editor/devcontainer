import { defineConfig } from '@playwright/test'
import { bootTimeoutMs } from './test/browser/bootTimeout.ts'

// Playwright 1.63+ leaves Firefox’s optimizing Wasm compiler enabled.
export default defineConfig({
  // The boot timeout plus headroom for the expectation and the commands after boot.
  expect: { timeout: bootTimeoutMs + 10_000 },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
  ],
  reporter: [['list'], ['html', { open: 'never' }]],
  retries: 0,
  testDir: './test/browser',
  timeout: bootTimeoutMs + 120_000,
  use: {
    baseURL: 'http://127.0.0.1:4173/devcontainer/',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run serve',
    reuseExistingServer: !process.env.CI,
    url: 'http://127.0.0.1:4173/devcontainer/',
  },
  workers: 1,
})
