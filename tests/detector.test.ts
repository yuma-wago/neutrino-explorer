/** 検出器の計算が物理として正しい向きと大きさかを確かめる。ここが壊れると、もっともらしい間違った絵になる。 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { angularSensitivity, cascadeTrackLength, simulatePhotons } from '../src/detector/photons.ts'
import { depthOf, domIndex, isDeepCore, ORIGIN_DEPTH_M, schematicGeometry } from '../src/detector/geometry.ts'
import { firstHits } from '../src/detector/events.ts'
import { interact, type Channel } from '../src/physics/interaction.ts'
import { createRng } from '../src/physics/random.ts'
import type { Emitter, V3 } from '../src/physics/types.ts'
import { timeline } from '../src/state/timeline.ts'
import blazar from '../public/data/blazar.json'
import { EXAMPLES, IC170922A } from '../src/detector/examples.ts'

const g = schematicGeometry()
const em = (pos: V3, dir: V3 = [0, 0, 1], energyGeV = 20): Emitter[] => [{ type: 'em', pos, dir, timeNs: 0, energyGeV }]
const lightOf = (e: Emitter[], n = 4) => { let s = 0; for (let k = 0; k < n; k++) s += simulatePhotons(e, g, createRng(k)).hits.length; return s / n }

describe('センサーと氷', () => {
  it('同じセンサーの光は、最も早い時刻と合計の量にまとめる', () =>
    expect(firstHits([{ dom: 7, timeNs: 30 }, { dom: 2, timeNs: 20 }, { dom: 7, timeNs: 10 }, { dom: 7, timeNs: 50 }])).toEqual([{ dom: 7, timeNs: 10, charge: 3 }, { dom: 2, timeNs: 20, charge: 1 }]))
  it('センサーは下向き。上へ進む光をよく捉える', () => {
    expect(angularSensitivity(0.7)).toBeGreaterThan(5 * angularSensitivity(-0.7))
    const s = domIndex(20, 40) * 3, at = (dz: number): V3 => [g.positions[s] + 12, g.positions[s + 1], g.positions[s + 2] + dz]
    expect(lightOf(em(at(-25), [0, 0, 1]))).toBeGreaterThan(1.5 * lightOf(em(at(25), [0, 0, -1])))
  }, 20_000)
  it('塵の層（深さ2,050 m）では、透明な深さ（2,350 m）よりずっと光が届かない', () => {
    const p = (depth: number): V3 => [60, 0, ORIGIN_DEPTH_M - depth]
    // 標準ストリングは深さによらず17 m間隔なので、DeepCoreを除いて比べる
    const standard = (depth: number) => { let n = 0; for (let k = 0; k < 4; k++) n += simulatePhotons(em(p(depth), [0, 0, 1], 40), g, createRng(k)).hits.filter((h) => !isDeepCore(h.dom)).length; return n }
    expect(standard(2350)).toBeGreaterThan(3 * standard(2050))
  }, 20_000)
  it('DeepCoreは79番から86番のストリング', () => { expect(isDeepCore(domIndex(78, 60))).toBe(false); expect(isDeepCore(domIndex(79, 1))).toBe(true) })
  it('深さは下へ行くほど増える', () => { expect(depthOf(g.positions[domIndex(1, 1) * 3 + 2])).toBeCloseTo(1450, 0); expect(depthOf(g.positions[domIndex(1, 60) * 3 + 2])).toBeCloseTo(2453, 0) })
  it('1 GeVの電子のシャワーは、約5.2 m分の飛跡と同じ光を出す', () => expect(cascadeTrackLength('em', 1)).toBeCloseTo(5.22, 1))
  // 論文の値との比較ではなく、いまの計算（ストリングのすぐ近くの1点での平均）から気づかずに変わることを防ぐ
  it('10 GeVのミュー粒子がDeepCoreで出す光の量が、記録した範囲にある', () => {
    const pe = lightOf([{ type: 'muon', pos: [0, 0, -330], dir: [0, 0, 1], timeNs: 0, energyGeV: 10, lengthM: 42 }], 12)
    expect(pe).toBeGreaterThan(PE_10GEV * 0.75); expect(pe).toBeLessThan(PE_10GEV * 1.25)
  }, 20_000)
})
const PE_10GEV = 199

describe('反応の向きとエネルギー', () => {
  it('ミュー粒子とハドロンの運動量を足すと、ニュートリノの運動量に戻る', () => {
    for (let s = 0; s < 40; s++) {
      const dir: V3 = [0.6, 0, 0.8], r = interact({ channel: 'numu-cc', energyGeV: 50, anti: false, dir, vertex: [0, 0, 0] }, createRng(s))
      const mu = r.emitters.find((e) => e.type === 'muon')!, had = r.emitters.find((e) => e.type === 'hadronic')!
      // 足りない分の運動量を、ハドロンの向きが受け持つ
      const rest = dir.map((d, i) => 50 * d - r.leptonGeV * mu.dir[i]), n = Math.hypot(...rest)
      rest.forEach((x, i) => expect(had.dir[i]).toBeCloseTo(x / n, 8))
    }
  })
  it('タウ粒子は、どの壊れ方でも光を出す', () => {
    const seen = new Set<string>()
    for (let s = 0; s < 80; s++) {
      const r = interact({ channel: 'nutau-cc', energyGeV: 50, anti: false, dir: [0, 0, 1], vertex: [0, 0, 0] }, createRng(s))
      expect(r.emitters.length).toBe(2); expect(r.emitters[1].energyGeV).toBeGreaterThan(0); seen.add(r.emitters[1].type)
    }
    expect([...seen].sort()).toEqual(['em', 'hadronic', 'muon'])
  })
  it('使える範囲の外では計算しない', () => {
    for (const energyGeV of [0.6, 4.9, 201, NaN]) expect(() => interact({ channel: 'numu-cc', energyGeV, anti: false, dir: [0, 0, 1], vertex: [0, 0, 0] }, createRng(1))).toThrow(RangeError)
  })
  it.each([['nutau-cc', 1.77693], ['numu-cc', 0.10566]] as [Channel, number][])('%s の粒子のエネルギーは、質量より小さくならない', (channel, mass) => {
    for (let s = 0; s < 400; s++) expect(interact({ channel, energyGeV: 5, anti: false, dir: [0, 0, 1], vertex: [0, 0, 0] }, createRng(s)).leptonGeV).toBeGreaterThanOrEqual(mass)
  })
})
describe('保存した銀河の例', () => {
  it('向きと失ったエネルギーが、例の条件と合う', () => {
    const d = EXAMPLES.find((e) => e.id === 'blazar')!.route.dir
    blazar.dir.forEach((x, i) => expect(x).toBeCloseTo(d[i], 10)); expect(Math.abs(blazar.lostGeV - IC170922A.depositedGeV) / IC170922A.depositedGeV).toBeLessThan(0.05)
  })
})
describe('再生の時計', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('標準の速さでは、事象全体を約6秒で再生する', () => {
    let now = 0, next: ((t: number) => void) | null = null
    vi.stubGlobal('performance', { now: () => now }); vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => { next = f; return 1 }); vi.stubGlobal('cancelAnimationFrame', () => {})
    timeline.load(3000); timeline.setRate(1); timeline.play()
    while (timeline.playing && now < 60_000) { now += 16; next!(now) }
    expect(now / 1000).toBeCloseTo(6, 1)
  })
})
