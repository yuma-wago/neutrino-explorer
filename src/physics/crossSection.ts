/**
 * ニュートリノと核子（陽子・中性子）1個あたりの反応断面積 [pb]（1 pb = 10⁻³⁶ cm²）。
 * 50 GeV以上: Cooper-Sarkar, Mertsch, Sarkar (2011) arXiv:1106.3723 表I・II。
 * 30 GeV以下: 測定値 σ_CC/E = 0.677 (ν), 0.334 (ν̄) ×10⁻³⁸ cm²/GeV (PDG) に比例させる。5 GeV未満では精度が落ちる。
 * 電子との共鳴反応（反電子ニュートリノ、約6.3 PeV）は含まない。
 */
import { columnDepth, pathSegments } from './earth.ts'
export const AVOGADRO = 6.02214076e23
const E = [50, 100, 200, 500, 1e3, 2e3, 5e3, 1e4, 2e4, 5e4, 1e5, 2e5, 5e5, 1e6, 2e6, 5e6, 1e7, 2e7]
const TABLE = {
  nu: { cc: [0.32, 0.65, 1.3, 3.2, 6.2, 12, 27, 47, 77, 140, 210, 310, 490, 690, 950, 1400, 1900, 2600], nc: [0.1, 0.2, 0.41, 1, 2, 3.8, 8.6, 15, 26, 49, 75, 110, 180, 260, 360, 540, 730, 980], low: 6.77e-3, ratio: 0.31 },
  anti: { cc: [0.15, 0.33, 0.69, 1.8, 3.6, 7, 17, 31, 55, 110, 180, 270, 460, 660, 920, 1400, 1900, 2500], nc: [0.05, 0.12, 0.24, 0.61, 1.2, 2.4, 5.8, 11, 19, 39, 64, 99, 170, 240, 350, 530, 730, 980], low: 3.34e-3, ratio: 0.38 },
}
const loglog = (xs: number[], ys: number[], x: number) => {
  let i = 1
  while (i < xs.length - 1 && xs[i] < x) i++
  const f = Math.log(x / xs[i - 1]) / Math.log(xs[i] / xs[i - 1])
  return ys[i - 1] * (ys[i] / ys[i - 1]) ** f
}
export function crossSectionPb(energyGeV: number, anti = false): { cc: number; nc: number; total: number } {
  if (!(energyGeV > 0) || energyGeV > 2e7) throw new RangeError('断面積の表の範囲外です')
  const t = anti ? TABLE.anti : TABLE.nu, low = t.low * Math.min(energyGeV, 30)
  const cc = energyGeV <= 30 ? low : loglog([30, ...E], [low, ...t.cc], energyGeV)
  const nc = energyGeV <= 30 ? low * t.ratio : loglog([30, ...E], [low * t.ratio, ...t.nc], energyGeV)
  return { cc, nc, total: cc + nc }
}
const perGram = (e: number, anti: boolean) => crossSectionPb(e, anti).total * 1e-36 * AVOGADRO
/** 地球で一度も反応せずに検出器へ届く割合。エネルギーを失って生き残る分は含めない。 */
export const earthTransmission = (e: number, cosZenith: number, anti = false): number => Math.exp(-perGram(e, anti) * columnDepth(cosZenith))
/** 経路の途中までの、反応せずに進む割合 */
export function transmissionUpTo(e: number, cosZenith: number, km: number, anti = false): number {
  let x = 0
  for (const s of pathSegments(cosZenith)) { const l = Math.min(s.lengthKm, km - s.fromKm); if (l <= 0) break; x += s.density * l * 1e5 }
  return Math.exp(-perGram(e, anti) * x)
}
/** 長さ lengthM の氷の中で反応する確率 */
export const interactionProbability = (e: number, lengthM: number, anti = false): number => -Math.expm1(-perGram(e, anti) * 0.917 * lengthM * 100)
