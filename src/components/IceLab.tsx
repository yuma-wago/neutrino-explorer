import { lazy, Suspense, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useApp } from '../state/store.ts'
import { timeline, voyage, VOYAGE } from '../state/timeline.ts'
import { depthOf, domLabel, isDeepCore, loadGeometry, type Geometry } from '../detector/geometry.ts'
import { firstHits, loadBlazar, loadObserved, colourEndNs, playbackEndNs, type EventData } from '../detector/events.ts'
import { describeOrigin, EXAMPLES, type Example, type Route } from '../detector/examples.ts'
import { lightsOf, MIN_LIGHTS } from '../detector/direction.ts'
import { QUIZ_SEEDS, quizTrack } from '../detector/quiz.ts'
import { aim as guess } from '../state/aim.ts'
import { AimPanel, trueDir } from './Aim.tsx'
import { interact, muonRangeM, type Channel } from '../physics/interaction.ts'
import { muonSurfaceEnergyGeV } from '../physics/muonLoss.ts'
import { directionFromAngles } from '../physics/origin.ts'
import { createRng } from '../physics/random.ts'
import type { Emitter, PhotonResult, V3 } from '../detector/photons.ts'
import type { SimRequest } from '../detector/simulate.worker.ts'
import { Explain } from './Explain.tsx'
import { canDraw3D, No3D, Safe } from './Safe.tsx'
import { formatEnergy, formatPercent, formatTime } from './format.ts'
import { TIME_RAMPS } from './ramps.ts'
import { VoyageBar } from './VoyageBar.tsx'
import type { Phase, View, ViewName } from './Detector3D.tsx'

const Detector3D = lazy(() => import('./Detector3D.tsx')), MiniEarth = lazy(() => import('./MiniEarth.tsx'))
const CHANNELS: [Channel, string][] = [['numu-cc', 'ミュー型が反応'], ['nue-cc', '電子型が反応'], ['nutau-cc', 'タウ型が反応'], ['nc', '種類を残さない反応']]
const VIEW_LABELS: [ViewName, string][] = [['all', '全体'], ['side', '横から'], ['top', '上から'], ['deepcore', 'DeepCore']]
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
type Job = { emitters: Emitter[]; seed: number; clarity: number; make: (r: PhotonResult) => EventData }

/** 反応したあとの光を計算する仕事を作る */
function reaction(o: { route: Route; channel: Channel; place: 'deepcore' | 'outer'; energyGeV: number; seed: number; clarity: number; title: string; note?: string }): Job {
  const rng = createRng(o.seed), centre: V3 = o.place === 'deepcore' ? [46, -35, -340] : [-215, 270, -340]
  const vertex = centre.map((c, i) => c + (rng() - 0.5) * [50, 50, 90][i]) as V3
  const r = interact({ channel: o.channel, energyGeV: o.energyGeV, anti: o.route.anti, dir: o.route.dir, vertex }, rng)
  return {
    emitters: r.emitters, seed: o.seed, clarity: o.clarity,
    make: (p) => finish(p, { title: o.title, view: o.place, route: o.route, note: o.note, truth: { summary: r.note, vertex, neutrinoDir: o.route.dir, tracks: r.tracks, energyGeV: o.energyGeV, muonGeV: o.channel === 'numu-cc' ? r.leptonGeV : undefined } }),
  }
}
/** 上から降るミュー粒子。検出器の上端（深さ約1,450 m）に着いたところから計算する */
function fallingMuon(route: Route, seed: number): Job {
  const start: V3 = [46, -35, 500], lengthM = muonRangeM(route.energyGeV), depth = Math.round(depthOf(start[2]))
  const surface = Math.round(muonSurfaceEnergyGeV(route.energyGeV, depth) / 10) * 10
  return {
    emitters: [{ type: 'muon', pos: start, dir: route.dir, timeNs: 0, energyGeV: route.energyGeV, lengthM }], seed, clarity: 1,
    make: (p) => finish(p, { title: '上から降るミュー粒子の模擬', view: 'all', route, truth: {
      summary: `地表で約${surface} GeVあったミュー粒子が、深さ${depth.toLocaleString()} mで${route.energyGeV} GeVに減って届き、さらに約${Math.round(lengthM)} m走って止まる`,
      vertex: start, neutrinoDir: route.dir, tracks: [{ from: start, to: start.map((x, i) => x + route.dir[i] * lengthM) as V3, startNs: 0 }], energyGeV: route.energyGeV, muonGeV: route.energyGeV } }),
  }
}
/** 向きを伏せた問題。反応は装置の外で起きたことにし、入ってきたミュー粒子から計算する */
function quizJob(seed: number): Job {
  const { start, dir, lengthM, energyGeV } = quizTrack(seed)
  return {
    emitters: [{ type: 'muon', pos: start, dir, timeNs: 0, energyGeV, lengthM }], seed, clarity: 1,
    make: (p) => finish(p, { title: '向きを伏せた問題の模擬', view: 'all', route: { kind: 'neutrino', dir, from: describeOrigin(dir), energyGeV: 1000, anti: false, flavor: 1 },
      note: '元のニュートリノは1 TeVで、ミュー粒子と同じ向きに進んだと仮定しています（実際は1°前後違います）。光の時刻だけで向きが決まる問題を選んで出しています。',
      truth: { summary: `装置の外で生まれ、${energyGeV} GeVで入ったミュー粒子が約${Math.round(lengthM)} m走る`, vertex: start, neutrinoDir: dir, tracks: [{ from: start, to: start.map((x, i) => x + dir[i] * lengthM) as V3, startNs: 0 }], energyGeV: 1000, muonGeV: energyGeV, outside: true } }),
  }
}
/** 着いたとき一番見つかりやすい種類の反応を選ぶ */
const TYPES: [Channel, string][] = [['nue-cc', '電子型'], ['numu-cc', 'ミュー型'], ['nutau-cc', 'タウ型']]
const startWorker = () => new Worker(new URL('../detector/simulate.worker.ts', import.meta.url), { type: 'module' })
let serial = 0, asked: number[] = []
/** まだ出していない問題を選ぶ。一回りしたら最初からに戻る */
function nextQuiz(kind: Geometry['kind']): number {
  let left = QUIZ_SEEDS[kind].filter((s) => !asked.includes(s))
  if (!left.length) { asked = []; left = [...QUIZ_SEEDS[kind]] }
  const s = left[Math.floor(Math.random() * left.length)]
  asked.push(s)
  return s
}
function finish(p: PhotonResult, e: Pick<EventData, 'title' | 'view' | 'route' | 'truth' | 'note'>): EventData {
  const first = firstHits(p.hits)
  return { ...e, id: `sim-${++serial}`, kind: 'simulated', source: 'このアプリの計算（光子を1個ずつ追跡）', first, photons: p.photons, endNs: playbackEndNs(first), colourNs: colourEndNs(first) }
}

export function IceLab() {
  const { event, selectedDom, energyGeV, cosZenith, anti, exampleId, handoff, aim, set } = useApp()
  const [geometry, setGeometry] = useState<Geometry | null>(null)
  const [observed, setObserved] = useState<EventData | null>(null)
  const [channel, setChannel] = useState<Channel>('numu-cc')
  const [place, setPlace] = useState<'deepcore' | 'outer'>('deepcore')
  const [longitude, setLongitude] = useState(140)
  const [clarity, setClarity] = useState(1)
  const [seed, setSeed] = useState(1)
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState<View>({ name: event?.view ?? 'all', n: 0, route: event?.route, target: event?.centre })
  const [truth, setTruth] = useState(true)
  const [dust, setDust] = useState(true)
  const [official, setOfficial] = useState(false)
  const [phase, setPhase] = useState<Phase>(event ? 'ice' : 'earth')
  const [example, setExample] = useState<Example | null>(null)
  const [trip, setTrip] = useState<Route | null>(null)
  const [waiting, setWaiting] = useState(false)
  const [leg, setLeg] = useState(1)
  const [failed, setFailed] = useState<string | null>(null)
  const [tooHigh, setTooHigh] = useState<number | null>(null)
  const worker = useRef<Worker | null>(null), running = useRef(false), shape = useRef<Geometry | null>(null)
  const main = useRef<HTMLElement>(null), side = useRef<HTMLDivElement>(null)
  const request = useRef(0)
  /** 旅の終わりに見せる事象。計算が終わるまで null */
  const ready = useRef<EventData | null>(null)
  const arrived = useRef(false), veil = useRef<HTMLDivElement>(null)
  const simE = Math.min(200, Math.max(5, energyGeV))
  const own = useMemo<Route>(() => { const dir = directionFromAngles(cosZenith, longitude); return { kind: 'neutrino', dir, from: describeOrigin(dir), energyGeV: simE, anti } }, [cosZenith, longitude, simE, anti])
  const route = trip ?? event?.route ?? own
  const look = useCallback((name: ViewName, along?: Route, target?: V3, side?: V3) => setView((v) => ({ name, n: v.n + 1, route: along, target, side })), [])

  const show = useCallback((e: EventData) => {
    setWaiting(false); setBusy(false); setPhase('ice'); setTrip(null); voyage.pause()
    side.current?.scrollTo(0, 0) // 狭い画面で、結果の説明が見える位置に戻す
    set({ event: e, selectedDom: null, aim: null }); timeline.load(e.endNs); look(e.view, e.route, e.centre); timeline.play()
  }, [set, look])

  const stop = useCallback(() => { request.current++; running.current = false; worker.current?.terminate() }, [])
  useEffect(() => {
    let live = true
    worker.current = startWorker()
    loadGeometry(import.meta.env.BASE_URL).then((g) => {
      if (!live) return
      shape.current = g; worker.current!.postMessage({ geometry: g } satisfies SimRequest); setGeometry(g)
      if (g.kind === 'measured') loadObserved(import.meta.env.BASE_URL).then((o) => {
        if (!live || !o) return
        const q = o.first.reduce((s, h) => s + h.charge, 0)
        setObserved({ ...o, centre: [0, 1, 2].map((k) => o.first.reduce((s, h) => s + h.charge * g.positions[h.dom * 3 + k], 0) / q) as V3 })
      })
    })
    voyage.load(1000); voyage.seek(VOYAGE.depart * 1000)
    return () => { live = false; stop(); timeline.pause(); voyage.pause() }
  }, [stop])

  /** 旅の終わり。計算が済んでいれば氷の中へ、まだなら待つ */
  const arrive = useCallback(() => {
    arrived.current = true // 先に印を付ける。show が時計を止めるとき、ここがもう一度呼ばれるため
    if (ready.current) show(ready.current)
    else setWaiting(true)
  }, [show])
  useEffect(() => voyage.subscribe((t, playing) => {
    if (veil.current) veil.current.style.opacity = phase === 'earth' && trip && playing ? String(Math.max(0, (t - 945) / 55)) : '0'
    // 計算を待つ間に前の区切りへ戻ったら、到着を取り消す
    if (phase === 'earth' && t < 1000 && arrived.current) { arrived.current = false; setWaiting(false) }
    setLeg(t / 1000 < VOYAGE.depart ? 0 : 1)
    if (phase === 'earth' && t >= 1000 && !arrived.current && trip) arrive()
  }), [phase, trip, arrive])

  /** いらなくなった計算を止める。待ち行列に残すと、次の例がその分遅れるため */
  const cancel = useCallback(() => {
    request.current++; setBusy(false)
    if (!running.current) return
    running.current = false; worker.current?.terminate()
    worker.current = startWorker()
    if (shape.current) worker.current.postMessage({ geometry: shape.current } satisfies SimRequest)
  }, [])
  const run = useCallback((job: Job, done: (e: EventData) => void) => {
    cancel()
    const w = worker.current
    if (!w) return
    const id = request.current
    running.current = true; setBusy(true)
    w.onmessage = (m: MessageEvent<PhotonResult & { id: number }>) => {
      if (m.data.id !== request.current) return
      running.current = false; setBusy(false); done(job.make(m.data))
    }
    w.onerror = (e) => {
      e.preventDefault()
      if (id !== request.current) return
      // 止まったままにせず、選び直せる状態に戻す
      cancel(); voyage.pause(); setWaiting(false); setTrip(null); setExample(null); set({ exampleId: null })
      setPhase(useApp.getState().event ? 'ice' : 'earth'); setFailed('光の計算が途中で止まりました。もう一度選んでください。')
    }
    w.postMessage({ id, emitters: job.emitters, seed: job.seed, clarity: job.clarity } satisfies SimRequest)
  }, [cancel, set])

  // 押したボタンが画面から消えたとき、キーボードの位置を新しい帯へ移す
  const mounted = useRef(phase)
  useEffect(() => {
    if (mounted.current !== phase && document.activeElement === document.body) main.current?.querySelector<HTMLElement>('.play')?.focus({ preventScroll: true })
    mounted.current = phase
  }, [phase])

  const depart = (r: Route) => {
    arrived.current = false; setWaiting(false); setFailed(null); setTooHigh(null); timeline.pause(); set({ selectedDom: null, aim: null })
    setTrip(r); setPhase('earth'); voyage.load(1000)
    // 動きを減らす設定では、道すじ全体の静止画を見せて、進むのは本人に任せる
    if (calm()) voyage.seek(VOYAGE.arrive * 1000 - 1); else voyage.play()
  }
  const choose = (x: Example) => {
    if (!geometry) return
    setExample(x); set({ exampleId: x.id }); ready.current = null
    const have = (made: EventData) => { const e = { ...made, exampleId: x.id }; ready.current = e; if (arrived.current) show(e) }
    const r = x.run
    depart(x.route)
    if (r.kind === 'react') run(reaction({ route: x.route, channel: r.channel, place: r.place, energyGeV: x.route.energyGeV, seed: r.seed, clarity: 1, title: `${x.title}（${formatEnergy(x.route.energyGeV)}の模擬）` }), have)
    else if (r.kind === 'muon') run(fallingMuon(x.route, r.seed), have)
    else {
      cancel()
      const id = request.current
      if (r.kind === 'observed') have(observed!)
      else loadBlazar(import.meta.env.BASE_URL, geometry.kind).then((e) => { if (id === request.current) have(e) }, () => { if (id === request.current) { setFailed('この例のファイルを読めませんでした。READMEの手順で作れます。'); setTrip(null); setExample(null); set({ exampleId: null }); voyage.pause(); setPhase(event ? 'ice' : 'earth') } })
    }
  }
  /** 途中の旅を片づける。残すと、次の計算の間に前の例が割り込む */
  const leaveTrip = () => { voyage.pause(); setTrip(null); ready.current = null; arrived.current = false }
  const fire = (s: number, where = place, given?: { channel: Channel; note: string }) => {
    leaveTrip(); setExample(null); setFailed(null); setTooHigh(null); set({ exampleId: null })
    run(reaction({ route: given ? { ...own, flavor: 1 } : own, channel: given?.channel ?? channel, note: given?.note, place: where, energyGeV: simE, seed: s, clarity, title: `${formatEnergy(simE)}の模擬事象` }), show)
  }
  /** 光の時刻だけを見て、向きを当て始める */
  const startAim = (e: EventData) => {
    cancel(); setFailed(null) // 次の問題の計算中なら止める。終わったときに、ねらっている途中で入れ替わるため
    guess.load(lightsOf(e.first, geometry!)); set({ aim: 'guess', selectedDom: null })
    timeline.pause(); timeline.seek(timeline.endNs); side.current?.scrollTo(0, 0)
  }
  const quiz = () => {
    leaveTrip(); setWaiting(phase === 'earth'); setExample(null); setFailed(null); setTooHigh(null); set({ exampleId: null })
    run(quizJob(nextQuiz(geometry!.kind)), (e) => { show(e); startAim(e) })
  }
  /** 予想と正解の2本の線が、重ならずに見える横へ回る */
  const answer = () => {
    const a = guess.now!.dir, b = trueDir(event!.truth!), n: V3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], size = Math.hypot(...n)
    set({ aim: 'answer' }); timeline.pause(); timeline.seek(timeline.endNs); side.current?.scrollTo(0, 0)
    look(event!.view, event!.route, event!.centre, size > 0.01 ? n.map((c) => c / size) as V3 : undefined)
  }
  // 振動の画面から来たとき。向こうで選んだ条件と、着いたときの確率を引き継ぐ
  const receive = useEffectEvent((p: NonNullable<typeof handoff>) => {
    set({ handoff: null })
    if (energyGeV !== simE) { setTooHigh(energyGeV); return }
    const i = p.indexOf(Math.max(...p)), [c, label] = TYPES[i]
    setChannel(c); setWaiting(true)
    fire(seed, place, { channel: c, note: `着いたとき${formatPercent(p[i])}の確率で${label}として見つかるので、${label}が反応した場合を見せます。` })
  })
  // oxlint-disable-next-line react/set-state-in-effect -- 別の画面からの指示を受け取る所
  useEffect(() => { if (geometry && handoff) receive(handoff) }, [geometry, handoff])
  // URLや「何のため？」の画面で例が指定されたとき
  const follow = useEffectEvent((id: string | null) => {
    if (id) {
      const x = EXAMPLES.find((e) => e.id === id)
      if (x && id !== (example?.id ?? event?.exampleId) && (x.run.kind !== 'observed' || observed)) choose(x)
    } else if (example || (phase === 'ice' && !event)) { cancel(); voyage.pause(); setWaiting(false); setTrip(null); setExample(null); setPhase(event ? 'ice' : 'earth') }
  })
  // oxlint-disable-next-line react/set-state-in-effect -- URLからの指示を受け取る所
  useEffect(() => { if (geometry) follow(exampleId) }, [geometry, observed, exampleId])
  useEffect(() => { set({ scene: aim === 'guess' ? null : { route, muonGeV: trip ? undefined : event?.truth?.muonGeV } }) }, [route, trip, event, aim, set])
  /** いま画面に出ている例 */
  const shown = trip ? example : EXAMPLES.find((x) => x.id === event?.exampleId) ?? null
  const retrace = () => { if (event?.route) { cancel(); ready.current = event; setExample(shown); depart(event.route) } }
  const toIce = () => { if (trip) { voyage.pause(); voyage.seek(1000) } else if (event) show(event); else fire(seed) }
  const step = phase === 'ice' ? 2 : leg
  const upward = route.dir[2] > 0

  const hit = selectedDom !== null ? event?.first.find((h) => h.dom === selectedDom) : undefined
  const lab = selectedDom !== null ? domLabel(selectedDom) : null
  const litStrings = event ? new Set(event.first.map((h) => Math.floor(h.dom / 60))).size : 0
  const ice = phase === 'ice', draw = canDraw3D(), aiming = ice && event && aim !== null, hidden = ice && aim === 'guess'
  const ramp = official ? TIME_RAMPS.icecube : TIME_RAMPS.light

  return (
    <main className="ice" ref={main}>
      <div className="stage">
        {!draw ? <No3D /> : geometry && <Safe fallback={<No3D />}><Suspense fallback={<p className="loading">3Dの準備中</p>}>
          <Detector3D geometry={geometry} event={event} selected={selectedDom} showTruth={truth} aim={aiming ? aim : null} showDust={dust} ramp={ramp} view={view} phase={phase} route={route} onPick={(i) => set({ selectedDom: i })} />
        </Suspense></Safe>}
        <div className="veil" ref={veil} />
        {ice && !hidden && event?.route && <button className="mini" onClick={retrace} aria-label={`来た道をもう一度たどる: ${event.route.from}から`}>
          {draw && <span className="mini-map"><Safe fallback={null}><Suspense fallback={null}><MiniEarth route={event.route} /></Suspense></Safe></span>}
          <span className="mini-text"><b>{event.route.from}から</b><small>来た道をもう一度たどる</small></span></button>}
      </div>
      <div className="badges">
        {ice && event && <span className={`badge ${event.kind}`}>{event.kind === 'observed' ? '観測データ' : '模擬'}</span>}
        {ice ? <span className="badge plain">{geometry?.kind === 'schematic' ? '模式配置' : '実際の配置'}・増設前の86本</span> : <span className="badge plain">南極を上に描いた地球</span>}
        <Explain id={ice ? 'detector' : 'origin'} />
      </div>
      {ice ? draw && !hidden && <nav className="views" aria-label="視点">{event?.route && <button aria-pressed={!!view.route} onClick={() => look(event.view, event.route, event.centre)}>来た道を横から</button>}{VIEW_LABELS.map(([v, l]) => <button key={v} aria-pressed={!view.route && view.name === v} onClick={() => look(v)}>{l}</button>)}</nav>
        : <ol className="steps" aria-label="旅の区切り">{['生まれた場所', route.kind === 'cosmic' ? '宇宙から地球へ' : upward ? '地球の中' : '南極の空', '氷の中'].map((l, i) => <li key={l} aria-current={i === step ? 'step' : undefined}><button onClick={() => (i === 2 ? toIce() : (voyage.pause(), voyage.seek(i === 0 ? 0 : VOYAGE.depart * 1000)))}>{l}</button></li>)}</ol>}

      <div className="side" ref={side}>
      {aiming ? <AimPanel event={event} answer={aim === 'answer'} busy={busy} failed={failed} ramp={ramp} onAnswer={answer} onRetry={() => startAim(event)} onQuiz={quiz} onEnd={() => { cancel(); setFailed(null); show(event) }} /> : <aside className="panel">
        {tooHigh !== null && <div className="notice" role="status"><p>{tooHigh > 200 ? `${formatEnergy(tooHigh)}の反応は、光が多すぎてその場では計算できません（5〜200 GeV用）。高いエネルギーの見え方は、先に計算した銀河の例で見られます。` : `${formatEnergy(tooHigh)}の反応は起こり方が違い、この計算では扱えません（5〜200 GeV用）。`}</p>
          {tooHigh > 200 && <button onClick={() => choose(EXAMPLES.find((x) => x.id === 'blazar')!)}>銀河の例を見る</button>}</div>}
        <h2>どこから来た粒子を見る？</h2>
        <ul className="examples">{EXAMPLES.filter((x) => x.run.kind !== 'observed' || observed).map((x) => <li key={x.id}>
          <button disabled={!geometry} aria-pressed={shown?.id === x.id} onClick={() => choose(x)}><RouteIcon route={x.route} /><span><b>{x.title}</b><small>{x.lead}</small></span></button></li>)}</ul>
        {failed && <p className="notice" role="alert">{failed}</p>}
        <div className="quiz"><button className="primary wide" disabled={!geometry || busy} onClick={quiz}>{busy && !trip ? '光子を追跡中…' : '来た向きを当ててみる'}</button><small>向きを伏せた模擬を、光の時刻だけで調べる</small></div>
        <details className="own"><summary>自分で条件を決める</summary>
        <p className="muted">ほとんどは氷を素通りします。ここで見せるのは、反応した場合だけです。<Explain id="interaction" /></p>
        <label className="field">来る方向 <output>{own.from}</output><input type="range" min={-100} max={100} value={Math.round(cosZenith * 100)} aria-valuetext={own.from} onChange={(e) => set({ cosZenith: +e.target.value / 100 })} /></label>
        <label className="field">経度 <output>{longitude >= 0 ? '東経' : '西経'}{Math.abs(longitude)}°</output><input type="range" min={-180} max={180} step={5} value={longitude} onChange={(e) => setLongitude(+e.target.value)} /></label>
        <label className="field">反応の種類 <Explain id="shape" /><select value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>{CHANNELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="field">エネルギー <output>{formatEnergy(simE)}</output><input type="range" min={0} max={100} value={(Math.log(simE / 5) / Math.log(40)) * 100} onChange={(e) => set({ energyGeV: +(5 * 40 ** (+e.target.value / 100)).toPrecision(3) })} /></label>
        {energyGeV > 200 && <p className="muted">その場で計算できるのは200 GeVまでです。もっと高いエネルギーは、上の例で見られます。</p>}
        <label className="field">氷の透明さ <Explain id="ice" /><output>{clarity === 1 ? '実際の氷' : `${clarity}倍`}</output><input type="range" min={0.3} max={2} step={0.1} value={clarity} onChange={(e) => setClarity(+e.target.value)} /></label>
        <div className="row" role="group" aria-label="反応する場所">
          <button disabled={!geometry} aria-pressed={place === 'deepcore'} onClick={() => { setPlace('deepcore'); fire(seed, 'deepcore') }}>中心のDeepCore</button>
          <button disabled={!geometry} aria-pressed={place === 'outer'} onClick={() => { setPlace('outer'); fire(seed, 'outer') }}>外側</button><Explain id="deepcore" />
        </div>
        <button className="primary wide" disabled={!geometry || busy} onClick={() => { const s = seed + 1; setSeed(s); fire(s) }}>{busy ? '光子を追跡中…' : '反応させる'}</button>
        </details>
        <details><summary>表示の設定</summary>
          <label className="check"><input type="checkbox" checked={truth} onChange={(e) => setTruth(e.target.checked)} />模擬の正解（粒子の道すじ）を表示</label>
          <label className="check"><input type="checkbox" checked={dust} onChange={(e) => setDust(e.target.checked)} />塵の多い層を表示</label>
          <label className="check"><input type="checkbox" checked={official} onChange={(e) => setOfficial(e.target.checked)} />IceCubeで使われる配色</label>
        </details>
      </aside>}

      {ice && ((event && !hidden) || lab) && <aside className="readout">
        {lab && <section><h3>センサー {lab.string}番ストリングの{lab.om}番 <Explain id="dom" /></h3>
          <p>深さ {Math.round(depthOf(geometry!.positions[selectedDom! * 3 + 2])).toLocaleString()} m{isDeepCore(selectedDom!) ? '・DeepCore' : ''}</p>
          {hit ? <><p><b>測った値</b> 最初の光 {formatTime(hit.timeNs)} <Explain id="time" /></p><p><b>測った値</b> 光の量 {hit.charge < 10 ? +hit.charge.toFixed(1) : Math.round(hit.charge).toLocaleString()} 光電子 <Explain id="charge" /></p>
            {event?.saturated?.includes(selectedDom!) && <p className="muted">光が強すぎて、一部の時間は正しく測れていません。</p>}</> : <p className="muted">{event?.inactive?.includes(selectedDom!) ? 'この事象のとき停止していました。' : '光は届いていません。'}</p>}
        </section>}
        {event && !hidden && <section><h3>{event.title}{event.kind === 'observed' && <Explain id="glashow" />}</h3>
          {shown && <p>{shown.look}</p>}
          {event.note && <p>{event.note}</p>}
          <p>光ったセンサー {event.first.length}個、{litStrings}本のストリング</p>
          {event.truth && <p><b>模擬の正解</b> {event.truth.summary}</p>}
          <p className="muted">{event.source}</p>
          {!aiming && event.first.length >= MIN_LIGHTS && <button onClick={() => startAim(event)}>この光で方向当てをする</button>}</section>}
      </aside>}
      </div>
      {ice ? event && <Timebar ramp={ramp} event={event} /> : <VoyageBar route={route} idle={!trip && !waiting} waiting={waiting} onIce={toIce} />}
    </main>
  )
}

/** 例の一覧に添える小さな図。地球（南極が上）と来た道 */
function RouteIcon({ route }: { route: Route }) {
  const [x, y, z] = route.dir, flat = Math.hypot(x, y), L = z > 0.15 ? 2 * z * 14 : z < -0.5 ? 10 : 17
  return <svg viewBox="-22 -26 44 44" className="route-icon" aria-hidden="true"><circle r="14" fill="#123a57" stroke="#58b4e6" strokeOpacity=".6" />
    <line x1={-flat * L} y1={-14 + z * L} x2="0" y2="-14" stroke={route.estimated ? '#9ff0c0' : route.kind === 'muon' ? '#ff8b6f' : '#fff'} strokeWidth="2" />
    <circle cx={-flat * L} cy={-14 + z * L} r="3" fill={route.estimated ? '#9ff0c0' : '#ffd166'} /><rect x="-4" y="-16" width="8" height="4" fill="#8ee6ff" /></svg>
}

function Timebar({ ramp, event }: { ramp: readonly string[]; event: EventData }) {
  const [playing, setPlaying] = useState(false)
  const slider = useRef<HTMLInputElement>(null), text = useRef<HTMLOutputElement>(null), count = useRef<HTMLSpanElement>(null)
  const [rate, setRate] = useState(timeline.rate)
  useEffect(() => timeline.subscribe((t, p) => {
    if (slider.current) { slider.current.value = String((t / timeline.endNs) * 1000); slider.current.setAttribute('aria-valuetext', formatTime(t)) }
    if (text.current) text.current.textContent = formatTime(t)
    if (count.current) count.current.textContent = `${event.first.filter((h) => h.timeNs <= t).length}個が点灯`
    setPlaying(p)
  }), [event])
  const step = (d: number) => { timeline.pause(); timeline.seek(timeline.timeNs + (d * timeline.endNs) / 60) }
  return (
    <section className="timebar" aria-label="再生">
      <button className="play" onClick={() => (playing ? timeline.pause() : timeline.play())}>{playing ? '止める' : '再生'}</button>
      <button onClick={() => step(-1)} aria-label="1コマ戻る">‹</button><button onClick={() => step(1)} aria-label="1コマ進む">›</button>
      <div className="track"><i style={{ background: `linear-gradient(90deg, ${ramp.map((c, i) => `${c} ${(i / (ramp.length - 1)) * ((event.colourNs ?? event.endNs) / event.endNs) * 100}%`).join(',')})` }} />
        <input ref={slider} type="range" min={0} max={1000} step={1} defaultValue={0} aria-label="時刻" onChange={(e) => { const v = +e.target.value; timeline.pause(); timeline.seek((v / 1000) * timeline.endNs) }} />
        <div className="ends"><span>早い光</span><span ref={count} /><span>遅い光</span></div></div>
      <output ref={text} /><Explain id="time" />
      <label className="rate"><span className="sr">再生の速さ</span><select value={rate} onChange={(e) => { setRate(+e.target.value); timeline.setRate(+e.target.value) }}><option value={0.3}>遅い</option><option value={1}>標準</option><option value={3}>速い</option></select></label>
    </section>
  )
}
