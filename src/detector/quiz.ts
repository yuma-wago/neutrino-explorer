/** 方向当ての、向きを伏せた問題。 */
import { angleDeg, fitAlong, type Light } from './direction.ts'
import type { Geometry } from './geometry.ts'
import { muonRangeM } from '../physics/interaction.ts'
import { createRng } from '../physics/random.ts'
import type { V3 } from '../physics/types.ts'

/** 地球を抜けて下から来て、装置の中ほどを貫く200 GeVのミュー粒子 */
export function quizTrack(seed: number): { start: V3; dir: V3; lengthM: number; energyGeV: number } {
  const rng = createRng(seed, 7), energyGeV = 200, lengthM = muonRangeM(energyGeV)
  const up = 0.1 + 0.85 * rng(), turn = 2 * Math.PI * rng(), flat = Math.sqrt(1 - up * up), dir: V3 = [flat * Math.cos(turn), flat * Math.sin(turn), up]
  const middle = [0, 0, -150].map((c) => c + (rng() - 0.5) * 200)
  return { start: middle.map((c, k) => c - (dir[k] * lengthM) / 2) as V3, dir, lengthM, energyGeV }
}
/** 空全体をほぼ等しい間隔で見る向き。160個で約15°、2,500個で約4° */
const sky = (n: number) => Array.from({ length: n }, (_, k): V3 => { const z = 1 - (2 * k + 1) / n, p = k * Math.PI * (3 - Math.sqrt(5)), s = Math.sqrt(1 - z * z); return [s * Math.cos(p), s * Math.sin(p), z] })
/**
 * 光だけで向きが決まる問題か。正解が、20°以上離れた向きよりはっきり合い、10°以上離れたどの向きにも負けないこと。
 * fine は細かく調べる向きの数。番号を選ぶときは多くする
 */
export function isSolvable(lights: readonly Light[], dir: V3, fine = 160): boolean {
  if (lights.length < 30) return false
  const goal = fitAlong(lights, dir).match, beaten = (n: number, apart: number, margin: number) => sky(n).every((d) => angleDeg(d, dir) < apart || fitAlong(lights, d).match < goal - margin)
  return beaten(160, 20, 0.05) && beaten(fine, 10, 0)
}
/** 解けると確かめた問題の番号。探すと1問に何秒もかかるので、scripts/find-quiz.ts で先に選ぶ。光の計算を変えたら作り直す */
export const QUIZ_SEEDS: Record<Geometry['kind'], readonly number[]> = {
  schematic: [2, 3, 4, 6, 7, 8, 9, 11, 14, 15, 19, 23, 29, 36, 37, 38, 40, 41, 43, 47],
  measured: [1, 2, 8, 9, 29, 36, 37, 38, 39, 40, 54, 57, 61, 62, 63, 65, 66, 73, 75, 76, 78, 79, 89],
}
