import { defineConfig } from '@playwright/test'

const port = 3187
const origin = `http://127.0.0.1:${port}`
export const madeUpSecrets = { IP_HASH_SECRET: 'a-secret-for-tests-only-0123456789', CRON_SECRET: 'another-secret-for-tests-0123456789' }
export const uploadFolder = 'node_modules/.cache/e2e-uploads'
export const inertOrigin = `http://127.0.0.1:${port + 1}`

export default defineConfig({
  testDir: 'e2e',
  testMatch: /\.e2e\.ts$/,
  outputDir: 'node_modules/.cache/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: process.env.CI ? 2 : 1,
  reporter: 'list',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: origin,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: [
    {
      command: `node node_modules/next/dist/bin/next start -H 127.0.0.1 -p ${port}`,
      url: `${origin}/healthz`,
      reuseExistingServer: false,
      env: { ...madeUpSecrets, UPLOAD_DIR: uploadFolder },
    },
    {
      command: `node --import ./e2e/unloadable.mjs node_modules/next/dist/bin/next start -H 127.0.0.1 -p ${port + 1}`,
      url: `${inertOrigin}/healthz`,
      reuseExistingServer: false,
      env: { ...madeUpSecrets, UPLOAD_DIR: '', BLOB_STORE_ID: '', UPLOADS: '' },
    },
  ],
})
