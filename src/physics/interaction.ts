/**
 * ニュートリノと氷の反応。5〜200 GeV の深非弾性散乱を対象にする。
 * 運動量とエネルギーの保存は、荷電レプトンの質量を無視する近似の中で厳密に扱う。クォークの分布（x と y の確率）は簡単な関数で近似する。
 */
import { C_M_PER_NS, type Emitter, type V3 } from './types.ts'
import { beta, type Rng } from './random.ts'

export type Channel = 'numu-cc' | 'nue-cc' | 'nutau-cc' | 'nc'
export const NUCLEON_GEV = 0.9389
/** この模型を使ってよいエネルギー [GeV]。これより低いと準弾性散乱などが主役になり、別の模型が要る */
export const REACTION_RANGE_GEV = [5, 200] as const
const LEPTON_MASS_GEV: Record<Channel, number> = { 'numu-cc': 0.10566, 'nue-cc': 0.000511, 'nutau-cc': 1.77693, nc: 0 }
/** 氷の中のミュー粒子のエネルギー損失 −dE/dX = a + bE。X は水1 m相当 [mwe] */
export const MUON_LOSS = { a: 0.259, b: 3.63e-4, iceDensity: 0.917 }
/** ミュー粒子の平均の到達距離 [m]（氷の中） */
export const muonRangeM = (e: number): number => Math.log(1 + (MUON_LOSS.b * e) / MUON_LOSS.a) / MUON_LOSS.b / MUON_LOSS.iceDensity

/** 反応でハドロンに渡る割合 y。dσ/dy ∝ 1 + r(1−y)²。反ニュートリノでは2つの項の重みが入れ替わる。 */
export function sampleInelasticity(rng: Rng, anti: boolean): number {
  const antiquark = 0.2, [flat, helicity] = anti ? [antiquark, 1] : [1, antiquark]
  for (;;) { const y = rng(); if (rng() * (flat + helicity) < flat + helicity * (1 - y) ** 2) return y }
}

const norm = (v: V3): V3 => { const n = Math.hypot(...v); return [v[0] / n, v[1] / n, v[2] / n] }
export function tilt(d: V3, cosT: number, phi: number): V3 {
  const a: V3 = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]
  const u = norm([d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]])
  const w: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
  const s = Math.sqrt(Math.max(0, 1 - cosT * cosT)), c = Math.cos(phi) * s, q = Math.sin(phi) * s
  return norm([0, 1, 2].map((i) => cosT * d[i] + c * u[i] + q * w[i]) as V3)
}

export type Interaction = { emitters: Emitter[]; tracks: { from: V3; to: V3; startNs: number }[]; y: number; leptonGeV: number; hadronGeV: number; angleDeg: number; note: string }

export function interact(o: { channel: Channel; energyGeV: number; anti: boolean; dir: V3; vertex: V3 }, rng: Rng): Interaction {
  const E = o.energyGeV
  if (!(E >= REACTION_RANGE_GEV[0] && E <= REACTION_RANGE_GEV[1])) throw new RangeError(`この反応の模型は${REACTION_RANGE_GEV.join('〜')} GeV用です`)
  let x = 0, y = 0, cosL = 2
  // 粒子のエネルギーが自分の質量より小さくなる組み合わせは起こらない
  while (cosL < -1 || cosL > 1 || y > 0.99 || E * (1 - y) < LEPTON_MASS_GEV[o.channel]) {
    y = sampleInelasticity(rng, o.anti)
    x = beta(rng, 1.5, 4)
    cosL = 1 - (NUCLEON_GEV * x * y) / (E * (1 - y)) // Q² = 2MExy = 2EE'(1−cosθ)
  }
  const lepton = E * (1 - y), hadron = E * y
  const dirL = tilt(o.dir, cosL, 2 * Math.PI * rng())
  const dirH = norm([0, 1, 2].map((i) => E * o.dir[i] - lepton * dirL[i]) as V3)
  const emitters: Emitter[] = [{ type: 'hadronic', pos: o.vertex, dir: dirH, timeNs: 0, energyGeV: hadron }]
  const tracks: Interaction['tracks'] = []
  let note = ''
  const muon = (e: number) => {
    const L = muonRangeM(e)
    emitters.push({ type: 'muon', pos: o.vertex, dir: dirL, timeNs: 0, energyGeV: e, lengthM: L })
    tracks.push({ from: o.vertex, to: [0, 1, 2].map((i) => o.vertex[i] + dirL[i] * L) as V3, startNs: 0 })
  }
  if (o.channel === 'numu-cc') { muon(lepton); note = `ミュー粒子 ${lepton.toFixed(1)} GeV が約${Math.round(muonRangeM(lepton))} m 走る` }
  if (o.channel === 'nue-cc') { emitters.push({ type: 'em', pos: o.vertex, dir: dirL, timeNs: 0, energyGeV: lepton }); note = `電子 ${lepton.toFixed(1)} GeV がすぐ粒子の群れになる` }
  if (o.channel === 'nutau-cc') {
    // タウ粒子はこのエネルギーでは約1 mmで崩壊する。割合は 電子17.8%、ミュー17.4%、残りはハドロン。
    const u = rng()
    if (u < 0.352) {
      let z = rng()
      while (rng() * (5 / 3) > 5 / 3 - 3 * z * z + (4 / 3) * z ** 3) z = rng()
      if (u < 0.178) { emitters.push({ type: 'em', pos: o.vertex, dir: dirL, timeNs: 0, energyGeV: lepton * z }); note = 'タウ粒子がすぐ崩壊し、電子が粒子の群れを作る' }
      else { muon(lepton * z); note = 'タウ粒子がすぐ崩壊し、ミュー粒子が走る（約17%の場合）' }
    } else {
      emitters.push({ type: 'hadronic', pos: o.vertex, dir: dirL, timeNs: 0, energyGeV: lepton * rng() })
      note = 'タウ粒子がすぐ崩壊し、粒子の群れになる。一部のエネルギーはニュートリノが持ち去る'
    }
  }
  if (o.channel === 'nc') note = `ニュートリノが ${lepton.toFixed(1)} GeV を持ったまま逃げ、残りだけが光る`
  return { emitters, tracks, y, leptonGeV: lepton, hadronGeV: hadron, angleDeg: (Math.acos(cosL) * 180) / Math.PI, note }
}
export const travelTimeNs = (m: number) => m / C_M_PER_NS
