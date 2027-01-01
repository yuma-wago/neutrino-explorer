/** 図解HTML用の道具。shot: アプリを模式配置で撮る / embed: 画像を埋め込む / view: PCとスマホの幅で確かめる */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, extname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'
import { isRestricted } from '../../../../scripts/restricted.mjs'

const [mode, a, b, c] = process.argv.slice(2)
const gpu = { args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }
if (mode === 'shot' && a && b) {
  const browser = await chromium.launch(gpu), page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'ja-JP' })
  await page.route('**/data/local/**', (r) => r.fulfill({ status: 404, body: '' }))
  await page.goto(`http://localhost:5173/${a}`); await page.waitForTimeout(Number(c ?? 2000))
  if (await page.getByText('実際の配置').count()) throw new Error('実際の配置が写っています。撮影をやめました')
  await page.screenshot({ path: b, type: 'jpeg', quality: 72 }); await browser.close(); console.log(b)
} else if (mode === 'embed' && a) {
  const html = readFileSync(a, 'utf8').replace(/\{\{img:([^}]+)\}\}/g, (_, f) => { if (isRestricted(f)) throw new Error(`${f} には実際の配置が写っている恐れがあります。shot で撮り直してください`); return `data:image/${extname(f) === '.png' ? 'png' : 'jpeg'};base64,${readFileSync(f).toString('base64')}` })
  writeFileSync(a, html); console.log(`${a} ${Math.round(html.length / 1024)} KB`)
} else if (mode === 'view' && a) {
  mkdirSync('test-results', { recursive: true })
  const browser = await chromium.launch(), name = basename(a, '.html'), problems = []
  if (readFileSync(a, 'utf8').includes('{{img:')) problems.push('埋め込んでいない画像がある')
  for (const [size, width, height] of [['pc', 1280, 800], ['phone', 390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height } })
    page.on('pageerror', (e) => problems.push(`${size}: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') problems.push(`${size}: ${m.text()}`) })
    page.on('request', (r) => { if (/^https?:/.test(r.url())) problems.push(`${size}: 外の部品を読み込んでいる ${r.url()}`) })
    await page.goto(pathToFileURL(resolve(a)).href)
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) problems.push(`${size}: 横にはみ出している`)
    for (const href of await page.locator('a[href^="#"]').evaluateAll((l) => l.map((x) => x.getAttribute('href')))) if (href.length > 1 && !(await page.locator(href).count())) problems.push(`行き先がない: ${href}`)
    // 上に固定した目次が、途中の絵に重ならないようにして撮る
    await page.addStyleTag({ content: 'nav{position:static!important}' })
    const parts = page.locator('section'), n = await parts.count()
    for (let i = 0; i < n; i++) { const path = `test-results/${name}-${size}-${i + 1}.png`; await parts.nth(i).screenshot({ path }); console.log(path) }
  }
  await browser.close(); console.log(problems.length ? `直す点:\n${[...new Set(problems)].join('\n')}` : 'エラー、はみ出し、切れたリンクはなし'); process.exit(problems.length ? 1 : 0)
} else { console.error('使い方: explainer.mjs shot <#場所> <出力.jpg> [待つms] | embed <html> | view <html>'); process.exit(1) }
