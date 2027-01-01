/** 地球の形と密度。PREM (Dziewonski & Anderson 1981) の多項式を使う。 */
export const EARTH_RADIUS_KM = 6371

type Shell = { outerKm: number; coeff: readonly [number, number, number, number]; name: EarthLayerName }
export type EarthLayerName = '内核' | '外核' | 'マントル' | '地殻と海'

const PREM: readonly Shell[] = [
  { outerKm: 1221.5, coeff: [13.0885, 0, -8.8381, 0], name: '内核' },
  { outerKm: 3480, coeff: [12.5815, -1.2638, -3.6426, -5.5281], name: '外核' },
  { outerKm: 5701, coeff: [7.9565, -6.4761, 5.5283, -3.0807], name: 'マントル' },
  { outerKm: 5771, coeff: [5.3197, -1.4836, 0, 0], name: 'マントル' },
  { outerKm: 5971, coeff: [11.2494, -8.0298, 0, 0], name: 'マントル' },
  { outerKm: 6151, coeff: [7.1089, -3.8045, 0, 0], name: 'マントル' },
  { outerKm: 6346.6, coeff: [2.691, 0.6924, 0, 0], name: 'マントル' },
  { outerKm: 6356, coeff: [2.9, 0, 0, 0], name: '地殻と海' },
  { outerKm: 6368, coeff: [2.6, 0, 0, 0], name: '地殻と海' },
  { outerKm: 6371, coeff: [1.02, 0, 0, 0], name: '地殻と海' },
]

const shellAt = (rKm: number): Shell => PREM.find((s) => rKm <= s.outerKm) ?? PREM[PREM.length - 1]

/** 密度 [g/cm³] */
export function densityAt(rKm: number): number {
  const [a, b, c, d] = shellAt(rKm).coeff
  const x = rKm / EARTH_RADIUS_KM
  return a + b * x + c * x * x + d * x * x * x
}
export const layerAt = (rKm: number): EarthLayerName => shellAt(rKm).name
/** 核子1個あたりの電子の数 */
export const electronFraction = (rKm: number): number => (rKm <= 3480 ? 0.466 : 0.494)

/** 地表の検出器に、天頂角の余弦 cosZenith の方向から届くまでの地球内の距離 [km] */
export const chordLengthKm = (cosZenith: number): number => (cosZenith < 0 ? -2 * EARTH_RADIUS_KM * cosZenith : 0)

/** 経路上の位置（入口からの距離 s）の、地球中心からの距離 [km] */
export function radiusOnPath(cosZenith: number, sKm: number): number {
  const half = chordLengthKm(cosZenith) / 2
  const impact2 = EARTH_RADIUS_KM ** 2 * (1 - cosZenith ** 2)
  return Math.sqrt(impact2 + (sKm - half) ** 2)
}

export type PathSegment = { fromKm: number; lengthKm: number; density: number; ye: number }

const cache = new Map<string, PathSegment[]>()
/** 経路を層の境界で区切り、各区間の中央の密度を使う。stepKm は1区間の最大長。 */
export function pathSegments(cosZenith: number, stepKm = 50): PathSegment[] {
  const key = `${cosZenith}|${stepKm}`
  const hit = cache.get(key)
  if (hit) return hit
  const total = chordLengthKm(cosZenith)
  const half = total / 2
  const impact2 = EARTH_RADIUS_KM ** 2 * (1 - cosZenith ** 2)
  const cuts = new Set<number>([0, total])
  for (const s of PREM) {
    const h2 = s.outerKm ** 2 - impact2
    if (h2 > 0) for (const c of [half - Math.sqrt(h2), half + Math.sqrt(h2)]) if (c > 0 && c < total) cuts.add(c)
  }
  const edges = [...cuts].sort((a, b) => a - b)
  const out: PathSegment[] = []
  for (let i = 1; i < edges.length; i++) {
    const n = Math.max(1, Math.ceil((edges[i] - edges[i - 1]) / stepKm))
    const len = (edges[i] - edges[i - 1]) / n
    for (let k = 0; k < n; k++) {
      const from = edges[i - 1] + k * len
      const r = radiusOnPath(cosZenith, from + len / 2)
      out.push({ fromKm: from, lengthKm: len, density: densityAt(r), ye: electronFraction(r) })
    }
  }
  if (cache.size > 64) cache.clear()
  cache.set(key, out)
  return out
}

/** 経路に沿った物質の厚み（柱密度）[g/cm²] */
export const columnDepth = (cosZenith: number): number =>
  pathSegments(cosZenith).reduce((sum, s) => sum + s.density * s.lengthKm * 1e5, 0)
