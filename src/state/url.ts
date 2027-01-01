/** 画面と条件を URL の # の後ろに残す。再読み込みや「戻る」で場所を失わず、リンクも送れる。 */
import { EXAMPLES } from '../detector/examples.ts'
import type { State } from './store.ts'

type Place = Pick<State, 'screen' | 'exampleId' | 'energyGeV' | 'cosZenith' | 'anti' | 'origin'>
export function formatHash(s: Place): string {
  if (s.screen === 'purpose') return '#purpose'
  if (s.screen === 'ice' && s.exampleId) return `#ice/${s.exampleId}`
  return `#${s.screen}?e=${s.energyGeV}&cz=${s.cosZenith}${s.anti ? '&anti=1' : ''}${s.origin === 'space' ? '&from=space' : ''}`
}
/** 読めない値は捨てる。URLは誰でも書き換えられるため */
export function parseHash(hash: string): Partial<Place> {
  const m = /^#(purpose|journey|ice)(?:\/(\w+))?(?:\?(.*))?$/.exec(hash)
  if (!m) return {}
  const out: Partial<Place> = { screen: m[1] as Place['screen'], exampleId: m[1] === 'ice' && EXAMPLES.some((x) => x.id === m[2]) ? m[2] : null }
  if (m[3] === undefined) return out
  const q = new URLSearchParams(m[3]), e = Number(q.get('e') ?? NaN), cz = Number(q.get('cz') ?? NaN)
  if (e >= 1 && e <= 1e7) out.energyGeV = e
  if (cz >= -1 && cz <= 1) out.cosZenith = cz
  out.anti = q.get('anti') === '1'; out.origin = q.get('from') === 'space' ? 'space' : 'air'
  return out
}

/** 画面や例を変えたら履歴を1つ増やし、つまみの変化は今の履歴を書き換える */
export function syncUrl(app: { getState: () => State; subscribe: (f: (s: State) => void) => () => void }) {
  const head = (h: string) => h.split('?')[0] || '#purpose'
  let pending: string | null = null, timer = 0
  const flush = () => { clearTimeout(timer); if (pending !== null && pending !== location.hash) history.replaceState(null, '', pending); pending = null }
  app.subscribe((s) => {
    const next = formatHash(s)
    if (head(next) !== head(pending ?? location.hash)) { flush(); history.pushState(null, '', next); return }
    if (next === (pending ?? location.hash)) return
    // Safariは短い時間に何度も書き換えるとエラーにするので、まとめる
    pending = next; clearTimeout(timer); timer = window.setTimeout(flush, 250)
  })
  addEventListener('popstate', () => {
    clearTimeout(timer); pending = null
    const place = parseHash(location.hash), now = app.getState(), screen = place.screen ?? 'purpose', exampleId = place.exampleId ?? null
    const moved = (place.energyGeV ?? now.energyGeV) !== now.energyGeV || (place.cosZenith ?? now.cosZenith) !== now.cosZenith || (place.anti ?? now.anti) !== now.anti
    now.set({ ...place, screen, exampleId, explainId: null, ...(moved ? { progress: 0 } : {}), ...(screen === 'ice' && !exampleId && now.event?.exampleId ? { event: null, aim: null } : {}) })
  })
}
