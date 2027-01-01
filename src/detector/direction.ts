/**
 * 光の到着時刻から、ミュー粒子が来た向きを確かめる。
 * まっすぐ走る粒子が出すチェレンコフ光が、散乱せずに届く時刻を予想として使う（考え方は arXiv:astro-ph/0407044）。
 * 丸い光（粒子の群れ）には合わない。画面でそう伝える。
 */
import { COS_CHERENKOV, C_M_PER_NS, N_GROUP, type V3 } from './photons.ts'
import type { Geometry } from './geometry.ts'

/**
 * 飛跡から1 m離れるごとの遅れを、粒子の進む距離に直した値。光の角度は位相の屈折率、
 * 速さは群の屈折率で決まるので (n群 − cosθ)/sinθ = 0.917。2つを同じとみなす tanθ では50 mで約9 nsずれる。
 */
export const DELAY_PER_M = (N_GROUP - COS_CHERENKOV) / Math.sqrt(1 - COS_CHERENKOV ** 2)
/** これより少ない光では、向きを比べても意味がない */
export const MIN_LIGHTS = 8
/** 予想と合ったとみなす幅 [ns]。このアプリの模擬で、正しい向きを選びやすい値にした */
export const MATCH_NS = 60
/** 明るい順に使う数。飛跡に近いセンサーほど明るく、散乱の遅れが小さい */
const USED = 60

/** 測った光。位置 [m]、最初の光の時刻 [ns]、光の量 [光電子] */
export type Light = { pos: V3; timeNs: number; charge: number }
/** predictedNs は lights と同じ順番。match は時刻の合い具合で、すべてぴったりなら1 */
export type Fit = { at: V3; predictedNs: number[]; match: number }

/** 向きを比べるのに使う光を、明るい順に選ぶ */
export const lightsOf = (first: readonly { dom: number; timeNs: number; charge: number }[], g: Geometry): Light[] =>
  [...first].sort((a, b) => b.charge - a.charge).slice(0, USED).map((h) => ({ pos: [g.positions[h.dom * 3], g.positions[h.dom * 3 + 1], g.positions[h.dom * 3 + 2]], timeNs: h.timeNs, charge: h.charge }))

/** 点 at を時刻0に通り、dir へ進む粒子の光が、pos に直接届く時刻 [ns] */
export function directTimeNs(pos: V3, at: V3, dir: V3): number {
  const x = pos[0] - at[0], y = pos[1] - at[1], z = pos[2] - at[2]
  const along = x * dir[0] + y * dir[1] + z * dir[2], off = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along))
  return (along + off * DELAY_PER_M) / C_M_PER_NS
}
/** 光1個の合い具合。散乱で遅れることはあるが、予想より早くは届かないので、早すぎる側を厳しくする */
export const closeness = (lateNs: number): number => 1 / (1 + (lateNs / (lateNs < 0 ? MATCH_NS / 2 : MATCH_NS)) ** 2)

const cross = (p: V3, r: V3): V3 => [p[1] * r[2] - p[2] * r[1], p[2] * r[0] - p[0] * r[2], p[0] * r[1] - p[1] * r[0]]
export const centreOf = (lights: readonly Light[]): V3 => {
  const q = lights.reduce((s, l) => s + l.charge, 0)
  return [0, 1, 2].map((k) => lights.reduce((s, l) => s + l.charge * l.pos[k], 0) / q) as V3
}
/** 向きを1つ決めたとき、時刻がいちばん合う飛跡の位置と時刻を探す。位置は選ばせず、向きだけを比べるため。 */
export function fitAlong(lights: readonly Light[], dir: V3): Fit {
  if (lights.length < MIN_LIGHTS) throw new RangeError(`光ったセンサーが${MIN_LIGHTS}個以上ないと、向きは比べられません`)
  const centre = centreOf(lights), u0 = cross(dir, Math.abs(dir[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]), n = Math.hypot(...u0)
  const u = u0.map((c) => c / n) as V3, w = cross(dir, u)
  const points = lights.map((l) => {
    const r = l.pos.map((c, k) => c - centre[k]), dot = (v: V3) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]
    // 1個だけとても明るいセンサーに引っぱられないよう、重みに上限を付ける
    return { a: dot(u), b: dot(w), late: l.timeNs - dot(dir) / C_M_PER_NS, weight: Math.sqrt(Math.min(l.charge, 25)) }
  })
  const total = points.reduce((s, p) => s + p.weight, 0), slow = DELAY_PER_M / C_M_PER_NS
  const score = (i: number, j: number, t: number) => points.reduce((s, p) => s + p.weight * closeness(p.late - t - Math.hypot(p.a - i, p.b - j) * slow), 0) / total
  const start = points.map((p) => p.late - Math.hypot(p.a, p.b) * slow).sort((a, b) => a - b)
  let best = { i: 0, j: 0, t: 0, match: -1 }
  // 山が複数あるので、時刻の出発点を3つ試す
  for (const f of [0.1, 0.3, 0.5]) {
    let i = 0, j = 0, t = start[Math.floor(f * (start.length - 1))], match = score(i, j, t)
    for (let step = 40; step >= 1.25; ) {
      let moved = false
      for (const [di, dj, dt] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 3], [0, 0, -3]]) {
        const next = score(i + di * step, j + dj * step, t + dt * step)
        if (next > match + 1e-9) { match = next; i += di * step; j += dj * step; t += dt * step; moved = true }
      }
      if (!moved) step /= 2
    }
    if (match > best.match) best = { i, j, t, match }
  }
  const at = centre.map((c, k) => c + best.i * u[k] + best.j * w[k]) as V3
  return { at, match: best.match, predictedNs: lights.map((l) => best.t + directTimeNs(l.pos, at, dir)) }
}
export const angleDeg = (a: V3, b: V3): number => (Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 180) / Math.PI
