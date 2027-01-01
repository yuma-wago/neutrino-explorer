import { useEffect, useRef } from 'react'
import { explainContext } from '../explain/context.ts'
import { useApp } from '../state/store.ts'
import { EXPLANATIONS, STATUS, type ExplainId } from '../explain/entries.ts'

/** 押した ?。閉じたらここへ戻る */
let opener: HTMLElement | null = null

export function Explain({ id }: { id: ExplainId }) {
  const set = useApp((s) => s.set)
  return <button type="button" className="why" aria-label={`説明: ${EXPLANATIONS[id].title}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); opener = e.currentTarget; set({ explainId: id, explainLeft: opener.getBoundingClientRect().left > innerWidth / 2 }) }}>?</button>
}

export function ExplainPanel() {
  const state = useApp()
  const ref = useRef<HTMLElement>(null)
  const id = state.explainId as ExplainId | null, open = id !== null, set = state.set
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') set({ explainId: null }) }
    addEventListener('keydown', esc)
    return () => { removeEventListener('keydown', esc); if (opener?.isConnected) opener.focus({ preventScroll: true }) }
  }, [open, set])
  useEffect(() => { if (id) { ref.current?.focus({ preventScroll: true }); ref.current?.scrollTo(0, 0) } }, [id])
  if (!id) return null
  const e = EXPLANATIONS[id], context = explainContext(state), live = e.live?.(context) ?? []
  return (
    <aside className={`explain${state.explainLeft ? ' left' : ''}`} ref={ref} tabIndex={-1} role="dialog" aria-label={e.title}>
      <header><span className={`status s-${e.status}`}>{STATUS[e.status]}</span><button className="close" onClick={() => state.set({ explainId: null })} aria-label="説明を閉じる">×</button></header>
      <h2>{e.title}</h2>
      <p className="lead">{e.what}</p>
      <h3>なぜ大事？</h3><p>{e.why}</p>
      <h3>どうして分かる？</h3><p>{e.how}</p>
      {(e.formula || live.length > 0) && (
        <details key={id}><summary>計算を見る</summary>
          {e.formula && <><p className="formula">{e.formula.text}</p><dl>{e.formula.terms.map(([s, m]) => <div key={s}><dt>{s}</dt><dd>{m}</dd></div>)}</dl></>}
          {live.length > 0 && <div className="live"><h4>いまの条件では<small>{context.label}</small></h4>{live.map((l) => <p key={l}>{l}</p>)}</div>}
        </details>
      )}
      {e.limits && <p className="limits"><b>この計算の限界</b> {e.limits}</p>}
      {e.related && <nav aria-label="関連する説明">{e.related.map((r) => <button key={r} onClick={() => state.set({ explainId: r })}>{EXPLANATIONS[r].title}</button>)}</nav>}
      <footer>出典: {e.sources.map(([label, url]) => <a key={url} href={url} target="_blank" rel="noreferrer">{label}</a>)}</footer>
    </aside>
  )
}
