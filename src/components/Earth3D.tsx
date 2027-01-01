import { useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import * as THREE from 'three'
import type { Route } from '../detector/examples.ts'
import type { V3 } from '../detector/photons.ts'
import { travelled, voyage } from '../state/timeline.ts'
import { Tag3D } from './Tag3D.tsx'
import land from '../data/land.json'

/** 地球の半径を5とした画面座標。南極点を上に置き、氷の中の画面と「上」を揃える。 */
export const EARTH_R = 5
/** 大気の厚さは見えるように大きく描く（実際に生まれる高さは約15 kmで、この縮尺では0.01） */
const AIR = 1.05
const SKY = 15
export const toEarth = (v: V3, k = EARTH_R) => new THREE.Vector3(v[0] * k, v[2] * k, -v[1] * k)
export const POLE = new THREE.Vector3(0, EARTH_R, 0)

/** 旅の始点（地図の上での位置） */
export function startPoint(route: Route): THREE.Vector3 {
  const back = toEarth(route.dir, 1).normalize().negate()
  if (route.kind === 'cosmic') return POLE.clone().addScaledVector(back, SKY)
  // 南極点から道を逆にたどり、大気の層に当たる所
  const b = POLE.dot(back), c = EARTH_R ** 2 * (1 - AIR ** 2)
  return POLE.clone().addScaledVector(back, -b + Math.sqrt(b * b - c))
}
/** 道すじを横から見る向き。始点の側が手前に来るようにする。 */
export function sideOf(route: Route): THREE.Vector3 {
  const back = toEarth(route.dir, 1).normalize().negate(), flat = new THREE.Vector3(back.x, 0, back.z)
  if (flat.lengthSq() < 1e-4) return new THREE.Vector3(0.45, 0.12, 0.9).normalize()
  flat.normalize()
  return new THREE.Vector3(-flat.z, 0, flat.x).multiplyScalar(0.86).addScaledVector(flat, 0.5).setY(0.16).normalize()
}

let texture: THREE.CanvasTexture | null = null
function landTexture() {
  if (texture) return texture
  const c = document.createElement('canvas'), W = (c.width = 2048), H = (c.height = 1024), g = c.getContext('2d')!
  g.fillStyle = '#0c3350'; g.fillRect(0, 0, W, H)
  g.fillStyle = '#5f9c93'; g.strokeStyle = '#b6e6dc'; g.lineWidth = 1.5
  for (const rings of land as number[][][]) {
    // 日付変更線をまたぐ陸は、経度をつないでから左右にずらして2回描く。南極大陸は地図の端まであるのでそのまま。
    const joined = rings.map((r) => {
      const out = [...r]
      if (r[1] > -60) for (let i = 2; i < out.length; i += 2) { while (out[i] - out[i - 2] > 180) out[i] -= 360; while (out[i] - out[i - 2] < -180) out[i] += 360 }
      return out
    })
    const lons = joined[0].filter((_, i) => i % 2 === 0), shifts = Math.max(...lons) > 180 ? [0, -360] : Math.min(...lons) < -180 ? [0, 360] : [0]
    for (const shift of shifts) {
      g.beginPath()
      for (const r of joined) { for (let i = 0; i < r.length; i += 2) g[i ? 'lineTo' : 'moveTo'](((r[i] + shift + 180) / 360) * W, ((90 - r[i + 1]) / 180) * H); g.closePath() }
      g.fill('evenodd'); g.stroke()
    }
  }
  // 南極は氷の色
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#dff1fa88'; g.fillRect(0, H * (152 / 180), W, H)
  texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4
  return texture
}
/** 緯度と経度から直接作る球。地図が裏返らないようにする。 */
function globeGeometry() {
  const p: number[] = [], uv: number[] = [], idx: number[] = [], N = 96, M = 48
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const lat = (90 - (180 * j) / M) * (Math.PI / 180), lon = (-180 + (360 * i) / N) * (Math.PI / 180), s = Math.cos(lat)
    p.push(...toEarth([s * Math.sin(lon), s * Math.cos(lon), -Math.sin(lat)]).toArray()); uv.push(i / N, 1 - j / M)
    if (i < N && j < M) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals()
  return g
}
function Galaxy({ at, facing }: { at: THREE.Vector3; facing: THREE.Vector3 }) {
  const g = useMemo(() => {
    const p: number[] = [], c: number[] = []
    let s = 7
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    // この種の銀河は渦巻きではなく楕円形
    for (let i = 0; i < 2600; i++) {
      const r = 1.25 * rnd() ** 2.2, z = 2 * rnd() - 1, a = 2 * Math.PI * rnd(), s2 = Math.sqrt(1 - z * z)
      p.push(r * s2 * Math.cos(a), 0.72 * r * z, 0.9 * r * s2 * Math.sin(a))
      const k = 1 - r / 1.5; c.push(0.95, 0.74 + 0.2 * k, 0.5 + 0.35 * k)
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
  }, [])
  // ジェットを地球へ向ける。TXS 0506+056 はジェットがほぼこちらを向いた銀河（ブレーザー）
  const q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), facing), [facing])
  return (
    <group position={at} quaternion={q}>
      <points geometry={g}><pointsMaterial size={0.045} vertexColors transparent opacity={0.9} depthWrite={false} toneMapped={false} /></points>
      <mesh><sphereGeometry args={[0.13, 20, 12]} /><meshBasicMaterial color="#fff6df" toneMapped={false} /></mesh>
      {[1, -1].map((k) => <mesh key={k} position={[0, k * 1.1, 0]} rotation={[k > 0 ? Math.PI : 0, 0, 0]}><coneGeometry args={[0.13, 2.1, 20, 1, true]} /><meshBasicMaterial color="#a9d8ff" transparent opacity={0.4} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} /></mesh>)}
    </group>
  )
}
/** 方向の推定の幅を、南極から空へ広がる円すいで示す */
function SkyPatch({ dir, radiusDeg }: { dir: THREE.Vector3; radiusDeg: number }) {
  const r = SKY * Math.tan((radiusDeg * Math.PI) / 180)
  const q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), [dir])
  return (
    <group position={POLE} quaternion={q}>
      <mesh position={[0, SKY / 2, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[r, SKY, 48, 1, true]} /><meshBasicMaterial color="#9ff0c0" transparent opacity={0.13} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} /></mesh>
      <mesh position={[0, SKY, 0]} rotation={[Math.PI / 2, 0, 0]}><ringGeometry args={[r * 0.96, r, 64]} /><meshBasicMaterial color="#9ff0c0" side={THREE.DoubleSide} toneMapped={false} /></mesh>
    </group>
  )
}

/** still: 小さな地図。旅の途中ではなく、道すじ全体を見せる */
export function EarthScene({ route, still = false }: { route: Route; still?: boolean }) {
  const { invalidate } = useThree()
  const globe = useMemo(() => globeGeometry(), []), map = useMemo(() => landTexture(), [])
  const start = useMemo(() => startPoint(route), [route])
  const back = useMemo(() => start.clone().sub(POLE).normalize(), [start])
  const dot = useRef<THREE.Group>(null), trail = useRef<THREE.Mesh>(null)
  useEffect(() => {
    const draw = (t: number) => {
      const f = still ? 1 : travelled(t), at = start.clone().lerp(POLE, f), len = start.distanceTo(at)
      if (dot.current) dot.current.position.copy(at)
      const m = trail.current
      if (m) {
        m.visible = len > 0.001; m.position.copy(start).lerp(at, 0.5); m.scale.set(1, Math.max(0.001, len), 1)
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), back.clone().negate())
      }
      invalidate()
    }
    if (still) { draw(0); return }
    return voyage.subscribe(draw)
  }, [start, back, still, invalidate])
  const guess = !!route.estimated, k = still ? 2.6 : 1
  return (
    <group>
      {/* 奥の面 → 核 → 手前の面の順に重ね、中を通る道が見えるようにする */}
      <mesh geometry={globe} renderOrder={1}><meshBasicMaterial map={map} side={THREE.BackSide} color="#5f7f92" toneMapped={false} depthWrite={false} transparent opacity={0.75} /></mesh>
      {([[3480, '#c98a5a', 0.2], [1221.5, '#ffd9a0', 0.42]] as const).map(([km, c, o]) => <mesh key={km} renderOrder={2}><sphereGeometry args={[(EARTH_R * km) / 6371, 40, 24]} /><meshBasicMaterial color={c} transparent opacity={o} depthWrite={false} toneMapped={false} /></mesh>)}
      <mesh geometry={globe} renderOrder={3}><meshBasicMaterial map={map} side={THREE.FrontSide} transparent opacity={0.5} depthWrite={false} toneMapped={false} /></mesh>
      <mesh renderOrder={0}><sphereGeometry args={[EARTH_R * AIR, 48, 32]} /><meshBasicMaterial color="#58b4e6" side={THREE.BackSide} transparent opacity={0.22} depthWrite={false} toneMapped={false} /></mesh>
      <Line points={[start, POLE]} color="#ffffff" lineWidth={1.2} dashed dashSize={0.16} gapSize={0.13} transparent opacity={0.5} depthTest={false} renderOrder={5} />
      <mesh ref={trail} renderOrder={6}><cylinderGeometry args={[0.035 * k, 0.035 * k, 1, 8]} /><meshBasicMaterial color={guess ? '#9ff0c0' : route.kind === 'muon' ? '#ff8b6f' : '#ffffff'} depthTest={false} transparent toneMapped={false} /></mesh>
      <group ref={dot}><mesh renderOrder={7}><sphereGeometry args={[0.12 * k, 20, 12]} /><meshBasicMaterial color="#ffffff" depthTest={false} transparent toneMapped={false} /></mesh></group>
      {/* 南極のIceCube。実際は1 kmほどで、この縮尺では見えない */}
      <mesh position={POLE} renderOrder={6}><cylinderGeometry args={[0.16 * k, 0.16 * k, 0.12 * k, 6]} /><meshBasicMaterial color="#8ee6ff" depthTest={false} transparent toneMapped={false} /></mesh>
      {route.kind !== 'cosmic' && <mesh position={start} renderOrder={6}><sphereGeometry args={[0.13 * k, 20, 12]} /><meshBasicMaterial color="#ffd166" depthTest={false} transparent toneMapped={false} /></mesh>}
      {route.kind === 'cosmic' && (guess ? <SkyPatch dir={back} radiusDeg={route.estimated!.radiusDeg} /> : <Galaxy at={start} facing={back.clone().negate()} />)}
      {!still && <>
        <Tag3D at={POLE} title="南極・IceCube" className={route.kind === 'muon' ? 'pole below' : 'pole'} />
        <Tag3D at={start} title={route.source?.name ?? route.from} sub={route.source?.note ?? '高さ約15 kmの大気で誕生'} className={route.source ? 'origin far' : route.kind === 'muon' ? 'above' : 'origin'} />
      </>}
    </group>
  )
}
