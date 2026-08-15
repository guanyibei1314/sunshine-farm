import { defineConfig, devices } from '@playwright/test'

// 项目没有装 @types/node（前端侧不需要），这里只用到 process.env 一处，
// 就地声明比为此引入整套 Node 类型更划算。
declare const process: { env: Record<string, string | undefined> }

/** E2E 冒烟测试（SPEC §42）：dev:e2e 以快速模式启动（.env.e2e → VITE_GAME_MODE=fast）。 */
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5199',
    // 默认用品牌通道的完整版 Chromium（headless shell 未安装）。
    // 容器/CI 里往往没有品牌通道，只有一个现成的 Chromium 可执行文件——
    // 这时设 PLAYWRIGHT_CHROMIUM_PATH 指向它即可，无需改配置。
    ...(process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } }
      : { channel: 'chromium' as const }),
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
