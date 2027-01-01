import { create } from 'zustand'
import type { EventData } from '../detector/events.ts'
import type { Route } from '../detector/examples.ts'
import type { Probs } from '../physics/oscillation.ts'
import { parseHash } from './url.ts'

export type Screen = 'purpose' | 'journey' | 'ice'
export type State = {
  screen: Screen
  energyGeV: number
  cosZenith: number
  anti: boolean
  /** 振動の画面で追うニュートリノの生まれ。air は大気、space は宇宙 */
  origin: 'air' | 'space'
  /** 経路上の位置。0が入口、1が検出器 */
  progress: number
  splitArrows: boolean
  explainId: string | null
  /** 説明を左に出すか。説明している物を隠さないため */
  explainLeft: boolean
  event: EventData | null
  selectedDom: number | null
  /** 氷の画面で選んでいる例。URLにも入る */
  exampleId: string | null
  /** 振動の画面から氷の画面へ渡す、着いたときの確率。受け取ったら null に戻す */
  handoff: Probs | null
  /** 氷の画面にいま出ている粒子。説明文の「いまの条件」に使う */
  scene: { route: Route; muonGeV?: number } | null
  /** 方向当て。guess は予想の途中で、正解につながるものを画面に出さない。answer は答え合わせの後 */
  aim: 'guess' | 'answer' | null
  set: (patch: Partial<Omit<State, 'set'>>) => void
}
export const useApp = create<State>()((set) => ({
  screen: 'purpose', energyGeV: 25, cosZenith: -1, anti: false, origin: 'air', progress: 0, splitArrows: false,
  explainId: null, explainLeft: false, event: null, selectedDom: null, exampleId: null, handoff: null, scene: null, aim: null,
  ...parseHash(globalThis.location?.hash ?? ''),
  set: (patch) => set(patch),
}))
