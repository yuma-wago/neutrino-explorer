/** 選ぶだけで始まる例。どこで生まれ、どこを通って来たかを route に持つ。 */
import type { V3 } from './photons.ts'
import type { Channel } from '../physics/interaction.ts'
import type { Flavor } from '../physics/oscillation.ts'
import { directionFromPlace, directionFromSky, entryPlace, formatPlace } from '../physics/origin.ts'

export type Route = {
  /** neutrino: 大気で生まれたニュートリノ、cosmic: 天体から、muon: 上空から降るミュー粒子 */
  kind: 'neutrino' | 'cosmic' | 'muon'
  dir: V3
  /** 生まれた場所 */
  from: string
  energyGeV: number; anti: boolean; flavor?: Flavor
  /** 観測から推定した方向。正解ではない */
  estimated?: { radiusDeg: number }
  source?: { name: string; note: string }
}
export type Example = {
  id: 'pole' | 'japan' | 'sydney' | 'muon' | 'blazar' | 'glashow'
  title: string; lead: string
  /** 氷の中で注目してほしいこと */
  look: string
  route: Route
  run: { kind: 'react'; channel: Channel; place: 'deepcore' | 'outer'; seed: number } | { kind: 'muon'; seed: number } | { kind: 'file'; name: 'blazar' } | { kind: 'observed' }
}
/** IceCube-170922A: 到来方向と時刻は arXiv:1807.08816 */
export const IC170922A = { ra: 77.43, dec: 5.72, utcMs: Date.UTC(2017, 8, 22, 20, 54, 30, 430), neutrinoGeV: 290e3, depositedGeV: 23.7e3 }
/** 約6 PeVの事象: 方向と90%の範囲（約68平方度）は arXiv:2110.15051 図2 */
export const GLASHOW = { ra: 192.7, dec: -15.9, utcMs: Date.UTC(2016, 11, 8, 1, 47, 59), areaDeg2: 68 }
const atm = (from: string, lat: number, lon: number, energyGeV: number, flavor: Flavor): Route => ({ kind: 'neutrino', dir: directionFromPlace(lat, lon), from, energyGeV, anti: false, flavor })

export const EXAMPLES: Example[] = [
  {
    id: 'pole', title: '北極の上空から', lead: '地球の真裏から中心を通る。着くころにはタウ型に', look: '25 GeVの反応は小さく、丸い光になります。生まれたときはミュー型でしたが、着いたときは99.7%の確率でタウ型として見つかります。',
    route: atm('北極点の上空', 90, 0, 25, 1), run: { kind: 'react', channel: 'nutau-cc', place: 'deepcore', seed: 13 },
  },
  {
    id: 'japan', title: '日本の上空から', lead: '東京の空で生まれ、マントルと外核の端を通る', look: 'ミュー粒子がまっすぐ走り、光が線のように並びます。線を後ろへ延ばすと、日本の方向を指します。',
    route: atm('東京の上空', 35.7, 139.7, 100, 1), run: { kind: 'react', channel: 'numu-cc', place: 'deepcore', seed: 2 },
  },
  {
    id: 'sydney', title: 'オーストラリアの上空から', lead: '電子型が反応すると、丸い光になる', look: '電子はすぐに粒子の群れになって止まるので、光は1か所から丸く広がります。線の光より、来た方向を絞りにくい形です。',
    route: atm('シドニーの上空', -33.9, 151.2, 50, 0), run: { kind: 'react', channel: 'nue-cc', place: 'deepcore', seed: 6 },
  },
  {
    id: 'blazar', title: '約40億光年先の銀河の方向から', lead: '高エネルギー。ほぼ真横から検出器を貫く', look: 'ミュー粒子が装置を端から端まで貫きます。長い線は方向がよく分かるので、空のどの天体から来たかを調べられます。2017年の実際の観測と同じ方向にした模擬で、この銀河が発生源かどうかは、有力な候補の段階です。',
    route: { kind: 'cosmic', dir: directionFromSky(IC170922A.ra, IC170922A.dec, IC170922A.utcMs), from: '銀河 TXS 0506+056 の方向', energyGeV: IC170922A.neutrinoGeV, anti: false, source: { name: 'TXS 0506+056', note: '約40億光年先。発生源の有力な候補' } },
    run: { kind: 'file', name: 'blazar' },
  },
  {
    id: 'muon', title: '真上の空から（ニュートリノではない）', lead: '宇宙線が作ったミュー粒子。記録の大部分', look: '光が上から下へ進みます。上から来る記録はほとんどがこれなので、ニュートリノを探すときは、地球を抜けて下から来るものが頼りになります。',
    route: { kind: 'muon', dir: [0, 0, -1], from: '南極の真上の空', energyGeV: 200, anti: false }, run: { kind: 'muon', seed: 2 },
  },
  {
    id: 'glashow', title: '実際に観測された約6 PeV', lead: '本物の記録。上の空の、広い範囲のどこかから', look: '本物の観測なので、通った道は推定です。丸い光なので方向の幅が広く、どの天体から来たかは分かっていません。',
    route: { kind: 'cosmic', dir: directionFromSky(GLASHOW.ra, GLASHOW.dec, GLASHOW.utcMs), from: '南の空（推定）', energyGeV: 6.3e6, anti: true, estimated: { radiusDeg: Math.sqrt(GLASHOW.areaDeg2 / Math.PI) }, source: { name: 'このあたりの空から（90%の確率）', note: '天体は特定されていない' } },
    run: { kind: 'observed' },
  },
]
export function describeOrigin(dir: V3): string {
  const p = entryPlace(dir)
  if (!p || dir[2] < 0.02) return dir[2] < -0.97 ? '南極の真上の空' : dir[2] < 0 ? `南極の空（真上から${Math.round((Math.acos(-dir[2]) * 180) / Math.PI)}°）` : '地平線すれすれの空'
  return `${formatPlace(p.lat, p.lon)}の上空`
}
