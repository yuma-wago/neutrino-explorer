/**
 * ニュートリノがどこから来たか。検出器の座標は x=東経90°の向き、y=経度0°の向き、z=上
 * （IceCubeの定義。arXiv:1612.05093 §5.3）。検出器は南極点の地表にあるとみなす（深さ約2 kmは地球の0.03%）。
 */
import type { V3 } from './types.ts'
import { EARTH_RADIUS_KM } from './earth.ts'

const RAD = Math.PI / 180
/** 大気でニュートリノが生まれるおよその高さ [km] */
export const BIRTH_HEIGHT_KM = 15

/** 地球の中心を原点、南極点を +z とする座標での位置。半径を1とする。 */
export function placeOnEarth(lat: number, lon: number): V3 {
  const s = Math.cos(lat * RAD)
  return [s * Math.sin(lon * RAD), s * Math.cos(lon * RAD), -Math.sin(lat * RAD)]
}
/** その場所から南極点へまっすぐ進む向き */
export function directionFromPlace(lat: number, lon: number): V3 {
  const [x, y, z] = placeOnEarth(lat, lon), d: V3 = [-x, -y, 1 - z], n = Math.hypot(...d)
  if (n < 1e-9) throw new RangeError('南極点そのものからの向きは決まりません')
  return [d[0] / n, d[1] / n, d[2] / n]
}
/** 進む向きから、地球に入った場所を求める。上の空から来た場合は null */
export function entryPlace(dir: V3): { lat: number; lon: number } | null {
  if (dir[2] <= 0) return null
  const chord = 2 * dir[2], x = -dir[0] * chord, y = -dir[1] * chord, z = 1 - dir[2] * chord
  return { lat: -Math.asin(Math.max(-1, Math.min(1, z))) / RAD, lon: Math.hypot(x, y) < 1e-9 ? 0 : Math.atan2(x, y) / RAD }
}
/** 天頂角の余弦（真上から来ると1、真下からだと−1）と経度から、進む向きを作る */
export function directionFromAngles(cosZenith: number, lon: number): V3 {
  const s = Math.sqrt(Math.max(0, 1 - cosZenith ** 2))
  return [-s * Math.sin(lon * RAD), -s * Math.cos(lon * RAD), -cosZenith]
}
/** グリニッジ平均恒星時 [度] */
export function siderealDeg(utcMs: number): number {
  const days = utcMs / 86_400_000 + 2440587.5 - 2451545
  return (((280.46061837 + 360.98564736629 * days) % 360) + 360) % 360
}
/** 空の位置（赤経・赤緯）から来た粒子が進む向き。歳差による約0.2°のずれは無視する。 */
export function directionFromSky(raDeg: number, decDeg: number, utcMs: number): V3 {
  const [x, y, z] = placeOnEarth(decDeg, raDeg - siderealDeg(utcMs))
  return [-x, -y, -z]
}
export const formatPlace = (lat: number, lon: number): string => {
  const la = Math.round(Math.abs(lat)), lo = Math.round(Math.abs(((lon + 540) % 360) - 180))
  if (la === 90) return lat > 0 ? '北極点' : '南極点'
  return `${lat >= 0 ? '北緯' : '南緯'}${la}°・${((lon + 540) % 360) - 180 >= 0 ? '東経' : '西経'}${lo}°`
}
/** 地球の中を通る距離 [km]。上から来た場合は0 */
export const earthPathKm = (dir: V3): number => Math.max(0, 2 * EARTH_RADIUS_KM * dir[2])
