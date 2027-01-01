/** 光の時刻から向きを求める計算。期待値は、式を使わずに光の道すじを数値で探したものと、向きを決めて作った模擬から取る。 */
import { describe, expect, it } from 'vitest'
import { angleDeg, closeness, DELAY_PER_M, directTimeNs, fitAlong, lightsOf, MIN_LIGHTS, type Light } from '../src/detector/direction.ts'
import { isSolvable, QUIZ_SEEDS, quizTrack } from '../src/detector/quiz.ts'
import { colourEndNs, playbackEndNs, firstHits } from '../src/detector/events.ts'
import { EXAMPLES } from '../src/detector/examples.ts'
import { schematicGeometry } from '../src/detector/geometry.ts'
import { simulatePhotons } from '../src/detector/photons.ts'
import { directionFromAngles } from '../src/physics/origin.ts'
import { createRng } from '../src/physics/random.ts'
import type { V3 } from '../src/physics/types.ts'
import { aim } from '../src/state/aim.ts'
import blazar from '../public/data/blazar.json'

const g = schematicGeometry(), C = 0.299792458, N_PHASE = 1.3195, N_GROUP = 1.356
const unit = (v: V3): V3 => { const n = Math.hypot(...v); return v.map((c) => c / n) as V3 }
/** 飛跡の上を動かし、センサーへの角度がチェレンコフ角になる点を二分法で探す。そこからの時刻を足す */
function tracedTimeNs(pos: V3, at: V3, dir: V3): number {
  const cosAt = (s: number) => { const d = pos.map((p, k) => p - at[k] - s * dir[k]); return d.reduce((a, c, k) => a + c * dir[k], 0) / Math.hypot(...d) }
  let low = -5000, high = 5000
  for (let k = 0; k < 80; k++) { const s = (low + high) / 2; if (cosAt(s) > 1 / N_PHASE) low = s; else high = s }
  return low / C + (Math.hypot(...pos.map((p, k) => p - at[k] - low * dir[k])) * N_GROUP) / C
}
const grid = Array.from({ length: 12 }, (_, k): V3 => [(k % 3) * 125 - 100, (k % 4) * 90 - 120, k * 40 - 200])

describe('直接届く光の時刻', () => {
  it('光の道すじを数値で探した時刻と合う', () => {
    const dir = unit([0.3, -0.5, 0.8]), at: V3 = [20, -30, -50]
    for (const pos of grid) expect(directTimeNs(pos, at, dir)).toBeCloseTo(tracedTimeNs(pos, at, dir), 6)
  })
  it('係数は0.917。屈折率を1つで済ませると、50 mで約9 nsずれる（計画書の値）', () => {
    expect(DELAY_PER_M).toBeCloseTo(0.917, 3)
    expect((50 * (DELAY_PER_M - Math.tan(Math.acos(1 / N_PHASE)))) / C).toBeCloseTo(9.2, 0)
  })
  it('予想より早い光は、同じだけ遅い光より厳しく数える', () => { expect(closeness(0)).toBe(1); expect(closeness(-40)).toBeLessThan(closeness(40)) })
})
describe('向きを比べる', () => {
  const dir = directionFromAngles(Math.cos((120 * Math.PI) / 180), 60), at: V3 = [35, -20, 10]
  const lights: Light[] = grid.map((pos, k) => ({ pos, timeNs: 700 + tracedTimeNs(pos, at, dir), charge: 1 + (k % 5) }))
  it('正しい向きなら時刻がほぼぴったり合い、飛跡の位置も戻る', () => {
    const f = fitAlong(lights, dir)
    expect(f.match).toBeGreaterThan(0.99); f.predictedNs.forEach((t, i) => expect(Math.abs(t - lights[i].timeNs)).toBeLessThan(10))
    const d = f.at.map((c, k) => c - at[k]), along = d.reduce((s, c, k) => s + c * dir[k], 0)
    expect(Math.hypot(...d.map((c, k) => c - along * dir[k]))).toBeLessThan(5)
  })
  it('20°ずれた向きと、逆の向きでは合わない', () => {
    for (const [z, lon] of [[100, 60], [140, 60], [120, 84], [60, -120]]) expect(fitAlong(lights, directionFromAngles(Math.cos((z * Math.PI) / 180), lon)).match).toBeLessThan(0.8)
  })
  it('光が少なすぎるときは計算しない', () => expect(() => fitAlong(lights.slice(0, MIN_LIGHTS - 1), dir)).toThrow(RangeError))
  it('動かすと予想が変わり、いちばん合った向きを覚えている。経度は一周してもつながる', () => {
    aim.load(lights); aim.turn(120, 60 - 360); aim.turn(30, 200)
    expect(aim.now!.lon).toBeCloseTo(-160); expect(aim.best!.lon).toBeCloseTo(60); expect(angleDeg(aim.best!.dir, dir)).toBeLessThan(0.01)
  })
})
describe('模擬の光で当てられる', () => {
  // 散乱も入った光子の追跡で作る。予想の式とは別の計算
  const around = (d: V3) => Array.from({ length: 150 }, (_, k): V3 => { const z = 1 - (2 * k + 1) / 150, p = k * 2.399963, s = Math.sqrt(1 - z * z); return [s * Math.cos(p), s * Math.sin(p), z] }).filter((v) => angleDeg(v, d) > 20)
  it.each([QUIZ_SEEDS.schematic[0], QUIZ_SEEDS.schematic[7], QUIZ_SEEDS.schematic.at(-1)!])('問題 %i: 20°以上ずれたどの向きより、正解の向きが合う', (seed) => {
    const q = quizTrack(seed), first = firstHits(simulatePhotons([{ type: 'muon', pos: q.start, dir: q.dir, timeNs: 0, energyGeV: q.energyGeV, lengthM: q.lengthM }], g, createRng(seed, 1)).hits), lights = lightsOf(first, g)
    expect(fitAlong(lights, q.dir).match).toBeGreaterThan(Math.max(...around(q.dir).map((d) => fitAlong(lights, d).match)))
    expect(isSolvable(lights, q.dir)).toBe(true); expect(isSolvable(lights, q.dir.map((c) => -c) as V3)).toBe(false); expect(isSolvable(lights.slice(0, 29), q.dir)).toBe(false)
  }, 20_000)
  it('銀河の例: 正解の向きでは大部分が合い、逆向きでは合わない', () => {
    const d = EXAMPLES.find((e) => e.id === 'blazar')!.route.dir, lights = lightsOf(blazar.first.map(([dom, timeNs, charge]) => ({ dom, timeNs, charge })), g)
    expect(fitAlong(lights, d).match).toBeGreaterThan(0.85); expect(fitAlong(lights, d.map((c) => -c) as V3).match).toBeLessThan(0.5)
  })
  // 正しさではなく、いまの光の計算を記録したもの。落ちたら npm run data:quiz で問題の番号を選び直してから、この値を直す
  it('光の計算が、問題の番号を選んだときから変わっていない', () => {
    const q = quizTrack(1), first = firstHits(simulatePhotons([{ type: 'muon', pos: q.start, dir: q.dir, timeNs: 0, energyGeV: q.energyGeV, lengthM: q.lengthM }], g, createRng(1, 1)).hits)
    expect([first.length, first.reduce((s, h) => s + h.charge, 0), Math.round(first.at(-1)!.timeNs)]).toEqual(QUIZ_MADE_WITH)
    // 粗く調べると解けるように見えるが、細かく調べると10°以上離れた向きのほうが合う問題。選ばれない
    expect(isSolvable(lightsOf(first, g), q.dir, 2500)).toBe(false); expect(QUIZ_SEEDS.schematic).not.toContain(1)
  }, 20_000)
  it('問題は、地球を抜けて下から来る', () => { for (let s = 0; s < 50; s++) { const { dir } = quizTrack(s); expect(dir[2]).toBeGreaterThan(0.05); expect(Math.hypot(...dir)).toBeCloseTo(1, 10) } })
})
const QUIZ_MADE_WITH = [40, 59, 3512]
describe('再生の終わり', () => {
  it('遅れて1個だけ光ったセンサーも含む', () => expect(playbackEndNs([...Array.from({ length: 54 }, (_, k) => ({ timeNs: k * 35 })), { timeNs: 2564 }])).toBe(2564))
  it('色の幅は、とても遅れた数個に引き延ばされない', () => {
    const most = Array.from({ length: 99 }, (_, k) => ({ timeNs: k * 20 }))
    expect(colourEndNs([...most, { timeNs: 7000 }])).toBeLessThan(2500); expect(playbackEndNs([...most, { timeNs: 7000 }])).toBe(7000); expect(colourEndNs(most)).toBeLessThanOrEqual(playbackEndNs(most))
  })
  it('短い事象と、光がない事象でも0.6 μsは見せる', () => { expect(playbackEndNs([{ timeNs: 90 }])).toBe(600); expect(playbackEndNs([])).toBe(600) })
})
