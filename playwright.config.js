const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests/e2e',
  timeout: 60000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:3001',
    trace: 'off'
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        {
          command: 'node scripts/prepare-test-db.js && node server.js',
          url: 'http://127.0.0.1:3001/health',
          reuseExistingServer: false,
          timeout: 120000,
          env: {
            ...process.env,
            PORT: '3001',
            DB_NAME: 'employee_management_test',
            NODE_ENV: 'development'
          }
        },
        {
          command: 'npx vite --host 127.0.0.1 --port 5173',
          cwd: './employee-portal',
          url: 'http://127.0.0.1:5173',
          reuseExistingServer: false,
          timeout: 120000,
          env: {
            ...process.env,
            VITE_API_PROXY: 'http://127.0.0.1:3001'
          }
        }
      ]
});
