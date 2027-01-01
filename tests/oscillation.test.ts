import { describe, expect, it } from 'vitest'
import { abs2, probabilities, propagate, twoFlavorSurvival, NUFIT_70_NO, type Probs } from '../src/physics/oscillation.ts'
import { chordLengthKm, columnDepth } from '../src/physics/earth.ts'

const close = (got: Probs, want: Probs, tol: number) => got.forEach((g, i) => expect(Math.abs(g - want[i])).toBeLessThan(tol))

describe('2種類の近似', () => {
  it.each([[0, 25, 1], [500, 25, 0.99615065], [12742, 25, 0.00012829], [12742, 50, 0.4943367], [6371, 25, 0.4943367], [12742, 12.6, 0.99999395]])(
    '%d km, %d GeV', (l, e, want) => expect(Math.abs(twoFlavorSurvival(l, e) - want)).toBeLessThan(1e-7))
})

// 期待値は、この実装とは別に書いたPythonの計算（docs/physics.md）による
describe('3種類の振動: 真空', () => {
  it.each([
    [12742, 25, false, [0.04970017, 0.0038107, 0.94648913]], [12742, 25, true, [0.03640349, 0.0038107, 0.95978582]],
    [12742, 5, false, [0.10010982, 0.0045582, 0.89533198]], [6371, 25, false, [0.02083391, 0.49732439, 0.4818417]],
  ] as [number, number, boolean, Probs][])('%d km, %d GeV, 反粒子 %s', (km, e, anti, want) =>
    close(probabilities({ energyGeV: e, anti, path: { vacuumKm: km } }), want, 1e-7))
})
describe('3種類の振動: 地球', () => {
  it.each([
    [-1, 25, false, [0.00115822, 0.00225325, 0.99658854]], [-1, 25, true, [0.0022668, 0.00169899, 0.99603421]],
    [-0.5, 25, false, [0.0075042, 0.51672838, 0.47576743]], [-1, 5, false, [0.4550325, 0.15916484, 0.38580267]],
    [-1, 5, true, [0.00507361, 0.00274838, 0.99217801]], [-1, 3, false, [0.38391132, 0.14394012, 0.47214856]],
    [-0.8, 6, false, [0.49909054, 0.29222852, 0.20868094]], [-0.8, 6, true, [0.00555714, 0.23854838, 0.75589448]],
  ] as [number, number, boolean, Probs][])('cosθ=%d, %d GeV, 反粒子 %s', (cz, e, anti, want) => {
    close(probabilities({ energyGeV: e, anti, path: { cosZenith: cz, stepKm: 20 } }), want, 1e-5)
    close(probabilities({ energyGeV: e, anti, path: { cosZenith: cz } }), want, 1e-4)
  })
})
// 確立した外部プログラム NuFast-Earth (P. Denton, MIT) をこのPCで動かして得た値。PREMを300層に分割。
describe('外部プログラム NuFast-Earth との一致', () => {
  it.each([
    [-1, 25, false, [0.00115822, 0.00225325, 0.99658853]], [-1, 12.6, false, [0.05029184, 0.93974637, 0.00996178]],
    [-1, 5, false, [0.45503172, 0.1591637, 0.38580458]], [-0.8, 6, false, [0.4990934, 0.29221784, 0.20868875]],
    [-1, 5, true, [0.00507402, 0.00274839, 0.99217759]],
  ] as [number, number, boolean, Probs][])('cosθ=%d, %d GeV, 反粒子 %s', (cz, e, anti, want) =>
    close(probabilities({ energyGeV: e, anti, path: { cosZenith: cz, stepKm: 20 } }), want, 2e-5))
})
describe('性質', () => {
  it('確率の合計は常に1で、矢印を足した長さの2乗はミュー型の確率になる', () => {
    for (const e of [1, 3.3, 12.6, 25, 80, 1000]) for (const cz of [-1, -0.83, -0.4, -0.05])
      for (const s of propagate({ energyGeV: e, path: { cosZenith: cz } }, 7)) {
        expect(Math.abs(s.probs[0] + s.probs[1] + s.probs[2] - 1)).toBeLessThan(1e-9)
        for (const [arrows, p] of [[s.arrows, s.probs[1]], [s.arrowsTau, s.probs[2]]] as const)
          expect(Math.abs(abs2({ re: arrows.reduce((t, a) => t + a.re, 0), im: arrows.reduce((t, a) => t + a.im, 0) }) - p)).toBeLessThan(1e-10)
      }
  })
  it('混合をなくすと振動しない', () => {
    const none = { ...NUFIT_70_NO, sin2_12: 0, sin2_13: 0, sin2_23: 0 }
    expect(probabilities({ energyGeV: 25, params: none, path: { cosZenith: -1 } })[1]).toBeCloseTo(1, 10)
  })
  it('途中の点の数を変えても終点の値は変わらない', () => {
    const i = { energyGeV: 7, path: { cosZenith: -0.9 } }
    close(propagate(i, 300).at(-1)!.probs, propagate(i, 1).at(-1)!.probs, 1e-12)
  })
  it('範囲外の入力を拒否する', () => {
    for (const e of [0, -1, NaN, Infinity]) expect(() => probabilities({ energyGeV: e, path: { vacuumKm: 1 } })).toThrow(RangeError)
    expect(() => probabilities({ energyGeV: 1, path: { vacuumKm: -1 } })).toThrow(RangeError)
  })
  it('地球の直径の柱密度は約1.1×10¹⁰ g/cm²', () => {
    expect(chordLengthKm(-1)).toBe(12742)
    expect(columnDepth(-1)).toBeGreaterThan(1.08e10); expect(columnDepth(-1)).toBeLessThan(1.12e10)
  })
})

describe('ほかの経路と、差をなくした場合', () => {
  const rock = (km: number) => ({ segments: [{ fromKm: 0, lengthKm: km, density: 2.6, ye: 0.5 }] })
  // 期待値は、別に書いた行列の指数関数による計算
  it.each([[false, [0.0527992, 0.0061563, 0.9410445]], [true, [0.0326287, 0.0057062, 0.9616651]]] as const)('密度一定の岩盤 295 km、0.6 GeV、反粒子 %s', (anti, want) =>
    probabilities({ energyGeV: 0.6, anti, path: rock(295) }).forEach((p, i) => expect(Math.abs(p - want[i])).toBeLessThan(1e-6)))
  it('つながっていない区間や負の値は受け付けない', () => {
    const s = { fromKm: 0, lengthKm: 10, density: 2.6, ye: 0.5 }
    for (const segments of [[], [{ ...s, fromKm: 5 }], [{ ...s, density: -1 }], [s, { ...s, fromKm: 20 }]]) expect(() => probabilities({ energyGeV: 1, path: { segments } })).toThrow(RangeError)
  })
  it.each([['両方0', 0, 0], ['2と3が等しい', 2.5e-3, 2.5e-3], ['1と2が等しい', 0, 2.5e-3], ['ほぼ等しい', 2.5e-3, 2.5e-3 + 1e-15]])('質量の差 %s でも、確率の合計は1', (_, dm21, dm31) => {
    const params = { ...NUFIT_70_NO, dm21, dm31 }
    for (const path of [{ vacuumKm: 12742 }, { cosZenith: -1 }]) for (let energyGeV = 1; energyGeV < 100; energyGeV *= 1.17) {
      const p = probabilities({ energyGeV, params, path }); expect(p[0] + p[1] + p[2]).toBeCloseTo(1, 9)
      if (dm31 === 0) expect(p[1]).toBeCloseTo(1, 9)
    }
  })
})
