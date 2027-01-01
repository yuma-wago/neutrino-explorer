import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests/e2e', timeout: 60_000, fullyParallel: true, workers: 5, 
  // 始めるたびに中身が消える場所。test-results そのものにすると、撮った画面や break-check の写しまで消える
  outputDir: 'test-results/e2e',
  use: { baseURL: 'http://127.0.0.1:4173', locale: 'ja-JP', launchOptions: { args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] } },
  projects: [
    { name: 'pc', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'laptop', grep: /画面の大きさ|振動: 減って|方向当て: 日本/, use: { viewport: { width: 1280, height: 720 } } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
  // 古い成果物を試さないよう、毎回作り直してから動かす
  webServer: { command: 'npx vite build --mode personal && npx vite preview --mode personal --port 4173 --strictPort', url: 'http://127.0.0.1:4173', reuseExistingServer: false },
})
