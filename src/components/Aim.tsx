import { useEffect, useMemo, useRef, useState } from 'react'
import { describeOrigin } from '../detector/examples.ts'
import type { EventData } from '../detector/events.ts'
import { angleDeg, fitAlong, MATCH_NS } from '../detector/direction.ts'
import { aim, type Guess } from '../state/aim.ts'
import type { V3 } from '../physics/types.ts'
import { Explain } from './Explain.tsx'

/** 光で分かるのはミュー粒子の向き。丸い光では、反応したニュートリノの向きと比べる */
export function trueDir(truth: NonNullable<EventData['truth']>): V3 {
  const k = truth.tracks[0]
  if (!k) return truth.neutrinoDir
  const d = k.to.map((c, i) => c - k.from[i]), n = Math.hypot(...d)
  return d.map((c) => c / n) as V3
}
const percent = (m: number) => `${Math.round(m * 100)}%`
const height = (zenithDeg: number) => { const a = Math.round(zenithDeg - 90); return a === 0 ? '地平線' : a > 0 ? `地平線の下 ${a}°` : `地平線の上 ${-a}°` }
const W = 284, H = 172, L = 24, B = 22

/** 横が予想、縦が測った時刻。向きが合うほど、点が斜めの線に集まる */
function Graph({ ramp, endNs }: { ramp: readonly string[]; endNs: number }) {
  const dots = useRef<(SVGCircleElement | null)[]>([]), lights = aim.lights
  const { from, size } = useMemo(() => {
    // 散乱で大きく遅れた光に合わせると線の近くがつぶれるので、遅い2割は上の端に置く
    const t = lights.map((l) => l.timeNs).sort((a, b) => a - b), low = t[0], high = t[Math.floor((t.length - 1) * 0.8)], pad = (high - low) * 0.06 + 20
    return { from: low - pad, size: high - low + 2 * pad }
  }, [lights])
  useEffect(() => aim.subscribe((g) => g.lights === lights && g.fit.predictedNs.forEach((p, i) => {
    const d = dots.current[i], match = Math.abs(lights[i].timeNs - p) <= MATCH_NS
    if (!d) return
    d.setAttribute('cx', String(L + Math.max(0, Math.min(1, (p - from) / size)) * (W - L - 4)))
    d.setAttribute('fill-opacity', match ? '1' : '0.25')
  })), [lights, from, size])
  const y = (t: number) => (1 - Math.min(1, (t - from) / size)) * (H - B - 4) + 4
  const colour = (t: number) => ramp[Math.min(ramp.length - 1, Math.floor((t / endNs) * ramp.length))]
  return <svg viewBox={`0 0 ${W} ${H}`} className="aim-graph" role="img" aria-label="横は予想の時刻、縦は測った時刻。向きが合うほど、点が斜めの線に集まる">
    <path d={`M${L} 4V${H - B}H${W - 4}`} fill="none" stroke="#a7d8f255" />
    <line x1={L} y1={H - B} x2={W - 4} y2={4} stroke="#8ee6ff" strokeWidth="1.5" strokeDasharray="5 4" />
    {lights.map((l, i) => <circle key={i} ref={(c) => { dots.current[i] = c }} cx={L} cy={y(l.timeNs)} r={Math.min(7, 2 + Math.cbrt(l.charge))} fill={colour(l.timeNs)} stroke={colour(l.timeNs)} />)}
    <text x={(W + L) / 2} y={H - 5} textAnchor="middle">予想の時刻 →（上の端は、もっと遅い光）</text>
    <text transform={`translate(14 ${(H - B) / 2}) rotate(-90)`} textAnchor="middle">測った時刻 →</text>
  </svg>
}

export function AimPanel(p: { event: EventData; answer: boolean; busy: boolean; failed: string | null; ramp: readonly string[]; onAnswer: () => void; onRetry: () => void; onQuiz: () => void; onEnd: () => void }) {
  const { event, answer } = p, lights = aim.lights
  const match = useRef<HTMLElement>(null), bar = useRef<HTMLElement>(null), top = useRef<HTMLElement>(null), count = useRef<HTMLSpanElement>(null), origin = useRef<HTMLElement>(null), announce = useRef<HTMLHeadingElement>(null)
  const tilt = useRef<HTMLInputElement>(null), turn = useRef<HTMLInputElement>(null), tiltText = useRef<HTMLOutputElement>(null), turnText = useRef<HTMLOutputElement>(null)
  const [final, setFinal] = useState<Guess | null>(null)
  useEffect(() => aim.subscribe((g) => {
    if (g.lights !== lights) return
    match.current!.textContent = percent(g.fit.match); bar.current!.style.width = percent(g.fit.match); top.current!.style.left = percent(aim.best!.fit.match)
    count.current!.textContent = `${lights.length}個のうち${g.fit.predictedNs.filter((t, i) => Math.abs(lights[i].timeNs - t) <= MATCH_NS).length}個`
    origin.current!.textContent = describeOrigin(g.dir)
    if (tilt.current) { tilt.current.value = String(Math.round(g.zenithDeg)); tilt.current.setAttribute('aria-valuetext', height(g.zenithDeg)); tiltText.current!.textContent = height(g.zenithDeg) }
    if (turn.current) { const text = `${g.lon >= 0 ? '東経' : '西経'}${Math.round(Math.abs(g.lon))}°`; turn.current.value = String(Math.round(g.lon)); turn.current.setAttribute('aria-valuetext', text); turnText.current!.textContent = text }
    setFinal(answer ? g : null)
  }), [lights, answer, event])
  const shown = answer && final !== null
  // 押したボタンが消えるので、キーボードの位置を見出しへ移す
  useEffect(() => { if (document.activeElement === document.body) announce.current?.focus({ preventScroll: true }) }, [shown, event])
  const truth = event.truth, right = useMemo(() => truth && trueDir(truth), [truth])
  const atRight = useMemo(() => right && fitAlong(lights, right).match, [lights, right])
  const round = !truth?.tracks.length, trackM = round ? 0 : Math.hypot(...truth!.tracks[0].to.map((c, i) => c - truth!.tracks[0].from[i]))
  const apart = truth ? angleDeg(truth.neutrinoDir, right!) : 0
  const miss = final && right ? angleDeg(final.dir, right) : 0
  return (
    <aside className="panel aim" aria-label="方向当て">
      {answer && final && truth ? <section className="aim-answer">
        <h2 ref={announce} tabIndex={-1}>正解とのずれ <b>{miss < 9.95 ? miss.toFixed(1) : Math.round(miss)}°</b></h2>
        <p>正解は「{event.route?.from ?? describeOrigin(right!)}から」。水色の線があなたの予想です。</p>
        <p>時刻の合い具合は、予想が{percent(final.fit.match)}、正解の向きが{percent(atRight!)}。{miss > 10 && final.fit.match >= atRight! - 0.02 ? 'ずれていても同じくらい合うので、この光だけでは向きを決めきれません。' : miss > 10 ? 'もっと合う向きが残っています。' : '散乱で遅れた光があるので、正解でも100%にはなりません。'}</p>
        {apart > 0.5 && <p className="muted">光で分かるのはミュー粒子の向きです。この反応では、元のニュートリノの向きと{apart.toFixed(1)}°違います。</p>}
      </section> : <>
        <h2 ref={announce} tabIndex={-1}>光の時刻から、来た向きを当てる <Explain id="direction" /></h2>
        <p>検出器を回して、<b>粒子が来た側</b>から眺める向きを探します。合うほど、点が斜めの線に集まります。</p>
      </>}
      <div className="aim-score"><span>時刻の合い具合 <b ref={match} className="aim-match" /></span><small>{MATCH_NS} ns以内で合う光 <span ref={count} /></small>
        <div className="aim-bar"><i ref={bar} /><em ref={top} title="これまでの最高" /></div></div>
      <Graph ramp={p.ramp} endNs={event.colourNs ?? event.endNs} />
      {round && <p className="notice">丸い光です。線の光のための予想を使うので、いちばん合う向きでも、来た向きとは限りません。</p>}
      {!answer && !round && trackM < 400 && <p className="notice">線の長さは約{Math.round(trackM)} mと短めです。違う向きのほうがよく合うこともあります。</p>}
      {!truth && <p className="muted">実際の観測なので、正解は誰にも分かりません。答え合わせはできません。</p>}
      <p>いまの予想 <b ref={origin} className="aim-origin" /></p>
      {!answer && <>
        <label className="field">来た高さ <output ref={tiltText} /><input ref={tilt} aria-label="来た高さ" type="range" min={0} max={180} defaultValue={90} onChange={(e) => aim.turn(+e.target.value, aim.now!.lon)} /></label>
        <label className="field">来た経度 <output ref={turnText} /><input ref={turn} aria-label="来た経度" type="range" min={-180} max={180} defaultValue={0} onChange={(e) => aim.turn(aim.now!.zenithDeg, +e.target.value)} /></label>
        <div className="row"><button onClick={() => aim.best && aim.turn(aim.best.zenithDeg, aim.best.lon)}>最高だった向きへ</button>{truth && <button className="primary" onClick={p.onAnswer}>答え合わせ</button>}</div>
      </>}
      {p.failed && <p className="notice" role="alert">{p.failed}</p>}
      {answer && <div className="row"><button onClick={p.onRetry}>もう一度ねらう</button><button className="primary" disabled={p.busy} onClick={p.onQuiz}>{p.busy ? '光子を追跡中…' : '別の問題'}</button></div>}
      <button onClick={p.onEnd}>{answer || !truth ? '方向当てを終える' : 'やめて正解を見る'}</button>
    </aside>
  )
}
