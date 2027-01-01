/** 説明文の「計算を見る」に渡す条件。つまみの値ではなく、いま画面に出ているものに合わせる。 */
import { formatEnergy } from '../components/format.ts'
import { chordLengthKm } from '../physics/earth.ts'
import type { Flavor } from '../physics/oscillation.ts'
import type { State } from '../state/store.ts'

export type Context = {
  /** ニュートリノのエネルギー。上空から来たミュー粒子など、ニュートリノでないときは null */
  energyGeV: number | null
  cosZenith: number; anti: boolean
  /** 1種類で生まれて地球を通る場合だけ持つ */
  from: Flavor | null
  /** 光を出したミュー粒子のエネルギー */
  muonGeV?: number
  /** どの条件の計算か */
  label: string
}
const name = (anti: boolean) => (anti ? '反ニュートリノ' : 'ニュートリノ')
export function explainContext(s: Pick<State, 'screen' | 'energyGeV' | 'cosZenith' | 'anti' | 'scene'>): Context {
  if (s.screen === 'ice' && s.scene) {
    const { route: r, muonGeV } = s.scene, cosZenith = -r.dir[2], e = formatEnergy(r.energyGeV)
    if (r.kind === 'muon') return { energyGeV: null, cosZenith, anti: false, from: null, muonGeV: r.energyGeV, label: `${r.from}から来た${e}のミュー粒子` }
    return { energyGeV: r.energyGeV, cosZenith, anti: r.anti, from: r.kind === 'neutrino' && cosZenith < 0 ? r.flavor ?? 1 : null, muonGeV, label: `${r.from}から来た${e}の${name(r.anti)}${r.estimated ? '（推定）' : ''}` }
  }
  if (s.screen === 'journey') {
    const cosZenith = Math.min(-0.05, s.cosZenith)
    return { energyGeV: s.energyGeV, cosZenith, anti: s.anti, from: 1, label: `地球の中を${Math.round(chordLengthKm(cosZenith)).toLocaleString()} km通る、${formatEnergy(s.energyGeV)}の${name(s.anti)}` }
  }
  return { energyGeV: 1e5, cosZenith: -1, anti: false, from: null, label: '例として、地球の中心を通る100 TeVのニュートリノ' }
}
