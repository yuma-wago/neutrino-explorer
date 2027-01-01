import { describe, expect, it } from 'vitest'
import { directionFromAngles, directionFromPlace, directionFromSky, earthPathKm, entryPlace, formatPlace, siderealDeg } from '../src/physics/origin.ts'
import { EXAMPLES, GLASHOW, IC170922A } from '../src/detector/examples.ts'
import { muonSurfaceEnergyGeV, PDG_10TEV, stochasticTrack } from '../src/physics/muonLoss.ts'
import { muonRangeM } from '../src/physics/interaction.ts'
import { probabilities } from '../src/physics/oscillation.ts'
import { createRng } from '../src/physics/random.ts'
const deg = (r: number) => (r * 180) / Math.PI

describe('来た方向', () => {
  it('北極点からは真上へ進み、地球の直径を通る', () => {
    const d = directionFromPlace(90, 0)
    expect(d[2]).toBeCloseTo(1, 12); expect(earthPathKm(d)).toBeCloseTo(12742, 6)
  })
  it('赤道・経度0°からは、経度180°の側へ45°で上がる（y は経度0°の向き）', () => {
    const d = directionFromPlace(0, 0)
    expect(d[0]).toBeCloseTo(0, 12); expect(d[1]).toBeCloseTo(-Math.SQRT1_2, 12); expect(d[2]).toBeCloseTo(Math.SQRT1_2, 12)
  })
  it('東経90°からは −x へ進む（x は東経90°の向き）', () => expect(directionFromPlace(0, 90)[0]).toBeCloseTo(-Math.SQRT1_2, 12))
  it.each([[35.7, 139.7], [-33.9, 151.2], [51, -0.1], [-60, -70]])('場所 → 向き → 場所 (%s, %s)', (lat, lon) => {
    const p = entryPlace(directionFromPlace(lat, lon))!
    expect(p.lat).toBeCloseTo(lat, 8); expect(p.lon).toBeCloseTo(lon, 8)
  })
  it('角度から作った向きと場所が対応する', () => {
    const d = directionFromPlace(35.7, 139.7), e = directionFromAngles(-d[2], 139.7)
    d.forEach((x, i) => expect(e[i]).toBeCloseTo(x, 10))
  })
  it('上から来たものに、地球の入口はない', () => expect(entryPlace([0, 0, -1])).toBeNull())
  it('場所の書き方', () => { expect(formatPlace(35.7, 139.7)).toBe('北緯36°・東経140°'); expect(formatPlace(-34, -58)).toBe('南緯34°・西経58°') })
  // 米海軍天文台の近似式の例: 2000年1月1日12時(UT)で 280.46°
  it('恒星時', () => expect(siderealDeg(Date.UTC(2000, 0, 1, 12))).toBeCloseTo(280.4606, 3))
  it('IC-170922A は地平線の下5.7°から来た（論文の値）', () => expect(deg(Math.asin(directionFromSky(IC170922A.ra, IC170922A.dec, IC170922A.utcMs)[2]))).toBeCloseTo(5.72, 6))
  it('約6 PeVの事象は、地平線より上の空から来た', () => expect(deg(Math.asin(-directionFromSky(GLASHOW.ra, GLASHOW.dec, GLASHOW.utcMs)[2]))).toBeCloseTo(15.9, 6))
})
describe('例の条件', () => {
  it.each(EXAMPLES.filter((e) => e.route.kind === 'neutrino'))('$title: 見せる反応の種類は、いちばん起こりやすい種類と同じ', (e) => {
    const p = probabilities({ energyGeV: e.route.energyGeV, from: e.route.flavor, path: { cosZenith: -e.route.dir[2] } })
    const channel = ['nue-cc', 'numu-cc', 'nutau-cc'][p.indexOf(Math.max(...p))]
    expect(e.run).toMatchObject({ channel }); expect(Math.max(...p)).toBeGreaterThan(0.85)
  })
})
describe('高エネルギーのミュー粒子', () => {
  it('失うエネルギーの平均が、PDGの表の係数に合う', () => {
    const rng = createRng(5), E = 1e5, L = 20, n = 4000
    let sum = 0
    for (let i = 0; i < n; i++) sum += stochasticTrack({ pos: [0, 0, 0], dir: [0, 0, 1], lengthM: L, energyGeV: E }, rng).lostGeV
    const b = PDG_10TEV.brems + PDG_10TEV.pair + PDG_10TEV.photonuclear, expected = (b * E + PDG_10TEV.ionisation) * 91.7 * L
    expect(sum / n / expected).toBeGreaterThan(0.93); expect(sum / n / expected).toBeLessThan(1.07)
  })
  it('地表で必要なエネルギーは、到達距離の式と矛盾しない', () => expect(muonRangeM(muonSurfaceEnergyGeV(200, 1448))).toBeCloseTo(1448 + muonRangeM(200), 6))
})
