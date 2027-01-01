/** 再生時刻。毎フレーム変わるのでReactの外に置き、必要な所だけが購読する。 */
type Listener = (timeNs: number, playing: boolean) => void
/** seconds: 全体を何秒で再生するか */
function createClock(seconds: number) {
  const listeners = new Set<Listener>()
  let timeNs = 0, endNs = 1000, playing = false, rate = 1, last = 0, raf = 0

  const emit = () => listeners.forEach((f) => f(timeNs, playing))
  /** 実際の1秒で進める時間 [ns] */
  const speed = () => (endNs / seconds) * rate
  function tick(now: number) {
    if (!playing) return
    timeNs = Math.min(endNs, timeNs + (speed() * Math.max(0, Math.min(100, now - last))) / 1000)
    last = now
    if (timeNs >= endNs) playing = false
    emit()
    if (playing) raf = requestAnimationFrame(tick)
  }
  return {
    get timeNs() { return timeNs },
    get endNs() { return endNs },
    get playing() { return playing },
    get rate() { return rate },
    load(end: number) { cancelAnimationFrame(raf); endNs = end; timeNs = 0; playing = false; emit() },
    play() {
      if (playing) return
      if (timeNs >= endNs) timeNs = 0
      playing = true; last = performance.now(); emit(); raf = requestAnimationFrame(tick)
    },
    pause() { playing = false; cancelAnimationFrame(raf); emit() },
    seek(t: number) { timeNs = Math.max(0, Math.min(endNs, t)); emit() },
    setRate(r: number) { rate = r; emit() },
    /** 「実時間の何倍遅いか」 */
    get slowdown() { return 1e9 / speed() },
    subscribe(f: Listener) { listeners.add(f); f(timeNs, playing); return () => { listeners.delete(f) } },
  }
}
/** 氷の中の再生。事象全体を約6秒で再生する */
export const timeline = createClock(6)
/** 生まれた場所から南極までの旅。0〜1000 */
export const voyage = createClock(9)
/** 旅の区切り（0〜1）。生まれた場所を見る → 地球を通る → 南極に近づく */
export const VOYAGE = { depart: 0.24, arrive: 0.86 } as const
/** 進んだ割合。0が生まれた場所、1が検出器 */
export const travelled = (t: number) => Math.max(0, Math.min(1, (t / 1000 - VOYAGE.depart) / (VOYAGE.arrive - VOYAGE.depart)))
