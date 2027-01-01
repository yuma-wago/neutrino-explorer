/** 光子計算が既知の目安に合うかを確かめる。node scripts/check-photons.ts */
import { readFileSync } from 'node:fs'
import { simulatePhotons, type Emitter, type V3 } from '../src/detector/photons.ts'
import { createRng } from '../src/physics/random.ts'
import { schematicGeometry, type Geometry } from '../src/detector/geometry.ts'
let g: Geometry
try { const j = JSON.parse(readFileSync('public/data/local/ic86.json', 'utf8')); g = { ...j, positions: Float32Array.from(j.positions), efficiency: Float32Array.from(j.efficiency) } } catch { g = schematicGeometry() }
const up: V3 = [0, 0, 1]
const run = (name: string, make: (r: () => number) => Emitter[]) => {
  const t = performance.now(), doms: number[] = [], strs: number[] = [], pes: number[] = []
  for (let s = 0; s < 20; s++) {
    const rng = createRng(s + 1), { hits } = simulatePhotons(make(rng), g, rng)
    const d = new Set(hits.map((h) => h.dom)); doms.push(d.size); strs.push(new Set([...d].map((x) => Math.floor(x / 60))).size); pes.push(hits.length)
  }
  const med = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1]
  console.log(name.padEnd(34), 'DOM', med(doms), ' ストリング', med(strs), ' 光電子', med(pes), ' ', ((performance.now() - t) / 20).toFixed(0), 'ms/件')
}
// DeepCore: 半径60 m以内、深さ2150〜2400 m。外側: 標準ストリングの間
const dc = (r: () => number): V3 => [46 + 60 * (r() - 0.5) * 2, -35 + 60 * (r() - 0.5) * 2, -230 - 200 * r()]
const outer = (r: () => number): V3 => [-250 + 60 * r(), 250 + 60 * r(), -230 - 200 * r()]
const mu = (e: number) => (p: (r: () => number) => V3) => (r: () => number): Emitter[] => [{ type: 'muon', pos: p(r), dir: up, timeNs: 0, energyGeV: e, lengthM: e * 4.5 }]
const cc = (p: (r: () => number) => V3) => (r: () => number): Emitter[] => { const pos = p(r); return [{ type: 'muon', pos, dir: up, timeNs: 0, energyGeV: 14, lengthM: 63 }, { type: 'hadronic', pos, dir: up, timeNs: 0, energyGeV: 11 }] }
run('10 GeV ミュー粒子 DeepCore', mu(10)(dc)); run('25 GeV νμ CC DeepCore', cc(dc)); run('25 GeV νμ CC 外側', cc(outer))
