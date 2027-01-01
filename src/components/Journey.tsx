import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { useApp } from '../state/store.ts'
import { propagate, type C } from '../physics/oscillation.ts'
import { chordLengthKm, EARTH_RADIUS_KM, layerAt, radiusOnPath, densityAt } from '../physics/earth.ts'
import { transmissionUpTo } from '../physics/crossSection.ts'
import { formatEnergy, formatPercent } from './format.ts'
import { Explain } from './Explain.tsx'

const SAMPLES = 240
const FLAVORS = [
  { key: 'e', name: '電子型', symbol: 'νe', color: 'var(--nu-e)', dash: '2 4' },
  { key: 'mu', name: 'ミュー型', symbol: 'νμ', color: 'var(--nu-mu)', dash: undefined },
  { key: 'tau', name: 'タウ型', symbol: 'ντ', color: 'var(--nu-tau)', dash: '9 5' },
] as const
const PRESETS: { label: string; energyGeV: number; cosZenith: number; origin?: 'space' }[] = [
  { label: '50 GeV', energyGeV: 50, cosZenith: -1 }, { label: '25 GeV', energyGeV: 25, cosZenith: -1 },
  { label: '12.5 GeV', energyGeV: 12.5, cosZenith: -1 }, { label: '25 GeV・距離半分', energyGeV: 25, cosZenith: -0.5 },
  { label: '100 TeV・宇宙から', energyGeV: 1e5, cosZenith: -1, origin: 'space' },
]

function useDrag(onMove: (x: number, y: number, el: SVGSVGElement) => void) {
  const down = useRef(false)
  const send = (e: PointerEvent<SVGSVGElement>) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
    onMove(p.x, p.y, e.currentTarget)
  }
  return {
    onPointerDown: (e: PointerEvent<SVGSVGElement>) => { e.preventDefault(); down.current = true; e.currentTarget.setPointerCapture(e.pointerId); send(e) },
    onPointerMove: (e: PointerEvent<SVGSVGElement>) => { if (down.current) send(e) },
    onPointerUp: () => { down.current = false }, onPointerCancel: () => { down.current = false },
  }
}

export function Journey() {
  const { energyGeV, anti, origin, progress, splitArrows, set, ...rest } = useApp()
  // 氷の画面では下向きも選べる。この画面は地球を通る経路だけを扱う。
  const cosZenith = Math.min(-0.05, rest.cosZenith)
  const [furthest, setFurthest] = useState({ key: '', at: 0 })
  const path = useMemo(() => propagate({ energyGeV, anti, path: { cosZenith } }, SAMPLES), [energyGeV, anti, cosZenith])
  const key = `${energyGeV}|${anti}|${cosZenith}`
  const seen = furthest.key === key ? furthest.at : progress
  const move = (p: number) => {
    const v = Math.max(0, Math.min(1, p))
    set({ progress: v })
    setFurthest({ key, at: Math.max(seen, v) })
  }
  const now = path[Math.round(progress * SAMPLES)]
  const total = chordLengthKm(cosZenith)
  const r = radiusOnPath(cosZenith, now.km)
  const passed = transmissionUpTo(energyGeV, cosZenith, now.km, anti)
  const [guess, setGuess] = useState<number | null>(null)
  const run = useRef(0)
  useEffect(() => () => cancelAnimationFrame(run.current), [])
  const travel = () => {
    cancelAnimationFrame(run.current)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { move(1); return }
    const t0 = performance.now(), step = (t: number) => {
      // 最初のコマの時刻 t は t0 より少し早いことがあるので、負にならないようにする
      const p = Math.max(0, Math.min(1, (t - t0) / 3500))
      set({ progress: p }); setFurthest({ key: `${useApp.getState().energyGeV}|${anti}|${cosZenith}`, at: p })
      if (p < 1) run.current = requestAnimationFrame(step)
    }
    run.current = requestAnimationFrame(step)
  }
  const start = (patch: { energyGeV?: number; cosZenith?: number; anti?: boolean; origin?: 'air' | 'space' }) => { cancelAnimationFrame(run.current); setGuess(null); set({ ...patch, progress: 0 }) }
  const predict = (g: number) => { set({ energyGeV: 12.5, progress: 0 }); setGuess(g); travel() }
  const space = origin === 'space', end = path[SAMPLES].probs, top = end.indexOf(Math.max(...end)), arrive = transmissionUpTo(energyGeV, cosZenith, total, anti)
  const result = energyGeV >= 1000 ? `振動はほとんど起きません。代わりに、${formatPercent(1 - arrive)}が途中で地球に止められます。`
    : top === 1 ? `ミュー型として見つかる確率は${formatPercent(end[1])}です。` : `ミュー型で生まれたのに、${formatPercent(end[top])}の確率で${FLAVORS[top].name}として見つかります。`
  const canAsk = energyGeV === 25 && cosZenith === -1 && !anti && progress === 1

  return (
    <main className="journey">
      <section className="journey-earth" aria-label="地球の断面">
        <EarthSection cosZenith={cosZenith} progress={progress} onMove={move} muon={now.probs[1]} space={space} />
      </section>
      <aside className="instrument" aria-label="計器">
        <header><h2>矢印の計器</h2><Explain id="phasor" /></header>
        <ArrowDial arrows={now.arrows} split={splitArrows} />
        <label className="check"><input type="checkbox" checked={splitArrows} onChange={(e) => set({ splitArrows: e.target.checked })} />質量の状態を3本に分けて見る</label>
        <h3>いま測ったら、どの型になるか <Explain id="probability" /></h3>
        <ul className="gauges">
          {FLAVORS.map((f, i) => (
            <li key={f.key} style={{ ['--c' as string]: f.color }}>
              <span className="g-name">{f.name}<small>{f.symbol}</small></span>
              <span className="g-bar"><i style={{ transform: `scaleX(${now.probs[i]})` }} /></span>
              <output>{formatPercent(now.probs[i])}</output>
            </li>
          ))}
        </ul>
        <p className="where">いまの場所: {progress === 0 ? '地球の入口' : progress === 1 ? '南極の検出器' : `${layerAt(r)}・深さ ${Math.round(EARTH_RADIUS_KM - r).toLocaleString()} km・密度 ${densityAt(r).toFixed(1)} g/cm³`} <Explain id="earth" /></p>
        <div className="pass"><span>ここまで地球に止められずに来る割合 <Explain id="absorption" /></span><b>{formatPercent(passed)}</b></div>
      </aside>
      <section className="journey-graph" aria-label="距離と確率のグラフ">
        <ProbabilityGraph path={path.map((s) => s.probs)} progress={progress} seen={seen} onMove={move} total={total} />
        <label className="scrub">
          <span className="sr">入口からの距離</span>
          <input type="range" min={0} max={1000} value={Math.round(progress * 1000)} onChange={(e) => move(+e.target.value / 1000)}
            aria-valuetext={`${Math.round(now.km)} km、ミュー型の確率 ${formatPercent(now.probs[1])}`} />
        </label>
        <p className="result" aria-live="polite">{progress === 1 ? <><b>南極に着きました。</b>{result}</> : space ? <>宇宙からは3種類が混ざって届きます。ここでは、ミュー型の分だけを追います。<Explain id="flavour" /></> : 'ミュー型で生まれたニュートリノを、南極まで運んでみましょう。'}</p>
        <div className="controls">
          <button className={progress < 1 ? 'primary' : ''} onClick={travel}>南極まで運ぶ</button>
          <button className={progress < 1 ? '' : 'primary'} disabled={progress < 1} onClick={() => set({ screen: 'ice', cosZenith, exampleId: null, event: null, aim: null, selectedDom: null, handoff: end })}>氷の中で見る</button>
          <div className="control">
            <span className="c-label">エネルギー <Explain id="energy" /></span>
            <button onClick={() => start({ energyGeV: Math.max(1, energyGeV / 2) })} aria-label="エネルギーを半分にする">÷2</button>
            <strong className="big">{formatEnergy(energyGeV)}</strong>
            <button onClick={() => start({ energyGeV: Math.min(1e7, energyGeV * 2) })} aria-label="エネルギーを2倍にする">×2</button>
          </div>
          <details className="fine"><summary>細かく決める</summary><div>
          <label className="energy-range"><span className="sr">エネルギー（1 GeVから10 PeV）</span><input type="range" min={0} max={700} value={Math.round(Math.log10(energyGeV) * 100)} aria-valuetext={formatEnergy(energyGeV)} onChange={(e) => start({ energyGeV: +(10 ** (+e.target.value / 100)).toPrecision(3) })} /></label>
          <label className="control grow"><span className="c-label">来る方向</span>
            <input type="range" min={5} max={100} value={Math.round(-cosZenith * 100)} onChange={(e) => start({ cosZenith: -e.target.value / 100 })} />
            <span>地球内 {Math.round(total).toLocaleString()} km</span></label>
          <label className="check"><input type="checkbox" checked={anti} onChange={(e) => start({ anti: e.target.checked })} />反ニュートリノ</label>
          </div></details>
        </div>
        <div className="presets" role="group" aria-label="比べる条件">
          {PRESETS.map((p) => <button key={p.label} aria-pressed={p.energyGeV === energyGeV && p.cosZenith === cosZenith && (p.origin ?? 'air') === origin} onClick={() => start({ energyGeV: p.energyGeV, cosZenith: p.cosZenith, origin: p.origin ?? 'air' })}>{p.label}</button>)}
          {canAsk && <span className="row" role="group" aria-label="予想"><b className="ask">エネルギーを半分にしたら、着いたときのミュー型は？</b>{['減ったまま', '半分くらい', 'ほぼ元に戻る'].map((g, i) => <button key={g} onClick={() => predict(i)}>{g}</button>)}</span>}
          {guess !== null && progress === 1 && <b className="ask" aria-live="polite">{guess === 2 ? '予想どおり、' : '実は、'}{formatPercent(now.probs[1])}まで戻りました。消えたのではなく、矢印の向きが一周して揃ったのです。</b>}
        </div>
      </section>
    </main>
  )
}

const LAYERS = [[6371, '#12304a'], [5701, '#163a55'], [3480, '#3a4456'], [1221.5, '#6b5a4a']] as const
/** 南極（検出器）を上に描く。氷の中の「上」と向きを揃えるため。 */
function EarthSection({ cosZenith, progress, onMove, muon, space }: { cosZenith: number; progress: number; onMove: (p: number) => void; muon: number; space: boolean }) {
  const R = 170, sin = Math.sqrt(1 - cosZenith ** 2), len = -2 * R * cosZenith
  const start = { x: -len * sin, y: -R - len * cosZenith }
  const at = { x: start.x * (1 - progress), y: start.y + (-R - start.y) * progress }
  const drag = useDrag((x, y) => {
    const dx = -start.x, dy = -R - start.y
    onMove(((x - start.x) * dx + (y - start.y) * dy) / (dx * dx + dy * dy))
  })
  return (
    <svg viewBox="-215 -215 430 430" className="earth" {...drag} role="img" aria-label="地球の断面。光る点を南極まで動かせる">
      <defs>
        <radialGradient id="air"><stop offset=".86" stopColor="#69c7ff" stopOpacity=".28" /><stop offset="1" stopColor="#69c7ff" stopOpacity="0" /></radialGradient>
        <radialGradient id="glow"><stop offset="0" stopColor="#fff" stopOpacity=".9" /><stop offset=".3" stopColor="#bfe6ff" stopOpacity=".45" /><stop offset="1" stopColor="#bfe6ff" stopOpacity="0" /></radialGradient>
      </defs>
      <circle r={R * 1.12} fill="url(#air)" />
      {LAYERS.map(([km, fill]) => <circle key={km} r={(R * km) / 6371} fill={fill} stroke="#8ed3ff" strokeOpacity=".16" />)}
      <g className="layer-names"><text x={78} y={-96}>マントル</text><text x={48} y={-42}>外核</text><text x={6} y={8}>内核</text></g>
      <line x1={start.x} y1={start.y} x2={0} y2={-R} stroke="#dff3ff" strokeOpacity=".35" strokeDasharray="3 5" />
      <line x1={start.x} y1={start.y} x2={at.x} y2={at.y} stroke="#fff" strokeWidth="2" />
      <path d={`M-9 ${-R - 3}h18v-5h-18z`} fill="#8ee6ff" /><text className="tag" x={0} y={-R - 17} textAnchor="middle">南極・IceCube</text>
      <circle cx={start.x} cy={start.y} r="4" fill="none" stroke="#fff" /><text className="tag" x={start.x} y={start.y + 22} textAnchor="middle">{space ? '地球の入口（宇宙から）' : '大気で生まれた場所'}</text>
      <circle cx={at.x} cy={at.y} r="26" fill="url(#glow)" /><circle cx={at.x} cy={at.y} r="6" fill="#fff" />
      {progress === 0 && <text className="hint" x={at.x + 34} y={at.y - 8}>ここを動かす</text>}
      <title>ミュー型の確率 {formatPercent(muon)}</title>
    </svg>
  )
}

const sum = (...v: C[]): C => ({ re: v.reduce((s, a) => s + a.re, 0), im: v.reduce((s, a) => s + a.im, 0) })
function ArrowDial({ arrows, split }: { arrows: [C, C, C]; split: boolean }) {
  const S = 92
  // 全体に共通の位相は測れないので、1+2の矢印がいつも上を向くように回して描く
  const ref = sum(arrows[0], arrows[1]), norm = Math.hypot(ref.re, ref.im) || 1
  const turn = (a: C): C => ({ re: (a.re * ref.re + a.im * ref.im) / norm, im: (a.im * ref.re - a.re * ref.im) / norm })
  const parts = split ? arrows.map(turn) : [turn(ref), turn(arrows[2])]
  const names = split ? ['1', '2', '3'] : ['1+2', '3']
  const xy = (a: C) => [a.im * S, -a.re * S] as const
  const joints = parts.map((_, i) => sum({ re: 0, im: 0 }, ...parts.slice(0, i + 1))), at = joints[joints.length - 1]
  const legs = joints.map((to, i) => [i ? joints[i - 1] : { re: 0, im: 0 }, to] as const)
  const [ex, ey] = xy(at)
  const length = Math.hypot(at.re, at.im)
  return (
    <svg viewBox="-112 -112 224 224" className="dial" role="img" aria-label={`矢印をつないだ長さ ${length.toFixed(2)}、2乗すると ${formatPercent(length * length)}`}>
      <defs><marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="13" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0 10 5 0 10z" fill="context-stroke" /></marker></defs>
      {[0.5, 1].map((r) => <circle key={r} r={S * r} fill="none" stroke="#8ed3ff" strokeOpacity=".2" />)}
      <circle r={S * length} fill="var(--nu-mu)" fillOpacity=".12" stroke="var(--nu-mu)" strokeOpacity=".45" strokeDasharray="2 3" />
      {legs.map(([a, b], i) => {
        const [x1, y1] = xy(a), [x2, y2] = xy(b), len = Math.hypot(x2 - x1, y2 - y1) || 1
        const side = (y2 - y1 >= 0 ? 1 : -1) * (i === 0 ? -1 : 1), nx = (side * (y2 - y1)) / len, ny = (-side * (x2 - x1)) / len
        return <g key={i}><line x1={x1} y1={y1} x2={x2} y2={y2} stroke={i === legs.length - 1 ? '#ffffff' : ['#6f93ab', '#9db9ca'][i]} strokeWidth={i === legs.length - 1 ? 3 : 7} strokeOpacity={i === legs.length - 1 ? 1 : 0.8} markerEnd="url(#tip)" />
          <text className="arrow-name" x={(x1 + x2) / 2 + nx * 16} y={(y1 + y2) / 2 + ny * 14 + 4} textAnchor="middle">{names[i]}</text></g>
      })}
      {length > 0.09 && <line x1="0" y1="0" x2={ex} y2={ey} stroke="var(--nu-mu)" strokeWidth="3" markerEnd="url(#tip)" />}
      <circle r="3" fill="#fff" />
    </svg>
  )
}

function ProbabilityGraph({ path, progress, seen, onMove, total }: { path: [number, number, number][]; progress: number; seen: number; onMove: (p: number) => void; total: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 1000, h: 170 })
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    o.observe(box.current!)
    return () => o.disconnect()
  }, [])
  const W = Math.max(100, size.w - 62), H = Math.max(40, size.h - 40), n = path.length - 1
  const drag = useDrag((x) => onMove(x / W))
  const d = (i: number, to: number) => path.slice(0, Math.round(to * n) + 1).map((p, k) => `${k ? 'L' : 'M'}${((k / n) * W).toFixed(1)} ${(H * (1 - p[i])).toFixed(1)}`).join('')
  return (
    <div className="graph" ref={box}><svg viewBox={`-46 -12 ${W + 62} ${H + 40}`} {...drag} role="img" aria-label="横軸は入口からの距離、縦軸は測定される確率">
      {[0, 0.5, 1].map((v) => <g key={v}><line x1="0" x2={W} y1={H * (1 - v)} y2={H * (1 - v)} stroke="#9fd6f5" strokeOpacity=".18" /><text x="-8" y={H * (1 - v) + 5} textAnchor="end">{v * 100}%</text></g>)}
      {FLAVORS.map((f, i) => <path key={f.key} d={d(i, seen)} fill="none" stroke={f.color} strokeWidth={i === 1 ? 4 : 2} strokeOpacity={i === 1 ? 1 : 0.75} strokeDasharray={f.dash} vectorEffect="non-scaling-stroke" />)}
      <line x1={progress * W} x2={progress * W} y1="-6" y2={H} stroke="#fff" strokeOpacity=".6" />
      {FLAVORS.map((f, i) => <circle key={f.key} cx={progress * W} cy={H * (1 - path[Math.round(progress * n)][i])} r={i === 1 ? 7 : 4} fill={f.color} />)}
      <text x="0" y={H + 22}>0 km</text><text x={W} y={H + 22} textAnchor="end">{Math.round(total).toLocaleString()} km（検出器）</text>
    </svg></div>
  )
}
