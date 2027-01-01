import { simulatePhotons, type Emitter } from './photons.ts'
import type { Geometry } from './geometry.ts'
import { createRng } from '../physics/random.ts'
let geometry: Geometry | null = null
export type SimRequest = { geometry: Geometry } | { id: number; emitters: Emitter[]; seed: number; clarity: number }
self.onmessage = (e: MessageEvent<SimRequest>) => {
  const m = e.data
  if ('geometry' in m) { geometry = m.geometry; return }
  const r = simulatePhotons(m.emitters, geometry!, createRng(m.seed, 1), m.clarity)
  self.postMessage({ id: m.id, ...r })
}
