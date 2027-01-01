export const STRINGS = 86, DOMS_PER_STRING = 60, DOM_COUNT = STRINGS * DOMS_PER_STRING
/** 検出器座標の原点の深さ。深さ[m] = ORIGIN_DEPTH_M − z */
export const ORIGIN_DEPTH_M = 1948.07
export const DOM_RADIUS_M = 0.1651

export type Geometry = {
  kind: 'measured' | 'schematic'; source: string
  /** x,y,z [m] を DOM 順に並べたもの。順番は (ストリング番号−1)×60 + (DOM番号−1) */
  positions: Float32Array
  /** 標準のセンサーを1とした光感度 */
  efficiency: Float32Array
}
export const domIndex = (string: number, om: number) => (string - 1) * DOMS_PER_STRING + om - 1
export const domLabel = (i: number) => ({ string: Math.floor(i / DOMS_PER_STRING) + 1, om: (i % DOMS_PER_STRING) + 1 })
export const isDeepCore = (i: number) => i >= 78 * DOMS_PER_STRING
export const depthOf = (z: number) => ORIGIN_DEPTH_M - z

/** 実座標のファイルがないときに使う模式配置。間隔は公表値、並びは単純化したもの。 */
export function schematicGeometry(): Geometry {
  const grid: [number, number][] = []
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) grid.push([125 * (i + j / 2), 125 * j * Math.sqrt(3) / 2])
  const standard = grid.sort((a, b) => Math.hypot(...a) - Math.hypot(...b) || Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0])).slice(0, 78)
  const positions = new Float32Array(DOM_COUNT * 3), efficiency = new Float32Array(DOM_COUNT).fill(1)
  standard.forEach(([x, y], s) => {
    for (let k = 0; k < 60; k++) positions.set([x, y, ORIGIN_DEPTH_M - 1450 - 17 * k], (s * 60 + k) * 3)
  })
  for (let s = 0; s < 8; s++) {
    const a = (s * Math.PI) / 4 + 0.2, r = s % 2 ? 42 : 72
    for (let k = 0; k < 60; k++) {
      const depth = k < 10 ? 1900 + 10 * k : 2107 + 7 * (k - 10)
      const i = (78 + s) * 60 + k
      positions.set([r * Math.cos(a), r * Math.sin(a), ORIGIN_DEPTH_M - depth], i * 3)
      efficiency[i] = 1.35
    }
  }
  return { kind: 'schematic', source: '公表されている間隔から作った模式配置', positions, efficiency }
}

export async function loadGeometry(base: string): Promise<Geometry> {
  try {
    const res = await fetch(`${base}data/local/ic86.json`)
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) throw new Error('座標ファイルなし')
    const j = await res.json()
    if (j.positions?.length !== DOM_COUNT * 3 || j.efficiency?.length !== DOM_COUNT) throw new Error('座標ファイルの形式が不正')
    return { kind: 'measured', source: j.source, positions: Float32Array.from(j.positions), efficiency: Float32Array.from(j.efficiency) }
  } catch {
    return schematicGeometry()
  }
}
