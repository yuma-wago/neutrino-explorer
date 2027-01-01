/**
 * 3種類のニュートリノの振動。地球内部の電子による物質効果を含む。
 *
 * 状態ベクトルを区間ごとに exp(-iHx) で進める。H は区間内で一定とし、
 * 固有値から厳密に指数関数を作る。数値の近似は「密度を区間ごとに一定とみなす」点だけ。
 */
import { pathSegments, type PathSegment } from './earth.ts'

/** Δm²[eV²]·L[km]/E[GeV] を sin² の引数に直す係数 1/(4ħc) */
export const PHASE_COEFF = 1.2669326794
/** 物質ポテンシャル: A[eV²] = MATTER_COEFF · Ye · ρ[g/cm³] · E[GeV] */
export const MATTER_COEFF = 1.526493231e-4

export type OscParams = {
  id: string; source: string
  sin2_12: number; sin2_13: number; sin2_23: number; deltaDeg: number; dm21: number; dm31: number
}
export const NUFIT_70_NO: OscParams = {
  id: 'NuFIT 7.0 標準順序', source: 'http://www.nu-fit.org/?q=node/311',
  sin2_12: 0.3038, sin2_13: 0.02237, sin2_23: 0.48, deltaDeg: 211, dm21: 7.449e-5, dm31: 2.506e-3,
}

export type C = { re: number; im: number }
type Vec3 = [C, C, C]
type Mat3 = [Vec3, Vec3, Vec3]
export type Flavor = 0 | 1 | 2 // 電子, ミュー, タウ
export type Probs = [number, number, number]

const c = (re: number, im = 0): C => ({ re, im })
const mul = (a: C, b: C): C => c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re)
const add = (a: C, b: C): C => c(a.re + b.re, a.im + b.im)
const conj = (a: C): C => c(a.re, -a.im)
const scale = (a: C, k: number): C => c(a.re * k, a.im * k)
export const abs2 = (a: C): number => a.re * a.re + a.im * a.im

/** 混合行列 (PDGの規約)。行がフレーバー、列が質量状態。反ニュートリノは複素共役。 */
export function mixingMatrix(p: OscParams, anti = false): Mat3 {
  const [s12, s13, s23] = [p.sin2_12, p.sin2_13, p.sin2_23].map(Math.sqrt)
  const [c12, c13, c23] = [p.sin2_12, p.sin2_13, p.sin2_23].map((x) => Math.sqrt(1 - x))
  const d = ((anti ? -1 : 1) * p.deltaDeg * Math.PI) / 180
  const e = c(Math.cos(d), Math.sin(d))
  return [
    [c(c12 * c13), c(s12 * c13), scale(conj(e), s13)],
    [add(c(-s12 * c23), scale(e, -c12 * s23 * s13)), add(c(c12 * c23), scale(e, -s12 * s23 * s13)), c(s23 * c13)],
    [add(c(s12 * s23), scale(e, -c12 * c23 * s13)), add(c(-c12 * s23), scale(e, -s12 * c23 * s13)), c(c23 * c13)],
  ]
}

/** 真空中の質量二乗行列（フレーバー基底）[eV²] */
function vacuumMatrix(U: Mat3, p: OscParams): Mat3 {
  const m = [0, p.dm21, p.dm31]
  return [0, 1, 2].map((a) =>
    [0, 1, 2].map((b) => [0, 1, 2].reduce((s, i) => add(s, scale(mul(U[a][i], conj(U[b][i])), m[i])), c(0)))) as Mat3
}

/** 3×3エルミート行列の固有値（三角関数による厳密解） */
function eigenvalues(M: Mat3): [number, number, number] {
  const [a, b, d] = [M[0][0].re, M[1][1].re, M[2][2].re]
  const off = abs2(M[0][1]) + abs2(M[0][2]) + abs2(M[1][2])
  const q = (a + b + d) / 3
  const p2 = (a - q) ** 2 + (b - q) ** 2 + (d - q) ** 2 + 2 * off
  const p = Math.sqrt(p2 / 6)
  if (p === 0) return [q, q, q]
  const [A, B, D] = [(a - q) / p, (b - q) / p, (d - q) / p]
  const [x, y, z] = [scale(M[0][1], 1 / p), scale(M[0][2], 1 / p), scale(M[1][2], 1 / p)]
  const det = A * B * D + 2 * mul(mul(x, z), conj(y)).re - A * abs2(z) - B * abs2(y) - D * abs2(x)
  const phi = Math.acos(Math.max(-1, Math.min(1, det / 2))) / 3
  const e1 = q + 2 * p * Math.cos(phi)
  const e3 = q + 2 * p * Math.cos(phi + (2 * Math.PI) / 3)
  return [e1, 3 * q - e1 - e3, e3]
}

const matVec = (M: Mat3, v: Vec3): Vec3 => [0, 1, 2].map((a) => add(add(mul(M[a][0], v[0]), mul(M[a][1], v[1])), mul(M[a][2], v[2]))) as Vec3

/**
 * exp(-i·k·M)·v をニュートンの補間の形で計算する。固有値が等しくても割り算が壊れない
 * （質量の差や混合を0にする場合に必要）。lam は大きい順。
 */
function evolve(M: Mat3, lam: [number, number, number], k: number, v: Vec3): Vec3 {
  const shifted = (u: Vec3, l: number): Vec3 => {
    const w = matVec(M, u)
    return [0, 1, 2].map((a) => c(w[a].re - l * u[a].re, w[a].im - l * u[a].im)) as Vec3
  }
  const phase = (x: number): C => c(Math.cos(k * x), -Math.sin(k * x))
  // 差分商 (f(a)−f(b))/(a−b)、f(x)=exp(−ikx)
  const slope = (a: number, b: number): C => { const h = (k * (a - b)) / 2; return mul(phase((a + b) / 2), c(0, -k * (h === 0 ? 1 : Math.sin(h) / h))) }
  const [a, b, d] = lam, spread = a - d
  const ab = slope(a, b), bd = slope(b, d)
  const curve = spread === 0 ? scale(phase(a), (-k * k) / 2) : scale(add(ab, scale(bd, -1)), 1 / spread)
  const v1 = shifted(v, a), v2 = shifted(v1, b), f = phase(a)
  return [0, 1, 2].map((i) => add(add(mul(f, v[i]), mul(ab, v1[i])), mul(curve, v2[i]))) as Vec3
}

export type OscInput = {
  energyGeV: number; anti?: boolean; params?: OscParams; from?: Flavor
  /**
   * 地球を通る場合は cosZenith、真空の場合は vacuumKm、密度が分かっている経路は segments を渡す。
   * 加速器からの短い経路（約390 km未満）に cosZenith を使わないこと。PREMの一番上は海水なので、岩盤の密度にならない。
   */
  path: { cosZenith: number; stepKm?: number } | { vacuumKm: number } | { segments: readonly PathSegment[] }
}

function check(i: OscInput) {
  if ('segments' in i.path) {
    let end = 0
    if (!i.path.segments.length) throw new RangeError('経路に区間がありません')
    for (const s of i.path.segments) {
      if (![s.fromKm, s.lengthKm, s.density, s.ye].every((n) => Number.isFinite(n) && n >= 0) || Math.abs(s.fromKm - end) > 1e-6) throw new RangeError('経路の区間が負、有限でない、またはつながっていません')
      end = s.fromKm + s.lengthKm
    }
  }
  const nums = [i.energyGeV, 'segments' in i.path ? 0 : 'vacuumKm' in i.path ? i.path.vacuumKm : i.path.cosZenith]
  if (nums.some((n) => !Number.isFinite(n))) throw new RangeError('入力は有限の数でなければなりません')
  if (i.energyGeV <= 0) throw new RangeError('エネルギーは正でなければなりません')
  if ('segments' in i.path) return
  if ('vacuumKm' in i.path ? i.path.vacuumKm < 0 : Math.abs(i.path.cosZenith) > 1) throw new RangeError('経路が範囲外です')
}

const segmentsOf = (i: OscInput): readonly PathSegment[] =>
  'segments' in i.path ? i.path.segments : 'vacuumKm' in i.path ? [{ fromKm: 0, lengthKm: i.path.vacuumKm, density: 0, ye: 0 }] : pathSegments(i.path.cosZenith, i.path.stepKm)

export type PathSample = {
  km: number; probs: Probs
  /** ミュー型として測定される振幅を、質量状態1,2,3の寄与に分けたもの。3つを足すと振幅全体になる。 */
  arrows: [C, C, C]
  /** 同じ分け方をタウ型の振幅に行ったもの */
  arrowsTau: [C, C, C]
}

/** 経路に沿って状態を進め、samples 個に分けた各点の確率と矢印を返す（始点と終点を含む） */
export function propagate(i: OscInput, samples = 1): PathSample[] {
  check(i)
  const p = i.params ?? NUFIT_70_NO
  const U = mixingMatrix(p, i.anti)
  const H0 = vacuumMatrix(U, p)
  const segs = segmentsOf(i)
  const total = segs.reduce((s, x) => s + x.lengthKm, 0)
  let v: Vec3 = [c(0), c(0), c(0)]
  v[i.from ?? 1] = c(1)
  const record = (km: number, w: Vec3): PathSample => {
    const mass = [0, 1, 2].map((m) => [0, 1, 2].reduce((s, a) => add(s, mul(conj(U[a][m]), w[a])), c(0)))
    return {
      km, probs: w.map(abs2) as Probs,
      arrows: mass.map((x, m) => mul(U[1][m], x)) as [C, C, C],
      arrowsTau: mass.map((x, m) => mul(U[2][m], x)) as [C, C, C],
    }
  }
  const out = [record(0, v)]
  let next = 1
  const unit = (2 * PHASE_COEFF) / i.energyGeV
  for (const s of segs) {
    const A = (i.anti ? -1 : 1) * MATTER_COEFF * s.ye * s.density * i.energyGeV
    const M = H0.map((row) => [...row]) as Mat3
    M[0][0] = c(M[0][0].re + A)
    const lam = eigenvalues(M)
    const end = s.fromKm + s.lengthKm
    while (next < samples && (next * total) / samples <= end) {
      const km = (next * total) / samples
      out.push(record(km, evolve(M, lam, unit * (km - s.fromKm), v)))
      next++
    }
    v = evolve(M, lam, unit * s.lengthKm, v)
  }
  out.push(record(total, v))
  return out
}

/** 検出地点での確率 [電子型, ミュー型, タウ型] */
export const probabilities = (i: OscInput): Probs => propagate(i).at(-1)!.probs

/** 教科書の2種類の近似（真空）。説明と検算のために残す。 */
export function twoFlavorSurvival(km: number, energyGeV: number, sin2_2theta = 1, dm2 = 2.45e-3, coeff = 1.267): number {
  if (!(energyGeV > 0) || !(km >= 0) || !Number.isFinite(km) || !Number.isFinite(energyGeV)) throw new RangeError('入力が範囲外です')
  return 1 - sin2_2theta * Math.sin((coeff * dm2 * km) / energyGeV) ** 2
}
