/** 方向当ての予想。検出器を回すたびに変わるのでReactの外に置き、3Dとグラフが同じ値を購読する。 */
import { fitAlong, type Fit, type Light } from '../detector/direction.ts'
import { directionFromAngles } from '../physics/origin.ts'
import type { V3 } from '../physics/types.ts'

/** zenithDeg は来た側の天頂角（0が真上、180が真下）、lon は来た側の経度 */
export type Guess = { zenithDeg: number; lon: number; dir: V3; fit: Fit; /** この予想に使った光。問題が替わった直後に、前の問題の表示が読まないよう確かめる */ lights: Light[] }
type From = 'camera' | 'other'
type Listener = (g: Guess, from: From) => void
const START = { zenithDeg: 90, lon: 0 }
const wrap = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180

function createAim() {
  const listeners = new Set<Listener>()
  let lights: Light[] = [], now: Guess | null = null, best: Guess | null = null
  const turn = (zenithDeg: number, lon: number, from: From = 'other') => {
    if (!lights.length) return
    const z = Math.max(0, Math.min(180, zenithDeg)), dir = directionFromAngles(Math.cos((z * Math.PI) / 180), lon)
    now = { zenithDeg: z, lon: wrap(lon), dir, fit: fitAlong(lights, dir), lights }
    if (!best || now.fit.match > best.fit.match) best = now
    listeners.forEach((f) => f(now!, from))
  }
  return {
    get lights() { return lights },
    get now() { return now },
    /** これまでに試した中で、時刻がいちばん合った向き */
    get best() { return best },
    load(next: Light[]) { lights = next; now = best = null; turn(START.zenithDeg, START.lon) },
    turn,
    subscribe(f: Listener) { listeners.add(f); if (now) f(now, 'other'); return () => { listeners.delete(f) } },
  }
}
export const aim = createAim()
