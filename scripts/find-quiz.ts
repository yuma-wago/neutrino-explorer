/**
 * 方向当てで、光だけから向きが決まる問題の番号を探す。結果を src/detector/quiz.ts の QUIZ_SEEDS に写す。
 * node --experimental-strip-types scripts/find-quiz.ts schematic|measured [調べる数]
 */
import { readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { lightsOf } from '../src/detector/direction.ts'
import { firstHits } from '../src/detector/events.ts'
import { schematicGeometry, type Geometry } from '../src/detector/geometry.ts'
import { simulatePhotons } from '../src/detector/photons.ts'
import { isSolvable, quizTrack } from '../src/detector/quiz.ts'
import { createRng } from '../src/physics/random.ts'

if (!isMainThread) {
  const { geometry, seeds } = workerData as { geometry: Geometry; seeds: number[] }
  for (const s of seeds) {
    const q = quizTrack(s)
    // 乱数の系列1は、画面の計算（simulate.worker.ts）と同じ
    const { hits } = simulatePhotons([{ type: 'muon', pos: q.start, dir: q.dir, timeNs: 0, energyGeV: q.energyGeV, lengthM: q.lengthM }], geometry, createRng(s, 1))
    if (isSolvable(lightsOf(firstHits(hits), geometry), q.dir, 2500)) parentPort!.postMessage(s)
  }
} else {
  const kind = process.argv[2] === 'measured' ? 'measured' : 'schematic', count = Number(process.argv[3] ?? 60), n = Math.min(8, Math.max(1, availableParallelism() - 4))
  let geometry = schematicGeometry()
  if (kind === 'measured') { const j = JSON.parse(readFileSync('public/data/local/ic86.json', 'utf8')); geometry = { ...j, kind, positions: Float32Array.from(j.positions), efficiency: Float32Array.from(j.efficiency) } }
  const found = (await Promise.all(Array.from({ length: n }, (_, k) => new Promise<number[]>((ok, no) => {
    const got: number[] = [], w = new Worker(new URL(import.meta.url), { workerData: { geometry, seeds: Array.from({ length: count }, (_, i) => i + 1).filter((i) => i % n === k) } })
    w.on('message', (s: number) => got.push(s)); w.once('error', no); w.once('exit', () => ok(got))
  })))).flat().sort((a, b) => a - b)
  console.log(`${kind}: ${count}問のうち${found.length}問\n[${found.join(', ')}]`)
}
