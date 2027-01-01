import { useEffect, useMemo, useRef, useState } from 'react'
import type { Route } from '../detector/examples.ts'
import { propagate } from '../physics/oscillation.ts'
import { EARTH_RADIUS_KM, layerAt, radiusOnPath } from '../physics/earth.ts'
import { earthTransmission } from '../physics/crossSection.ts'
import { earthPathKm } from '../physics/origin.ts'
import { travelled, voyage, VOYAGE } from '../state/timeline.ts'
import { formatPercent } from './format.ts'
import { Explain } from './Explain.tsx'

const TYPES = ['電子型', 'ミュー型', 'タウ型'], SAMPLES = 200
const birth = (r: Route) => r.kind === 'muon' ? `${r.from}で宇宙線が空気にぶつかり、ミュー粒子が生まれた`
  : r.estimated ? '上の空の、緑の円のあたりから来たと推定（90%の確率。円は同じ広さで描いた目安）'
    : r.kind === 'cosmic' ? 'この銀河で生まれたと考えられている（有力な候補で、確定ではない）' : `${r.from}で宇宙線が空気にぶつかり、ニュートリノが生まれた`

/** 旅の途中の一行。f は 0（始点）から 1（検出器） */
export function voyageCaption(route: Route, t: number, path: ReturnType<typeof propagate> | null): string {
  if (t / 1000 < VOYAGE.depart) return birth(route)
  if (t / 1000 >= VOYAGE.arrive) return '南極に到着。深さ約2 kmの氷の中へ'
  const chord = earthPathKm(route.dir), f = travelled(t), cz = -route.dir[2]
  if (route.kind === 'cosmic') {
    const left = (1 - f) * 15 * (EARTH_RADIUS_KM / 5)
    if (chord === 0 || left > chord) return '宇宙空間をまっすぐ進む（地球までの距離は縮めて描いています）'
    return `地球の浅い所を ${Math.round(chord).toLocaleString()} km 通る。止められずに届く割合は ${formatPercent(earthTransmission(route.energyGeV, cz, route.anti))}`
  }
  if (chord === 0) return route.kind === 'muon' ? '空気と、深さ約1.5 kmの氷を貫いて降ってくる' : '地球を通らず、上の空からまっすぐ来る'
  const km = f * chord, layer = layerAt(radiusOnPath(cz, km))
  if (!path) return `${layer}を通過中・入口から ${Math.round(km).toLocaleString()} km`
  const p = path[Math.round(f * SAMPLES)].probs, i = p.indexOf(Math.max(...p))
  return `${layer}を通過中・入口から ${Math.round(km).toLocaleString()} km。いま測ると${TYPES[i]}が ${formatPercent(p[i])}`
}

export function VoyageBar({ route, idle, waiting, onIce }: { route: Route; idle: boolean; waiting: boolean; onIce: () => void }) {
  const [playing, setPlaying] = useState(false)
  const slider = useRef<HTMLInputElement>(null), text = useRef<HTMLParagraphElement>(null)
  const path = useMemo(() => route.kind === 'neutrino' && route.flavor !== undefined && route.dir[2] > 0
    ? propagate({ energyGeV: route.energyGeV, anti: route.anti, from: route.flavor, path: { cosZenith: -route.dir[2] } }, SAMPLES) : null, [route])
  useEffect(() => voyage.subscribe((t, p) => {
    const line = voyageCaption(route, t, path)
    if (slider.current) { slider.current.value = String(t); slider.current.setAttribute('aria-valuetext', line) }
    if (text.current) text.current.textContent = line
    setPlaying(p)
  }), [route, path])
  return (
    <section className="timebar voyage" aria-label="来た道">
      <p className="caption">{idle && <b>例を選ぶと、生まれた場所から氷の中まで追えます。</b>}{waiting && <span>光子を追跡中…</span>}<span ref={text} hidden={waiting} /> <Explain id="origin" /></p>
      <div className="voyage-row">
        <button className="play" onClick={() => (playing ? voyage.pause() : voyage.play())}>{playing ? '止める' : '進む'}</button>
        <input ref={slider} type="range" min={0} max={1000} step={1} defaultValue={0} aria-label="旅の位置" onChange={(e) => { const v = +e.target.value; voyage.pause(); voyage.seek(v) }} />
        <button className="primary" onClick={onIce}>氷の中へ</button>
      </div>
    </section>
  )
}
