import type { Hit, V3 } from './photons.ts'
import { EXAMPLES, type Route } from './examples.ts'
/** 事象の出どころ。observed には「正解」(truth) を持たせない。観測では分からないため。 */
export type EventData = {
  id: string; title: string; kind: 'observed' | 'simulated'; source: string
  /** DOMごとに最初の光の時刻[ns]と、光の量[光電子] */
  first: { dom: number; timeNs: number; charge: number }[]
  endNs: number
  /** 色の幅の終わり。なければ endNs と同じ */
  colourNs?: number
  view: 'all' | 'deepcore' | 'outer'
  truth?: { summary: string; vertex: V3; neutrinoDir: V3; tracks: { from: V3; to: V3; startNs: number }[]; energyGeV: number; muonGeV?: number; outside?: boolean }
  /** なぜこの種類の反応を見せるか */
  note?: string
  inactive?: number[]; saturated?: number[]
  photons?: number
  /** どこから来たか。観測では推定、模擬では設定した値 */
  route?: Route
  /** 例から選んだ場合の識別名 */
  exampleId?: string
  /** 光の量の重心 [m]。観測の事象で、推定した方向の線を引く先に使う */
  centre?: V3
}
export function firstHits(hits: readonly Hit[]) {
  const m = new Map<number, { dom: number; timeNs: number; charge: number }>()
  for (const h of hits) {
    const x = m.get(h.dom)
    if (x) { x.charge++; x.timeNs = Math.min(x.timeNs, h.timeNs) } else m.set(h.dom, { dom: h.dom, timeNs: h.timeNs, charge: 1 })
  }
  return [...m.values()].sort((a, b) => a.timeNs - b.timeNs)
}
/** 再生の終わり。最後に光ったセンサーまで必ず含める。短い事象でも0.6 μsは見せる */
export const playbackEndNs = (first: readonly { timeNs: number }[]): number => first.reduce((m, h) => Math.max(m, h.timeNs), 600)
/** 色の幅の終わり。とても遅れた数個に合わせると、ほとんどの光が同じ色になるので、早い95%を基準にする */
export const colourEndNs = (first: readonly { timeNs: number }[]): number => {
  const t = first.map((h) => h.timeNs).sort((a, b) => a - b), late = t[Math.floor((t.length - 1) * 0.95)] ?? 0
  return Math.min(playbackEndNs(first), Math.max(600, late * 1.25))
}
export async function loadObserved(base: string): Promise<EventData | null> {
  try {
    const res = await fetch(`${base}data/local/glashow.json`)
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) return null
    const j = await res.json()
    return {
      id: 'glashow', title: '約6 PeVの実際の事象', kind: 'observed', source: j.source, view: 'all', endNs: 5700,
      first: j.hits.map(([dom, timeNs, charge]: number[]) => ({ dom, timeNs, charge })), inactive: j.inactive, saturated: j.saturated,
      route: EXAMPLES.find((e) => e.id === 'glashow')!.route,
    }
  } catch { return null }
}
/** 先に計算して保存した、高エネルギーの模擬事象（scripts/build-track.ts） */
export async function loadBlazar(base: string, kind: 'measured' | 'schematic'): Promise<EventData> {
  const res = await fetch(`${base}data/${kind === 'measured' ? 'local/' : ''}blazar.json`)
  if (!res.ok || !res.headers.get('content-type')?.includes('json')) throw new Error('模擬事象のファイルがありません')
  const j = await res.json(), start = j.start as V3, dir = j.dir as V3
  const first = j.first.map(([dom, timeNs, charge]: number[]) => ({ dom, timeNs, charge })) as EventData['first']
  return {
    id: 'blazar', title: '290 TeVのニュートリノを想定した模擬', kind: 'simulated', view: 'all', endNs: playbackEndNs(first), colourNs: colourEndNs(first), photons: j.photons,
    source: 'IceCube-170922A と同じ方向にした、このアプリの計算。通った位置とミュー粒子のエネルギーは仮定', first,
    route: EXAMPLES.find((e) => e.id === 'blazar')!.route,
    truth: {
      summary: `装置の外で生まれたミュー粒子（約${Math.round(j.muonGeV / 1000)} TeV）が貫き、約${Math.round(j.lostGeV / 1000)} TeVを落とす`, vertex: start, neutrinoDir: dir, energyGeV: 290e3, muonGeV: j.muonGeV, outside: true,
      tracks: [{ from: start, to: start.map((p, i) => p + dir[i] * j.lengthM) as V3, startNs: j.startNs }],
    },
  }
}
