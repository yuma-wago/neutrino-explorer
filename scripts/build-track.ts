/**
 * 約40億光年先の銀河の例。IceCube-170922A と同じ方向から来たミュー粒子を模擬する。
 * 光子が約1千万個になり、その場では計算できないため、先に計算して保存する。
 * node --experimental-strip-types scripts/build-track.ts
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { simulatePhotons, type Emitter, type V3 } from '../src/detector/photons.ts'
import { createRng } from '../src/physics/random.ts'
import { schematicGeometry, type Geometry } from '../src/detector/geometry.ts'
import { firstHits } from '../src/detector/events.ts'
import { stochasticTrack } from '../src/physics/muonLoss.ts'
import { EXAMPLES, IC170922A } from '../src/detector/examples.ts'

type Row = [number, number, number]
/** 分け方と乱数の系列は固定する。PCのコア数が違っても同じ結果になる */
const CHUNKS = 64
if (!isMainThread) {
  const { emitters, geometry, chunks } = workerData as { emitters: Emitter[]; geometry: Geometry; chunks: number[] }
  for (const k of chunks) {
    const r = simulatePhotons(emitters.filter((_, i) => i % CHUNKS === k), geometry, createRng(170922, k + 1))
    parentPort!.postMessage({ k, photons: r.photons, first: firstHits(r.hits).map((h): Row => [h.dom, h.timeNs, h.charge]) })
  }
} else {
  // 検出器に入るときのエネルギー。仮定の値。通る位置も仮定。
  const muonGeV = 90e3, lengthM = 1240, dir = EXAMPLES.find((e) => e.id === 'blazar')!.route.dir
  const closest: V3 = [40, -30, -300], start = closest.map((c, i) => c - (dir[i] * lengthM) / 2) as V3
  // 失うエネルギーは毎回ばらつく。500通りのうち、公表値に最も近いものを使う。
  const make = (seed: number) => stochasticTrack({ pos: start, dir, lengthM, energyGeV: muonGeV }, createRng(seed))
  const miss = (seed: number) => Math.abs(make(seed).lostGeV - IC170922A.depositedGeV)
  const best = Array.from({ length: 500 }, (_, i) => i + 1).reduce((a, b) => (miss(b) < miss(a) ? b : a))
  const track = make(best)
  const local = 'public/data/local/ic86.json', targets: [Geometry, string][] = [[schematicGeometry(), 'public/data/blazar.json']]
  if (existsSync(local)) { const j = JSON.parse(readFileSync(local, 'utf8')); targets.push([{ ...j, positions: Float32Array.from(j.positions), efficiency: Float32Array.from(j.efficiency) }, 'public/data/local/blazar.json']) }
  const n = Math.min(12, Math.max(1, availableParallelism() - 4))
  for (const [geometry, file] of targets) {
    const parts = await Promise.all(Array.from({ length: n }, (_, k) => new Promise<{ k: number; photons: number; first: Row[] }[]>((ok, no) => {
      const got: { k: number; photons: number; first: Row[] }[] = []
      const w = new Worker(new URL(import.meta.url), { workerData: { geometry, emitters: track.emitters, chunks: Array.from({ length: CHUNKS }, (_, i) => i).filter((i) => i % n === k) } })
      w.on('message', (m) => got.push(m)); w.once('error', no); w.once('exit', () => ok(got))
    }))).then((x) => x.flat().sort((a, b) => a.k - b.k))
    if (parts.length !== CHUNKS) throw new Error('計算が途中で終わりました')
    const all = new Map<number, Row>()
    for (const [dom, t, q] of parts.flatMap((p) => p.first)) { const h = all.get(dom); if (h) { h[1] = Math.min(h[1], t); h[2] += q } else all.set(dom, [dom, t, q]) }
    const rows = [...all.values()].sort((a, b) => a[1] - b[1]), t0 = rows[0][1]
    mkdirSync('public/data/local', { recursive: true })
    writeFileSync(file, JSON.stringify({
      kind: 'simulated', geometry: geometry.kind, seed: best, chunks: CHUNKS, muonGeV, lostGeV: Math.round(track.lostGeV), photons: parts.reduce((s, p) => s + p.photons, 0),
      start: start.map((x) => Math.round(x)), dir, lengthM, startNs: Math.round(-t0), first: rows.map(([d, t, q]) => [d, Math.round(t - t0), q]),
    }))
    console.log(file, { doms: rows.length, lostGeV: Math.round(track.lostGeV), bursts: track.bursts.length, spanNs: Math.round(rows.at(-1)![1] - t0), pe: rows.reduce((s, r) => s + r[2], 0) })
  }
}
