/**
 * チェレンコフ光の光子を1個ずつ追い、どのDOMがいつ光を受けるかを求める。
 * 方法と定数は IceCube の光子伝播計算 (arXiv:1301.5361 §5, 付録B・C) に従う。
 *
 * 省いているもの: 氷の層の傾き、方向による散乱の違い、波長ごとの差（400 nmで代表）、電子回路の応答。
 */
import { ICE_TABLE } from './iceTable.ts'
import { DOM_RADIUS_M, ORIGIN_DEPTH_M, type Geometry } from './geometry.ts'
import { gamma, gaussian, poisson, type Rng } from '../physics/random.ts'
import { C_M_PER_NS, type Emitter, type V3 } from '../physics/types.ts'
export { C_M_PER_NS, type Emitter, type V3 } from '../physics/types.ts'

export const N_PHASE = 1.3195, N_GROUP = 1.356
export const COS_CHERENKOV = 1 / N_PHASE
/** 1 mの飛跡が出す光子のうち、DOMの感度（正面入射）を掛けて残る数 */
const PHOTONS_PER_M = 2450
/** ケーブルの影 0.9 × 信号のしきい値 0.85 */
const DOM_LOSS = 0.9 * 0.85
const G = 0.9, F_SL = 0.45
/** DOMを大きく描いて計算し、光子の数をその分減らす。IceCubeの計算でも5〜16倍を使う。 */
const OVERSIZE = 5
/** 角度感度（hole iceを含む）。図7を目で読み取った値。横軸は −1 から 1 まで 0.1 刻み。 */
const ANGULAR = [0.005, 0.006, 0.02, 0.05, 0.09, 0.125, 0.15, 0.175, 0.21, 0.27, 0.34, 0.41, 0.47, 0.53, 0.6, 0.68, 0.75, 0.79, 0.75, 0.53, 0.26]

export type Hit = { dom: number; timeNs: number }
export type PhotonResult = { hits: Hit[]; photons: number }

export function angularSensitivity(cosEta: number): number {
  const x = Math.min(19.999, Math.max(0, (cosEta + 1) * 10)), i = Math.floor(x)
  return ANGULAR[i] + (ANGULAR[i + 1] - ANGULAR[i]) * (x - i)
}

function rotate(d: V3, cosT: number, phi: number): V3 {
  const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT)), [x, y, z] = d
  const cp = Math.cos(phi) * sinT, sp = Math.sin(phi) * sinT
  if (Math.abs(z) > 0.99999) return [cp, sp, cosT * Math.sign(z)]
  const r = Math.sqrt(1 - z * z)
  const v: V3 = [cosT * x + (cp * x * z - sp * y) / r, cosT * y + (cp * y * z + sp * x) / r, cosT * z - cp * r]
  const n = 1 / Math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2)
  return [v[0] * n, v[1] * n, v[2] * n]
}

function scatterCos(rng: Rng): number {
  if (rng() < F_SL) return 2 * rng() ** ((1 - G) / (1 + G)) - 1
  const s = 2 * rng() - 1
  return (1 + G * G - ((1 - G * G) / (1 + G * s)) ** 2) / (2 * G)
}

/** 二次粒子の向きの広がり: dl/dx ~ exp(−b xᵃ)·xᵃ⁻¹, x = 1−cosθ */
function showerCos(rng: Rng): number {
  const a = 0.39, b = 2.61
  return 1 - (-Math.log(1 - rng() * (1 - Math.exp(-b * 2 ** a))) / b) ** (1 / a)
}

const RHO = 0.9216
/** 発光に効く飛跡の長さ [m] */
export function cascadeTrackLength(type: 'em' | 'hadronic', e: number, rng?: Rng): number {
  const em = 5.21 * (0.924 / RHO) * e
  if (type === 'em' || e <= 0) return em
  const mean = Math.max(0, 1 - (Math.max(e, 0.5) / 0.399) ** -0.13 * (1 - 0.467))
  if (!rng || e < 1.5) return em * mean
  return em * Math.min(1, Math.max(0, mean + gaussian(rng) * mean * 0.379 * Math.log10(e) ** -1.16))
}

type StringIndex = { cell: number; min: number; n: number; cells: number[][]; xy: Float64Array; reach: number }
const indexCache = new WeakMap<Geometry, StringIndex>()
function stringIndex(g: Geometry): StringIndex {
  const cached = indexCache.get(g)
  if (cached) return cached
  const cell = 15, min = -700, n = 94, reach = 11
  const cells: number[][] = Array.from({ length: n * n }, () => [])
  const count = g.positions.length / 180, xy = new Float64Array(count * 2)
  for (let s = 0; s < count; s++) {
    const x = (xy[2 * s] = g.positions[s * 180]), y = (xy[2 * s + 1] = g.positions[s * 180 + 1])
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const dx = Math.max(min + i * cell - x, x - min - (i + 1) * cell, 0), dy = Math.max(min + j * cell - y, y - min - (j + 1) * cell, 0)
      if (dx * dx + dy * dy < reach * reach) cells[i * n + j].push(s)
    }
  }
  const out = { cell, min, n, cells, xy, reach }
  indexCache.set(g, out)
  return out
}

const LAYERS = ICE_TABLE.length
const invScatter = Float64Array.from(ICE_TABLE, (r) => 1 / (r[1] * (1 - G)))
const invAbsorb = Float64Array.from(ICE_TABLE, (r) => 1 / r[2])
const TOP = ICE_TABLE[0][0]
const layerOf = (depth: number) => Math.min(LAYERS - 1, Math.max(0, Math.round((depth - TOP) / 10)))

/** clarity は散乱長と吸収長に掛ける倍率。1 が実際の氷。 */
export function simulatePhotons(emitters: readonly Emitter[], g: Geometry, rng: Rng, clarity = 1): PhotonResult {
  const index = stringIndex(g), P = g.positions, R = DOM_RADIUS_M * OVERSIZE, R2 = R * R
  const hits: Hit[] = []
  let photons = 0

  const track = (px: number, py: number, pz: number, dir: V3, t0: number) => {
    let absorb = -Math.log(1 - rng()) * clarity, scatter = -Math.log(1 - rng()) * clarity
    let [dx, dy, dz] = dir, path = 0
    while (absorb > 0) {
      const depth = ORIGIN_DEPTH_M - pz, L = layerOf(depth)
      if (pz > 620 || pz < -700 || Math.abs(px) > 690 || Math.abs(py) > 690) return
      // 層の境目、次の散乱、吸収、10 m のうち最も近いところまで直進する
      let step = 10
      if (dz !== 0) {
        const edge = TOP + (L + (dz < 0 ? 0.5 : -0.5)) * 10
        const toEdge = (edge - depth) / -dz
        if (toEdge > 0) step = Math.min(step, toEdge + 1e-6)
      }
      const toScatter = scatter / invScatter[L], toAbsorb = absorb / invAbsorb[L]
      const scatters = toScatter <= step && toScatter < toAbsorb
      step = Math.min(step, toScatter, toAbsorb)

      const ci = Math.floor((px + step * dx * 0.5 - index.min) / index.cell), cj = Math.floor((py + step * dy * 0.5 - index.min) / index.cell)
      const near = ci >= 0 && cj >= 0 && ci < index.n && cj < index.n ? index.cells[ci * index.n + cj] : []
      for (const s of near) {
        const ax = index.xy[2 * s] - px, ay = index.xy[2 * s + 1] - py
        const h2 = dx * dx + dy * dy, u = h2 > 0 ? Math.min(step, Math.max(0, (ax * dx + ay * dy) / h2)) : 0
        if ((ax - u * dx) ** 2 + (ay - u * dy) ** 2 > R2) continue
        const zLow = Math.min(pz, pz + step * dz) - R, zHigh = Math.max(pz, pz + step * dz) + R
        for (let k = 0, i = s * 60; k < 60; k++, i++) {
          const z = P[i * 3 + 2]
          if (z < zLow || z > zHigh) continue
          const bx = P[i * 3] - px, by = P[i * 3 + 1] - py, bz = z - pz
          const along = bx * dx + by * dy + bz * dz
          if (along < 0 || along > step || bx * bx + by * by + bz * bz - along * along > R2) continue
          // PMTは下向き。上へ進む光（dz=1）が正面から入る。
          if (rng() < (g.efficiency[i] / 1.35) * angularSensitivity(dz))
            hits.push({ dom: i, timeNs: t0 + ((path + along) * N_GROUP) / C_M_PER_NS + 2 * gaussian(rng) })
        }
      }
      px += step * dx; py += step * dy; pz += step * dz; path += step
      absorb -= step * invAbsorb[L]
      scatter -= step * invScatter[L]
      if (scatters || scatter <= 0) {
        ;[dx, dy, dz] = rotate([dx, dy, dz], scatterCos(rng), 2 * Math.PI * rng())
        scatter = -Math.log(1 - rng()) * clarity
      }
    }
  }

  // 高感度センサー(1.35)を上限に光子を作り、受けるときに感度の比で間引く
  const perMetre = (PHOTONS_PER_M * DOM_LOSS * 1.35) / OVERSIZE ** 2
  for (const e of emitters) {
    if (e.type === 'muon') {
      const extra = 0.188 + 0.0206 * Math.log(Math.max(1, e.energyGeV))
      const n = poisson(rng, perMetre * e.lengthM * (1 + extra))
      photons += n
      for (let k = 0; k < n; k++) {
        const s = rng() * e.lengthM
        const axis = rng() * (1 + extra) < 1 ? e.dir : rotate(e.dir, showerCos(rng), 2 * Math.PI * rng())
        track(e.pos[0] + s * e.dir[0], e.pos[1] + s * e.dir[1], e.pos[2] + s * e.dir[2],
          rotate(axis, COS_CHERENKOV, 2 * Math.PI * rng()), e.timeNs + s / C_M_PER_NS)
      }
    } else {
      const n = poisson(rng, perMetre * cascadeTrackLength(e.type, e.energyGeV, rng))
      photons += n
      const lnE = Math.log(Math.max(1, e.energyGeV))
      const [a, b] = e.type === 'em' ? [2.03 + 0.604 * lnE, 0.633] : [1.49 + 0.359 * lnE, 0.772]
      for (let k = 0; k < n; k++) {
        const s = ((0.358 / RHO) * gamma(rng, a)) / b
        track(e.pos[0] + s * e.dir[0], e.pos[1] + s * e.dir[1], e.pos[2] + s * e.dir[2],
          rotate(rotate(e.dir, showerCos(rng), 2 * Math.PI * rng()), COS_CHERENKOV, 2 * Math.PI * rng()), e.timeNs + s / C_M_PER_NS)
      }
    }
  }
  return { hits: hits.sort((x, y) => x.timeNs - y.timeNs), photons }
}
