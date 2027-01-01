import { describe, expect, it } from 'vitest'
import { crossSectionPb, earthTransmission, interactionProbability, transmissionUpTo } from '../src/physics/crossSection.ts'
import { interact, muonRangeM, sampleInelasticity, type Channel } from '../src/physics/interaction.ts'
import { createRng } from '../src/physics/random.ts'
import { simulatePhotons, COS_CHERENKOV, N_GROUP, C_M_PER_NS } from '../src/detector/photons.ts'
import { DOM_COUNT, schematicGeometry, domIndex, domLabel } from '../src/detector/geometry.ts'
import { ICE_TABLE } from '../src/detector/iceTable.ts'
import { columnDepth } from '../src/physics/earth.ts'

describe('断面積と地球の透過（別に書いた計算の値と比較）', () => {
  it('直径の柱密度', () => expect(columnDepth(-1) / 1e10).toBeCloseTo(1.095, 2))
  it.each([[1e3, false, 0.947], [4e4, false, 0.341], [1e5, false, 0.153], [1e6, false, 0.002], [4e4, true, 0.437], [1e5, true, 0.2], [1e6, true, 0.0027]] as const)(
    '%d GeV 反粒子 %s の透過率', (e, anti, want) => expect(Math.abs(earthTransmission(e, -1, anti) - want)).toBeLessThan(0.002))
  it('1 kmの氷で反応する確率は100 TeVで約1.6×10⁻⁵', () => expect(interactionProbability(1e5, 1000) * 1e5).toBeCloseTo(1.57, 1))
  it('経路の終点では全体の透過率に一致する', () => expect(transmissionUpTo(1e5, -0.7, 1e9)).toBeCloseTo(earthTransmission(1e5, -0.7), 12))
  it('断面積はエネルギーとともに増える', () => { let last = 0; for (let e = 1; e < 1e7; e *= 1.3) { const s = crossSectionPb(e).total; expect(s).toBeGreaterThan(last); last = s } })
})
describe('反応', () => {
  it('ミュー粒子の到達距離', () => { expect(muonRangeM(25)).toBeCloseTo(103, 0); expect(muonRangeM(1000) / 1000).toBeCloseTo(2.6, 1) })
  it('ハドロンに渡る割合の平均は ν が約0.48、ν̄ が約0.34', () => {
    const rng = createRng(3), mean = (a: boolean) => { let s = 0; for (let i = 0; i < 40000; i++) s += sampleInelasticity(rng, a); return s / 40000 }
    expect(mean(false)).toBeCloseTo(0.484, 1); expect(Math.abs(mean(true) - 0.344)).toBeLessThan(0.01)
  })
  it('エネルギーを保存し、向きは単位ベクトル', () => {
    for (const channel of ['numu-cc', 'nue-cc', 'nutau-cc', 'nc'] as Channel[]) for (let s = 0; s < 50; s++) {
      const r = interact({ channel, energyGeV: 25, anti: false, dir: [0, 0, 1], vertex: [0, 0, 0] }, createRng(s))
      expect(r.leptonGeV + r.hadronGeV).toBeCloseTo(25, 10)
      for (const e of r.emitters) expect(Math.hypot(...e.dir)).toBeCloseTo(1, 10)
      expect(r.emitters.reduce((t, e) => t + e.energyGeV, 0)).toBeLessThanOrEqual(25 + 1e-9)
    }
  })
})
describe('検出器と光子', () => {
  const g = schematicGeometry()
  it('86本・5,160個で番号に重複がない', () => {
    expect(g.positions.length).toBe(DOM_COUNT * 3); expect(DOM_COUNT).toBe(5160)
    const seen = new Set<number>(); for (let s = 1; s <= 86; s++) for (let o = 1; o <= 60; o++) { const i = domIndex(s, o); seen.add(i); expect(domLabel(i)).toEqual({ string: s, om: o }) }
    expect(seen.size).toBe(5160)
  })
  it('氷の表は約10 m間隔で並ぶ', () => ICE_TABLE.slice(1).forEach((r, i) => expect(r[0] - ICE_TABLE[i][0]).toBeCloseTo(10, 0)))
  it('同じ種なら同じ結果、光は光速（群速度）より早く届かない', () => {
    const e = [{ type: 'em' as const, pos: [30, 0, -300] as [number, number, number], dir: [0, 0, 1] as [number, number, number], timeNs: 0, energyGeV: 20 }]
    const a = simulatePhotons(e, g, createRng(5)), b = simulatePhotons(e, g, createRng(5))
    expect(a).toEqual(b); expect(a.hits.length).toBeGreaterThan(10)
    for (const h of a.hits) {
      const d = Math.hypot(g.positions[h.dom * 3] - 30, g.positions[h.dom * 3 + 1], g.positions[h.dom * 3 + 2] + 300)
      expect(h.timeNs).toBeGreaterThan(((d - 3) * N_GROUP) / C_M_PER_NS - 10)
    }
  })
  it('光の角度は約41度', () => expect((Math.acos(COS_CHERENKOV) * 180) / Math.PI).toBeCloseTo(40.7, 0))
  it('光の量はエネルギーに比例し、濁った氷では減る', () => {
    const n = (e: number, c = 1) => { let s = 0; for (let k = 0; k < 4; k++) s += simulatePhotons([{ type: 'em', pos: [30, 0, -300], dir: [0, 0, 1], timeNs: 0, energyGeV: e }], g, createRng(k), c).hits.length; return s }
    const base = n(10), ratio = n(20) / base; expect(ratio).toBeGreaterThan(1.6); expect(ratio).toBeLessThan(2.6); expect(n(10, 0.4)).toBeLessThan(base * 0.8)
  }, 20_000)
})
