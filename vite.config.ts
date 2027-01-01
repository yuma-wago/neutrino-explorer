import { existsSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

/** 公開できる dist には、再配布の条件が不明なIceCubeのデータを入れない。入れるのは手元用の dist-local だけ。 */
const withoutRestrictedData = (outDir: string) => ({
  name: 'without-restricted-data', apply: 'build' as const,
  closeBundle() {
    const dir = resolve(outDir, 'data/local')
    rmSync(dir, { recursive: true, force: true })
    if (existsSync(dir)) throw new Error(`${dir} を取り除けませんでした。このまま公開しないでください`)
  },
})

export default defineConfig(({ mode }) => {
  const local = mode === 'personal', outDir = local ? 'dist-local' : 'dist'
  return {
    base: './',
    plugins: [react(), ...(local ? [] : [withoutRestrictedData(outDir)])],
    build: { outDir, chunkSizeWarningLimit: 1100 },
    // 127.0.0.1 にすると localhost でも 127.0.0.1 でもつながる。ほかのPCには公開されない
    server: { host: '127.0.0.1', port: 5173, strictPort: true },
    preview: { host: '127.0.0.1' },
    test: { include: ['tests/**/*.test.ts'] },
  }
})
