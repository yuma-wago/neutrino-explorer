import { expect, test, type Page } from '@playwright/test'
const errors: string[] = []
test.beforeEach(async ({ page }) => {
  errors.length = 0
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text()) })
  await page.goto('/#journey')
})
test.afterEach(() => expect(errors).toEqual([]))
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: '画面' }).getByRole('button', { name }).click()
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

test('振動: 減って、エネルギーを半分にすると戻る', async ({ page }, info) => {
  const mu = page.locator('.gauges li').nth(1).locator('output')
  await expect(mu).toHaveText('ほぼ100%')
  await page.getByRole('button', { name: '南極まで運ぶ' }).click()
  await expect(mu).toHaveText('0.2%', { timeout: 15_000 })
  await page.screenshot({ path: `test-results/shots/${info.project.name}-journey.png` })
  await expect(page.locator('.dial')).toBeInViewport({ ratio: 0.9 }); await expect(page.locator('.graph')).toBeInViewport({ ratio: 0.9 })
  await page.getByRole('button', { name: 'ほぼ元に戻る' }).click()
  await expect(page.locator('b.ask')).toContainText('予想どおり', { timeout: 15_000 })
  await expect(mu).toHaveText('94%')
  await expect(page.locator('.dial')).toBeInViewport({ ratio: 0.9 }); await expect(page.locator('.graph')).toBeInViewport({ ratio: 0.9 })
  await page.screenshot({ path: `test-results/shots/${info.project.name}-back.png` })
  expect(await noSideScroll(page)).toBe(true)
})
test('コマの時刻が開始より早くても、旅が止まらない', async ({ page }) => {
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (f) => raf((t) => f(t - 40))
  })
  await page.reload()
  await page.getByRole('button', { name: '南極まで運ぶ' }).click()
  await expect(page.locator('.gauges li').nth(1).locator('output')).toHaveText('0.2%', { timeout: 15_000 })
})
test('高エネルギーでは振動せず、地球に止められる', async ({ page }) => {
  await expect(page.locator('.earth')).toContainText('大気で生まれた場所')
  await page.getByRole('button', { name: '100 TeV・宇宙から' }).click()
  await expect(page.locator('.earth')).toContainText('地球の入口（宇宙から）')
  await page.getByRole('slider', { name: '入口からの距離' }).press('End')
  await expect(page.locator('.pass b')).toHaveText('15%')
  await expect(page.locator('.gauges li').nth(1).locator('output')).toHaveText('ほぼ100%')
})
test('説明を開き、計算を見て、キーボードで閉じる', async ({ page }) => {
  const why = page.getByRole('button', { name: '説明: 矢印は何を表す？' })
  await why.click()
  const panel = page.getByRole('dialog')
  await expect(panel).toContainText('地球の中を12,742 km通る、25 GeV')
  await panel.getByText('計算を見る').click()
  await expect(panel).toContainText('3番の矢印のずれ')
  await page.keyboard.press('Escape'); await expect(panel).toHaveCount(0); await expect(why).toBeFocused()
})
const example = (page: Page, name: string) => page.locator('.examples').getByRole('button', { name })
const voyageText = (page: Page) => page.locator('.caption')

test('例を選ぶと、生まれた場所から氷の中まで自動で進む', async ({ page }, info) => {
  await tab(page, '氷の中')
  await example(page, '日本の上空から').click()
  await expect(voyageText(page)).toContainText('東京の上空で宇宙線が空気にぶつかり')
  await expect(page.locator('.tag3d', { hasText: '東京の上空' })).toBeInViewport()
  await expect(voyageText(page)).toContainText('を通過中', { timeout: 15_000 })
  await expect(page.locator('.badge.simulated')).toBeVisible({ timeout: 40_000 })
  await expect(page.locator('.tag3d', { hasText: '東京の上空から' })).toBeInViewport()
  await expect(page.locator('.stage canvas').first()).toBeInViewport({ ratio: 0.9 })
  await page.getByLabel('時刻', { exact: true }).press('End')
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `test-results/shots/${info.project.name}-japan.png` })
  // 小さな地球から、来た道をもう一度たどれる
  await page.locator('.mini').click()
  await expect(page.getByLabel('旅の位置')).toBeVisible()
  await page.getByRole('button', { name: '氷の中へ' }).click()
  await expect(page.locator('.badge.simulated')).toBeVisible()
  expect(await noSideScroll(page)).toBe(true)
})
test('旅を手で動かすと、場所と種類の確率が変わる', async ({ page }) => {
  await tab(page, '氷の中')
  await example(page, '北極の上空から').click()
  const s = page.getByLabel('旅の位置')
  await s.fill('850'); await expect(voyageText(page)).toContainText(/タウ型が 9\d/)
  await s.fill('300'); await expect(voyageText(page)).toContainText('ミュー型が')
})
test('すべての例が氷の中まで届き、途中で選び直してもよい', async ({ page }) => {
  test.slow() // 単独なら約15秒。ほかの3Dのテストと同時に流すと1分近くかかる
  await tab(page, '氷の中')
  const all = page.locator('.examples button'), n = await all.count()
  expect(n).toBeGreaterThanOrEqual(5)
  await all.nth(0).click(); await all.nth(1).click(); await all.nth(4).click()
  for (const i of [...Array(n).keys()].reverse()) {
    await all.nth(i).click()
    await page.getByRole('button', { name: '氷の中へ' }).click()
    await expect(page.locator('.mini')).toBeVisible({ timeout: 40_000 })
    await expect(page.locator('.ends span').nth(1)).toContainText('点灯')
  }
})
test('選ぶ前に進めても、待つ間に戻っても、画面が黒くならない', async ({ page }) => {
  // 光の計算が終わる時を、テストから決める
  await page.addInitScript(() => {
    const Real = window.Worker; let held: (() => void)[] | null = []
    Object.assign(window, { release: () => { held?.forEach((f) => f()); held = null } })
    window.Worker = class extends Real { postMessage(m: unknown) { if (held && (m as { id?: number }).id) held.push(() => super.postMessage(m)); else super.postMessage(m) } } as typeof Worker
  })
  await page.reload()
  const veil = page.locator('.veil')
  await tab(page, '氷の中')
  const s = page.getByLabel('旅の位置')
  await s.press('End'); await expect(voyageText(page)).toContainText('南極に到着'); await expect(veil).toHaveCSS('opacity', '0')
  // 計算が終わる前に「氷の中へ」を押してから戻る
  await example(page, '真上の空から').click()
  await page.getByRole('button', { name: '氷の中へ' }).click(); await expect(voyageText(page)).toContainText('光子を追跡中')
  await page.getByRole('button', { name: '生まれた場所' }).click(); await expect(voyageText(page)).toContainText('ミュー粒子が生まれた')
  // 戻っている間に計算が終わっても、勝手に氷の中へ進まない
  await page.evaluate(() => (window as unknown as { release: () => void }).release()); await page.waitForTimeout(6000)
  await expect(s).toBeVisible(); await expect(veil).toHaveCSS('opacity', '0'); await s.press('End')
  await expect(page.locator('.readout')).toContainText('光が上から下へ', { timeout: 30_000 })
})
test('速さの設定と例の説明は、画面を行き来しても残る', async ({ page }) => {
  await tab(page, '氷の中')
  await example(page, '約40億光年先の銀河の方向から').click(); await page.getByLabel('旅の位置').press('End')
  await expect(page.locator('.readout')).toContainText('有力な候補')
  const speed = page.locator('.rate select')
  if (await speed.isVisible()) await speed.selectOption('0.3')
  await page.locator('.mini').click(); await page.getByRole('button', { name: '氷の中へ' }).press('Enter')
  await expect(speed).toHaveValue(await speed.isVisible() ? '0.3' : '1')
  await expect(page.locator('.play')).toBeFocused()
  await tab(page, '何のため？'); await tab(page, '氷の中')
  await expect(page.locator('.readout')).toContainText('有力な候補')
  await expect(example(page, '約40億光年先の銀河の方向から')).toHaveAttribute('aria-pressed', 'true')
})
test('配置のファイルがなくても、模式配置で例が動く', async ({ page }) => {
  await page.route('**/data/local/**', (r) => r.fulfill({ status: 404, body: '' }))
  await tab(page, '氷の中')
  await expect(example(page, '約40億光年先の銀河の方向から')).toBeEnabled()
  await expect(example(page, '実際に観測された')).toHaveCount(0)
  await example(page, '約40億光年先の銀河の方向から').click(); await page.getByRole('button', { name: '氷の中へ' }).click()
  await expect(page.locator('.badge.plain')).toContainText('模式配置')
  await expect(page.locator('.readout')).toContainText('290 TeV')
})
test('自分の条件で反応させ、時刻を戻し、実際の事象を見る', async ({ page }, info) => {
  await tab(page, '氷の中')
  await page.getByText('自分で条件を決める').click()
  await page.getByRole('button', { name: '反応させる' }).click()
  await expect(page.locator('.badge.simulated')).toBeVisible({ timeout: 40_000 })
  const time = page.getByLabel('時刻', { exact: true }), count = page.locator('.ends span').nth(1)
  await time.press('End'); const full = await count.textContent()
  expect(parseInt(full!)).toBeGreaterThan(3)
  await time.press('Home'); await time.press('End'); expect(await count.textContent()).toBe(full)
  const real = example(page, '実際に観測された')
  if (await real.count()) {
    await real.click(); await page.getByRole('button', { name: '氷の中へ' }).click()
    await expect(page.locator('.badge.observed')).toBeVisible(); await time.press('End')
    await expect(count).toContainText('453個'); await page.waitForTimeout(1500)
    await expect(page.locator('.readout')).not.toContainText('模擬の正解')
    await page.screenshot({ path: `test-results/shots/${info.project.name}-real.png` })
  }
  expect(await noSideScroll(page)).toBe(true)
})
test('目的の画面から100 TeVの旅へ進める', async ({ page }, info) => {
  await tab(page, '何のため？')
  await page.screenshot({ path: `test-results/shots/${info.project.name}-purpose.png` })
  await page.getByRole('button', { name: '100 TeVで地球を通ってみる' }).click()
  await expect(page.locator('.big')).toHaveText('100 TeV')
  expect(await noSideScroll(page)).toBe(true)
})

test('振動の画面の条件と結果が、氷の中へ引き継がれる', async ({ page }) => {
  const carry = async () => { await page.getByRole('button', { name: '南極まで運ぶ' }).click(); const b = page.getByRole('button', { name: '氷の中で見る' }); await expect(b).toBeEnabled({ timeout: 15_000 }); await b.click() }
  await carry()
  await expect(page.locator('.readout')).toContainText('着いたとき99.7%の確率でタウ型', { timeout: 40_000 })
  await expect(page.locator('.readout')).toContainText('タウ粒子')
  await tab(page, '地球を通る')
  await page.getByRole('button', { name: '12.5 GeV' }).click(); await carry()
  await expect(page.locator('.readout')).toContainText('94%の確率でミュー型', { timeout: 40_000 })
  await expect(page.locator('.readout')).toContainText('12.5 GeVの模擬事象')
  // その場で計算できないエネルギーは、黙って別の値に変えない
  await tab(page, '地球を通る')
  await page.getByRole('button', { name: '100 TeV・宇宙から' }).click(); await carry()
  await expect(page.locator('.notice')).toContainText('100 TeVの反応は')
  await page.getByRole('button', { name: '銀河の例を見る' }).click(); await page.getByRole('button', { name: '氷の中へ' }).click()
  await expect(page.locator('.readout')).toContainText('290 TeV')
})
test('最初の画面から例へ進み、戻ると読み直しで場所が残る', async ({ page }, info) => {
  await page.goto('about:blank'); await page.goto('/')
  await expect(page.getByRole('heading', { name: 'はじめての人へ: まずこの3つ' })).toBeVisible()
  await page.screenshot({ path: `test-results/shots/${info.project.name}-first.png` })
  await page.getByRole('button', { name: '日本の空から1個を追う' }).click()
  await expect(page).toHaveURL(/#ice\/japan$/); await expect(voyageText(page)).toContainText('東京の上空')
  await example(page, '約40億光年先の銀河の方向から').click(); await expect(page).toHaveURL(/#ice\/blazar$/)
  await page.reload(); await expect(voyageText(page)).toContainText('この銀河で生まれた')
  await page.goBack(); await expect(example(page, '日本の上空から')).toHaveAttribute('aria-pressed', 'true')
  await page.goBack(); await expect(page.getByRole('heading', { name: 'はじめての人へ: まずこの3つ' })).toBeVisible()
})
test('3Dを描けないブラウザーでも、文字で結果まで読める', async ({ page }, info) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext as (...a: unknown[]) => unknown
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...a: unknown[]) { return String(a[0]).startsWith('webgl') ? null : get.apply(this, a) } as typeof HTMLCanvasElement.prototype.getContext
  })
  await page.reload(); await tab(page, '氷の中')
  await expect(page.locator('.no3d')).toContainText('3Dを表示できません')
  await example(page, '北極の上空から').click(); await page.getByRole('button', { name: '氷の中へ' }).click()
  await expect(page.locator('.readout')).toContainText('タウ粒子', { timeout: 40_000 })
  await page.screenshot({ path: `test-results/shots/${info.project.name}-no3d.png` })
  await tab(page, '何のため？'); await expect(page.locator('.purpose')).toBeVisible()
})
test('光の計算が失敗したら、知らせて選び直せる', async ({ page }) => {
  await page.addInitScript(() => {
    const Real = window.Worker; let broken = true
    Object.assign(window, { fixWorker: () => { broken = false } })
    window.Worker = class extends Real { postMessage(m: unknown) { if (broken && (m as { id?: number }).id) setTimeout(() => this.onerror?.(new ErrorEvent('error', { cancelable: true }))); else super.postMessage(m) } } as typeof Worker
  })
  await page.reload(); await tab(page, '氷の中')
  await example(page, '日本の上空から').click()
  await expect(page.locator('.notice')).toContainText('光の計算が途中で止まりました')
  await page.evaluate(() => (window as unknown as { fixWorker: () => void }).fixWorker())
  await example(page, '日本の上空から').click(); await page.getByRole('button', { name: '氷の中へ' }).click()
  await expect(page.locator('.readout')).toContainText('ミュー粒子がまっすぐ走り', { timeout: 40_000 }); await expect(page.locator('.notice')).toHaveCount(0)
})
test('方向当て: 日本の例で東京の向きに合わせると、正解に近い', async ({ page }, info) => {
  // 光り方は配置で変わり、実際の配置ではこの短い線の向きが決まりにくい。どのPCでも同じ模式配置で確かめる
  await page.route('**/data/local/**', (r) => r.fulfill({ status: 404, body: '' }))
  await tab(page, '氷の中'); await example(page, '日本の上空から').click(); await page.getByRole('button', { name: '氷の中へ' }).click()
  const readout = page.locator('.readout'), count = page.locator('.ends span').nth(1)
  await expect(readout).toContainText('光ったセンサー', { timeout: 40_000 })
  // 再生の最後には、説明にある数がすべて点いている
  await page.getByLabel('時刻', { exact: true }).press('End')
  const lit = /光ったセンサー (\d+)個/.exec((await readout.textContent())!)![1]; await expect(count).toHaveText(`${lit}個が点灯`)
  await page.getByRole('button', { name: 'この光で方向当てをする' }).click()
  // 予想の途中では、答えにつながるものを出さない
  await expect(page.locator('.mini')).toHaveCount(0); await expect(page.locator('.tag3d')).toHaveCount(0); await expect(readout).toHaveCount(0)
  const match = page.locator('.aim-match'), at = async () => parseInt((await match.textContent())!)
  const before = await at()
  // 東京（北緯35.7°、東経139.7°）から南極点へ向かう直線は、地平線の下62.85°から来る（(90 + 35.7) / 2）
  await page.getByRole('slider', { name: '来た高さ' }).fill('153'); await page.getByRole('slider', { name: '来た経度' }).fill('140')
  await expect(page.locator('.aim-origin')).toContainText(/北緯3\d°・東経140°/); expect(await at()).toBeGreaterThan(before + 10)
  // 3Dを回しながら、合い具合が見える
  await page.locator('.aim').evaluate((e) => { e.scrollTo(0, 0); e.parentElement!.scrollTo(0, 0) })
  await expect(page.locator('.stage canvas').first()).toBeInViewport({ ratio: 0.9 }); await expect(match).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: `test-results/shots/${info.project.name}-aim.png` })
  if (info.project.name !== 'phone') {
    // 3Dを回すと、つまみも動く。最高だった向きへ戻れる
    const box = (await page.locator('.stage canvas').first().boundingBox())!, turn = page.getByRole('slider', { name: '来た経度' })
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5); await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.5, { steps: 6 }); await page.mouse.up()
    await expect(turn).not.toHaveValue('140'); await page.getByRole('button', { name: '最高だった向きへ' }).click()
  }
  await page.getByRole('button', { name: '答え合わせ' }).click()
  const result = page.locator('.aim-answer')
  await expect(result).toContainText('東京の上空'); expect(parseFloat(/ずれ ([\d.]+)°/.exec((await result.textContent())!)![1])).toBeLessThan(10)
  await expect(page.locator('.tag3d')).toHaveCount(1); await page.waitForTimeout(1500)
  await page.screenshot({ path: `test-results/shots/${info.project.name}-aim-answer.png` })
  expect(await tiny(page)).toEqual([]); expect(await noSideScroll(page)).toBe(true)
  await page.getByRole('button', { name: '方向当てを終える' }).click(); await expect(readout).toContainText('ミュー粒子がまっすぐ')
})
/** 光の計算を、テストから止める・失敗させる・進める */
const controlWorker = (page: Page) => page.addInitScript(() => {
  const Real = window.Worker; let mode = 'go', held: (() => void)[] = []
  Object.assign(window, { worker: (m: string) => { mode = m; if (m === 'go') { held.forEach((f) => f()); held = [] } } })
  window.Worker = class extends Real { postMessage(m: unknown) { if (mode === 'go' || !(m as { id?: number }).id) super.postMessage(m); else if (mode === 'hold') held.push(() => super.postMessage(m)); else setTimeout(() => this.onerror?.(new ErrorEvent('error', { cancelable: true }))) } } as typeof Worker
})
const worker = (page: Page, mode: 'go' | 'hold' | 'fail') => page.evaluate((m) => (window as unknown as { worker: (m: string) => void }).worker(m), mode)
const schematic = (page: Page) => page.route('**/data/local/**', (r) => r.fulfill({ status: 404, body: '' }))

test('方向当て: 向きを伏せた問題は、説明にも答えを出さない', async ({ page }, info) => {
  await schematic(page); await tab(page, '氷の中'); await page.getByRole('button', { name: '来た向きを当ててみる' }).click()
  const panel = page.locator('.aim'), dialog = page.getByRole('dialog'); await expect(panel).toContainText('時刻の合い具合', { timeout: 40_000 }); await page.screenshot({ path: `test-results/shots/${info.project.name}-quiz.png` })
  await expect(panel.getByRole('heading')).toBeFocused()
  await expect(page.locator('.tag3d')).toHaveCount(0); await expect(page.locator('.mini')).toHaveCount(0)
  await panel.getByRole('button', { name: '説明: 光の時刻から' }).click(); await expect(dialog).toContainText('0.917')
  // 「いまの条件では」を持つ説明までたどっても、来た場所は出ない
  await dialog.getByRole('button', { name: '青い光の正体' }).click(); await dialog.getByRole('button', { name: 'ミュー粒子はどこまで走る？' }).click(); await dialog.getByText('計算を見る').click()
  await expect(dialog.locator('.live')).toContainText('例として'); await expect(dialog.locator('.live')).not.toContainText('上空'); await page.keyboard.press('Escape')
  // 光が消えた時刻で答え合わせをしても、正解の線と光が見える
  await page.getByLabel('時刻', { exact: true }).press('Home'); await panel.getByRole('button', { name: '答え合わせ' }).click(); await expect(panel).toContainText('正解とのずれ'); await expect(panel.getByRole('heading')).toBeFocused()
  await expect(page.getByLabel('時刻', { exact: true })).toHaveValue('1000')
  await panel.getByRole('button', { name: '別の問題' }).click(); await expect(panel.getByRole('button', { name: '答え合わせ' })).toBeVisible({ timeout: 40_000 })
})
test('方向当て: 次の問題を待つ間にねらい直しても追い出されず、失敗したら知らせる', async ({ page }) => {
  await schematic(page); await controlWorker(page); await page.reload(); await tab(page, '氷の中')
  await page.getByRole('button', { name: '来た向きを当ててみる' }).click()
  const panel = page.locator('.aim'), height = page.getByRole('slider', { name: '来た高さ' })
  await panel.getByRole('button', { name: '答え合わせ' }).click({ timeout: 40_000 })
  await worker(page, 'fail'); await panel.getByRole('button', { name: '別の問題' }).click(); await expect(panel.getByRole('alert')).toContainText('光の計算が途中で止まりました')
  await worker(page, 'hold'); await panel.getByRole('button', { name: '別の問題' }).click(); await expect(panel).toContainText('光子を追跡中')
  await panel.getByRole('button', { name: 'もう一度ねらう' }).click(); await height.fill('130')
  await worker(page, 'go'); await page.waitForTimeout(5000); await expect(height).toHaveValue('130')
})
test('方向当て: 例の旅の途中で問題を始めても、例が割り込まない', async ({ page }) => {
  await schematic(page); await controlWorker(page); await page.reload(); await tab(page, '氷の中'); await worker(page, 'hold')
  await example(page, '約40億光年先の銀河の方向から').click(); await page.getByRole('button', { name: '来た向きを当ててみる' }).click()
  await page.getByLabel('旅の位置').press('End'); await expect(voyageText(page)).toContainText('光子を追跡中'); await expect(page.locator('.mini')).toHaveCount(0)
  await worker(page, 'go'); await expect(page.locator('.aim')).toContainText('時刻の合い具合', { timeout: 40_000 })
})
test('方向当て: 観測データには、正解も答え合わせも出さない', async ({ page }) => {
  await tab(page, '氷の中'); await expect(example(page, '日本の上空から')).toBeEnabled()
  const real = example(page, '実際に観測された')
  await real.waitFor({ timeout: 3000 }).catch(() => {}); test.skip(!(await real.count()), '手元だけの観測データがない')
  await real.click(); await page.getByRole('button', { name: '氷の中へ' }).click(); await page.getByRole('button', { name: 'この光で方向当てをする' }).click()
  const panel = page.locator('.aim')
  await expect(panel).toContainText('正解は誰にも分かりません'); await expect(panel).toContainText('丸い光です')
  await expect(panel.getByRole('button', { name: /答え合わせ|正解/ })).toHaveCount(0); await expect(page.locator('.tag3d')).toHaveCount(0)
})
/** 描かれた大きさ（SVGの拡大縮小を含む）が小さすぎる文字 */
const tiny = (page: Page) => page.evaluate(() => [...document.querySelectorAll('main *')].flatMap((el) => {
  if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) || !(el as HTMLElement).getClientRects().length || el.closest('title')) return []
  const size = parseFloat(getComputedStyle(el).fontSize) * (el instanceof SVGGraphicsElement ? Math.hypot(el.getScreenCTM()!.a, el.getScreenCTM()!.b) : 1)
  return size < 11.5 ? [`${el.textContent!.trim().slice(0, 20)} ${size.toFixed(1)}px`] : []
}))
test('画面の大きさ: 3つの確率が見え、文字が小さすぎない', async ({ page }, info) => {
  for (let i = 0; i < 3; i++) await expect(page.locator('.gauges output').nth(i)).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.pass b')).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.dial')).toBeInViewport({ ratio: 1 }); await expect(page.locator('.presets button').first()).toBeInViewport({ ratio: 1 })
  expect(await tiny(page)).toEqual([])
  await page.screenshot({ path: `test-results/shots/${info.project.name}-start.png` })
  await page.getByRole('button', { name: '説明: いま測ったら' }).click(); await page.screenshot({ path: `test-results/shots/${info.project.name}-explain.png` }); await page.keyboard.press('Escape')
  await tab(page, '何のため？'); expect(await tiny(page)).toEqual([])
  await tab(page, '氷の中'); await example(page, '北極の上空から').click(); await page.getByRole('button', { name: '氷の中へ' }).click()
  await expect(page.locator('.mini')).toBeVisible({ timeout: 40_000 }); expect(await tiny(page)).toEqual([])
  await page.waitForTimeout(1500); await page.screenshot({ path: `test-results/shots/${info.project.name}-pole.png` })
  expect(await noSideScroll(page)).toBe(true)
})
