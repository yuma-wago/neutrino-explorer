import { useEffect, useRef, useState } from 'react'
import { useApp } from '../state/store.ts'
import { Explain } from './Explain.tsx'
import type { ExplainId } from '../explain/entries.ts'

/** 位置は log10(E/GeV)。10 MeV = −2、1 EeV = 9 */
type Stop = { name: string; from: number; to: number; row: number; body: string; explain: ExplainId; go?: { label: string; energyGeV: number; screen: 'journey' | 'ice' } }
const STOPS: Stop[] = [
  { name: '超新星', from: -2, to: -1.4, row: 1, body: '星が最期に爆発すると、約10 MeVのニュートリノが一度に届きます。1個ずつは見えませんが、全センサーの信号が同時に少し増えることで気づけます。', explain: 'dom' },
  { name: '振動', from: 0.7, to: 2, row: 0, body: '中心部のDeepCoreが担当します。大気で生まれたニュートリノは、地球を通る間に別の種類として見つかるようになります。ニュートリノの質量の違いを測る、もう一つの大切な目的です。', explain: 'probability', go: { label: '振動を自分で確かめる', energyGeV: 25, screen: 'journey' } },
  { name: '暗黒物質', from: 0.7, to: 5, row: 2, body: '太陽や銀河の中心に集まった暗黒物質が壊れると、ニュートリノが出るかもしれません。IceCubeはその信号を探していますが、まだ見つかっていません。', explain: 'purpose' },
  { name: '宇宙からのニュートリノ', from: 3, to: 7, row: 0, body: 'IceCubeの一番の目的です。ブラックホールの周りなどで加速された粒子が作るニュートリノを捉え、来た方向から発生源を探します。', explain: 'messenger', go: { label: '100 TeVで地球を通ってみる', energyGeV: 1e5, screen: 'journey' } },
  { name: '宇宙線（IceTop）', from: 5, to: 9, row: 1, body: '氷の表面にあるIceTopは、宇宙線が大気に当たってできる粒子のシャワーを捉えます。地下の信号と合わせ、宇宙線の正体を調べます。', explain: 'rates' },
]
const RESULTS: [string, string, string][] = [
  ['2013–14年', '宇宙から来た高エネルギーニュートリノを観測', '4.0 → 5.7シグマ'],
  ['2018年', '活動銀河TXS 0506+056が発生源の候補に', '約3シグマ'],
  ['2021年', '約6 PeVの事象。グラショー共鳴の候補', '2.3シグマ'],
  ['2022年', '活動銀河NGC 1068からのニュートリノの証拠', '4.2シグマ'],
  ['2024年', '天体から来たタウ型の候補を7個発見', '5シグマ'],
  ['2024年', '振動の精密測定（DeepCore、約15万個）', '測定'],
  ['2026年', '天の川銀河からのニュートリノ（査読前の論文）', '5.7シグマ'],
]
const X = (log: number) => 30 + ((log + 2) / 11) * 940

export function Purpose() {
  const set = useApp((s) => s.set)
  const [i, setI] = useState(3)
  const s = STOPS[i]
  const ruler = useRef<HTMLDivElement>(null)
  // 狭い画面では横に送れる。最初に一番の目的（TeV〜PeV）が見える位置にする
  useEffect(() => { const r = ruler.current; if (r) r.scrollLeft = (r.scrollWidth - r.clientWidth) * 0.72 }, [])
  return (
    <main className="purpose">
      <h2>南極の氷は、宇宙を見る望遠鏡になる</h2>
      <p>IceCubeは、光ではなくニュートリノで宇宙を見る装置です。はるか遠くの天体から届く、ほとんど何にもぶつからない粒子を、1立方キロメートルの氷で待ち受けます。<Explain id="purpose" /></p>
      <p>ニュートリノは、電気を持たない、とても軽い粒子です。体も地球も、ほとんど素通りします。電子型・ミュー型・タウ型の3種類があり、飛ぶうちに別の種類として見つかるようになることがあります。これがニュートリノ振動です。</p>
      <section><h3>はじめての人へ: まずこの3つ</h3>
        <ol className="tour">
          <li><button onClick={() => set({ screen: 'ice', exampleId: 'japan' })}><b>日本の空から1個を追う</b><span>生まれた場所から地球を抜け、南極の氷で光るまで</span></button></li>
          <li><button onClick={() => set({ screen: 'journey', energyGeV: 25, cosZenith: -1, anti: false, origin: 'air', progress: 0 })}><b>型が変わって見えるわけ</b><span>地球を通すと、ミュー型がほとんど見つからなくなる</span></button></li>
          <li><button onClick={() => set({ screen: 'ice', exampleId: 'blazar' })}><b>遠い銀河から届く1個</b><span>IceCubeの一番の目的。宇宙のどこから来たかを調べる</span></button></li>
        </ol></section>
      <section>
        <h3>エネルギーで、見えるものが変わる <Explain id="energy" /></h3>
        <div className="ruler" ref={ruler}>
          <svg viewBox="0 0 1000 190" role="group" aria-label="エネルギーごとの研究の目的">
            {STOPS.map((k, n) => {
              const x = X(k.from), w = Math.max(X(k.to) - x, 70)
              return <g key={k.name} className="stop" role="button" tabIndex={0} aria-pressed={n === i} onClick={() => setI(n)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setI(n) } }}>
                <rect x={x} y={8 + k.row * 46} width={w} height="36" rx="6" fill="#17344d" stroke="#8ed3ff55" /><text x={x + 10} y={31 + k.row * 46}>{k.name}</text></g>
            })}
            <line x1="30" x2="970" y1="156" y2="156" stroke="#9fd6f5" />
            {[[-2, '10 MeV'], [0, '1 GeV'], [3, '1 TeV'], [6, '1 PeV'], [9, '1 EeV']].map(([v, l]) => <g key={l}><line x1={X(+v)} x2={X(+v)} y1="150" y2="162" stroke="#9fd6f5" /><text x={X(+v)} y="182" textAnchor="middle">{l}</text></g>)}
          </svg>
        </div>
        <div className="stop-detail" aria-live="polite"><h3>{s.name} <Explain id={s.explain} /></h3><p>{s.body}</p>
          <div className="row">{s.go && <button className="primary" onClick={() => set({ screen: s.go!.screen, energyGeV: s.go!.energyGeV, cosZenith: -1, anti: false, origin: s.go!.energyGeV >= 1000 ? 'space' : 'air', progress: 0 })}>{s.go.label}</button>}<button onClick={() => set({ screen: 'ice' })}>検出器を見る</button></div></div>
      </section>
      <section><h3>1日の記録から、宇宙の手紙を探す <Explain id="rates" /></h3>
        <div className="sieve"><div><b>約2.3億回</b><span>1日の記録。ほとんどは宇宙線が上空で作ったミュー粒子</span></div><div><b>約275個</b><span>1日に見つかる、大気で生まれたニュートリノ</span></div><div><b>年に10個ほど</b><span>宇宙から来たと自信を持って言えるニュートリノ（選び方で変わる目安）</span></div></div></section>
      <section><h3>これまでに分かったこと <Explain id="sigma" /></h3><p className="muted">2026年12月31日時点。シグマは、偶然では起きにくい度合いです。</p>
        <table className="results"><tbody>{RESULTS.map((r) => <tr key={r[1]}>{r.map((c) => <td key={c}>{c}</td>)}</tr>)}</tbody></table></section>
    </main>
  )
}
