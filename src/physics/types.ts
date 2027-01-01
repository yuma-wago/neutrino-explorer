/** 物理の部品が共有する型と定数。ここと src/physics は、特定の検出器や画面に依存しない。 */
export type V3 = [number, number, number]
/** 光の速さ [m/ns] */
export const C_M_PER_NS = 0.299792458
/** 光の出どころになる粒子 */
export type Emitter =
  | { type: 'muon'; pos: V3; dir: V3; timeNs: number; energyGeV: number; lengthM: number }
  | { type: 'em' | 'hadronic'; pos: V3; dir: V3; timeNs: number; energyGeV: number }
