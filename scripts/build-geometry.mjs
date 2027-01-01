/**
 * IceCubeの公開データ (doi:10.21234/gr2021 の event.txt) から、アプリ用の座標と実事象を作る。
 * 配布ページ: https://icecube.wisc.edu/data-releases/2021/03/icecube-data-for-the-first-glashow-resonance-candidate/
 * 再配布の条件が書かれていないため、入力も出力もGitの対象外にしている。
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const sections = readFileSync('data-raw/glashow/event.txt', 'utf8').split(/^## /m).slice(1).map((s) => {
  const [title, ...lines] = s.split(/\r?\n/)
  return [title.trim(), lines.filter((l) => l && !l.startsWith('#')).map((l) => l.trim().split(/\s+/).map(Number))]
})
const get = (name) => sections.find(([t]) => t.startsWith(name))[1]
const inIce = (r) => r[0] >= 1 && r[0] <= 86 && r[1] >= 1 && r[1] <= 60
const idx = (s, om) => (s - 1) * 60 + (om - 1)

const geo = get('Geometry').filter(inIce).sort((a, b) => idx(a[0], a[1]) - idx(b[0], b[1]))
if (geo.length !== 5160 || geo.some((r, i) => idx(r[0], r[1]) !== i)) throw new Error(`センサーの数または順番が想定と違います: ${geo.length}`)
const r2 = (x) => Math.round(x * 100) / 100
mkdirSync('public/data/local', { recursive: true })
writeFileSync('public/data/local/ic86.json', JSON.stringify({
  kind: 'measured', source: 'IceCube Collaboration, doi:10.21234/gr2021', positions: geo.flatMap((r) => [r2(r[2]), r2(r[3]), r2(r[4])]),
  efficiency: geo.map((r) => r2(r[5])),
}))

const pulses = get('Extracted pulses').filter(inIce)
const saturated = new Set(get('Exclusion').filter(inIce).map((r) => idx(r[0], r[1])))
const byDom = new Map()
for (const [s, om, t, q] of pulses) {
  const h = byDom.get(idx(s, om)) ?? { t: Infinity, q: 0 }
  h.t = Math.min(h.t, t); h.q += q; byDom.set(idx(s, om), h)
}
const t0 = Math.min(...[...byDom.values()].map((h) => h.t))
const hits = [...byDom].map(([d, h]) => [d, Math.round(h.t - t0), r2(h.q)]).sort((a, b) => a[1] - b[1])
writeFileSync('public/data/local/glashow.json', JSON.stringify({
  kind: 'observed', source: 'IceCube Collaboration, Nature 591 (2021) 220, doi:10.21234/gr2021', hits,
  saturated: [...saturated].filter((d) => byDom.has(d)), inactive: get('DOMs inactive').filter(inIce).map((r) => idx(r[0], r[1])),
}))
console.log({ doms: geo.length, hitDoms: hits.length, charge: hits.reduce((s, h) => s + h[2], 0), spanNs: hits.at(-1)[1], t50: hits[hits.length >> 1][1] })
