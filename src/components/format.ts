export function formatPercent(p: number): string {
  if (p < 0.0005) return 'ほぼ0%'
  if (p > 0.9995) return 'ほぼ100%'
  return `${(p * 100).toFixed(p < 0.0995 || p > 0.99 ? 1 : 0)}%`
}
export function formatEnergy(gev: number): string {
  const [v, u] = gev >= 1e6 ? [gev / 1e6, 'PeV'] : gev >= 1e3 ? [gev / 1e3, 'TeV'] : [gev, 'GeV']
  return `${v >= 100 ? Math.round(v) : +v.toPrecision(3)} ${u}`
}
export function formatTime(ns: number): string {
  return ns < 1000 ? `${Math.round(ns)} ns` : `${(ns / 1000).toFixed(2)} μs`
}
