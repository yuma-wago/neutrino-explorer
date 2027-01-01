/** 種を固定できる乱数 (sfc32)。同じ種なら必ず同じ列になる。 */
export type Rng = () => number
export function createRng(seed: number, stream = 0): Rng {
  let [a, b, c, d] = [seed | 0, (seed ^ 0x9e3779b9) | 0, stream | 0, 1]
  const next = () => {
    const t = (((a + b) | 0) + d) | 0
    d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0
    return (t >>> 0) / 4294967296
  }
  for (let i = 0; i < 16; i++) next()
  return next
}
export function gaussian(rng: Rng): number {
  return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng())
}
export function poisson(rng: Rng, mean: number): number {
  if (mean > 50) return Math.max(0, Math.round(mean + Math.sqrt(mean) * gaussian(rng)))
  const limit = Math.exp(-mean)
  let k = 0
  for (let p = rng(); p > limit; p *= rng()) k++
  return k
}
/** ガンマ分布 (Marsaglia–Tsang)、尺度1 */
export function gamma(rng: Rng, shape: number): number {
  if (shape < 1) return gamma(rng, shape + 1) * rng() ** (1 / shape)
  const d = shape - 1 / 3, k = 1 / Math.sqrt(9 * d)
  for (;;) {
    const x = gaussian(rng), v = (1 + k * x) ** 3
    if (v > 0 && Math.log(1 - rng()) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v
  }
}
export function beta(rng: Rng, a: number, b: number): number {
  const x = gamma(rng, a)
  return x / (x + gamma(rng, b))
}
