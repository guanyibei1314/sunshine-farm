import { defineConfig, devices } from '@playwright/test'

/** E2E 冒烟测试（SPEC §42）：dev:e2e 以快速模式启动（.env.e2e → VITE_GAME_MODE=fast）。 */
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5199',
    channel: 'chromium', // 使用完整版 Chromium（headless shell 未安装）
  },
  webServer: {
    command: 'npm run dev:e2e',
    url: 'http://127.0.0.1:5199',
    reuseExistingServer: true,
    timeout: 60_000,
  },
  projects: [
    { name: 'mobile-390', use: { ...devices['Pixel 7'], browserName: 'chromium' } }, // 412×915 竖屏
    { name: 'small-320', use: { ...devices['iPhone SE'], browserName: 'chromium' } }, // 320×568 最小可用
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } }, // 1280×720
  ],
})
