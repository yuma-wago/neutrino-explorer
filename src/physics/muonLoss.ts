/**
 * 高エネルギーのミュー粒子が氷の中で失うエネルギー。
 * 係数はPDGの表（水の氷、10 TeV）の各列をエネルギーで割ったもの [cm²/g]。
 * 制動放射と光核反応は1回ごとに抽選し、細かく続く対生成は平均で扱う。
 * 1回に失う割合 v の分布は簡単な形で近似し、平均の損失だけを表に合わせている。
 */
import { C_M_PER_NS, type Emitter, type V3 } from './types.ts'
import { MUON_LOSS } from './interaction.ts'
import type { Rng } from './random.ts'

export const PDG_10TEV = { brems: 1.177e-6, pair: 1.658e-6, photonuclear: 0.4773e-6, ionisation: 3.332e-3 }
const RHO = 0.917, C = C_M_PER_NS, V_MIN = 1e-3
/** 1 mあたりの起きる回数。dN/dv = N·f(v)/v、f は brems: 1−v+0.75v²、光核反応: 1−v */
const KINDS = [
  { type: 'em', n: (PDG_10TEV.brems * RHO * 100) / (0.5 + 0.25), f: (v: number) => 1 - v + 0.75 * v * v },
  { type: 'hadronic', n: (PDG_10TEV.photonuclear * RHO * 100) / 0.5, f: (v: number) => 1 - v },
] as const

/** 氷の中の道すじに沿って光の出どころを作る。戻り値の lostGeV は区間内で失った合計。 */
export function stochasticTrack(o: { pos: V3; dir: V3; lengthM: number; energyGeV: number }, rng: Rng): { emitters: Emitter[]; lostGeV: number; bursts: { atM: number; energyGeV: number }[] } {
  const emitters: Emitter[] = [], bursts: { atM: number; energyGeV: number }[] = [], step = 2
  let E = o.energyGeV
  for (let s = 0; s < o.lengthM && E > 10; s += step) {
    const at = s + step / 2, pos = o.pos.map((p, i) => p + at * o.dir[i]) as V3, timeNs = at / C
    emitters.push({ type: 'muon', pos: o.pos.map((p, i) => p + s * o.dir[i]) as V3, dir: o.dir, timeNs: s / C, energyGeV: E, lengthM: step })
    const pair = PDG_10TEV.pair * RHO * 100 * E * step
    emitters.push({ type: 'em', pos, dir: o.dir, timeNs, energyGeV: pair })
    let lost = pair + PDG_10TEV.ionisation * RHO * 100 * step
    for (const k of KINDS) {
      // 区間は短く、2回以上起きる確率は無視できる
      if (rng() >= k.n * step * Math.log(1 / V_MIN)) continue
      const v = V_MIN ** rng()
      if (rng() >= k.f(v)) continue
      const e = v * E
      emitters.push({ type: k.type, pos, dir: o.dir, timeNs, energyGeV: e }); lost += e
      if (e > 100) bursts.push({ atM: at, energyGeV: e })
    }
    E = Math.max(0, E - lost)
  }
  return { emitters, lostGeV: o.energyGeV - E, bursts }
}
/** 深さ depthM で energyGeV を残すために、地表で必要だった平均のエネルギー */
export const muonSurfaceEnergyGeV = (energyGeV: number, depthM: number): number => {
  const r = MUON_LOSS.a / MUON_LOSS.b
  return (energyGeV + r) * Math.exp(MUON_LOSS.b * depthM * MUON_LOSS.iceDensity) - r
}
