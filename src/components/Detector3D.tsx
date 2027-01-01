import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { CameraControls, Line } from '@react-three/drei'
import * as THREE from 'three'
import type { Geometry } from '../detector/geometry.ts'
import { DOM_COUNT, ORIGIN_DEPTH_M } from '../detector/geometry.ts'
import type { EventData } from '../detector/events.ts'
import type { V3 } from '../detector/photons.ts'
import type { Route } from '../detector/examples.ts'
import { timeline, voyage, VOYAGE } from '../state/timeline.ts'
import { aim } from '../state/aim.ts'
import { centreOf } from '../detector/direction.ts'
import { Tag3D } from './Tag3D.tsx'
import { EarthScene, POLE, sideOf, startPoint } from './Earth3D.tsx'
import { TIME_RAMPS } from './ramps.ts'

/** 検出器座標(x,y,z上) [m] → 画面座標(y上)。1単位 = 100 m */
const U = 0.01
const toScene = (x: number, y: number, z: number) => new THREE.Vector3(x * U, z * U, -y * U)
export type ViewName = 'all' | 'side' | 'top' | 'deepcore' | 'outer'
/** route があれば、来た道を横から見る位置に置く */
export type View = { name: ViewName; n: number; route?: Route; target?: V3; /** 見る側。なければ route から決める */ side?: V3 }
const ROUTE_DISTANCE: Partial<Record<ViewName, number>> = { all: 19, deepcore: 8, outer: 8 }
const VIEWS: Record<ViewName, { from: [number, number, number]; to: [number, number, number] }> = {
  all: { from: [-300, -1950, 420], to: [0, 0, -40] }, side: { from: [0, -1850, 0], to: [0, 0, 0] },
  top: { from: [0, -1, 1900], to: [0, 0, 0] }, deepcore: { from: [270, -360, -240], to: [46, -35, -330] },
  outer: { from: [-20, -200, -240], to: [-250, 250, -330] },
}

const vertex = /* glsl */ `
attribute vec3 offset; attribute float hitTime; attribute float charge; attribute float flag;
uniform float uTime; uniform float uEnd; uniform float uPx; uniform float uFlash;
varying vec2 vUv; varying float vLit; varying float vAge; varying float vFlag; varying float vT;
void main() {
  vUv = uv * 2.0 - 1.0;
  vLit = step(0.0, hitTime) * step(hitTime, uTime);
  vAge = (uTime - hitTime) / uFlash;
  vT = clamp(hitTime / uEnd, 0.0, 1.0);
  vFlag = flag;
  float r = 0.011;
  if (vLit > 0.5) r = clamp(0.045 * pow(charge, 1.0 / 3.0), 0.05, 0.34) * (1.0 + 0.5 * exp(-vAge * 3.0));
  vec4 mv = modelViewMatrix * vec4(offset, 1.0);
  float minR = (vLit > 0.5 ? 3.2 : 0.75) * uPx * -mv.z;
  r = max(r, minR);
  if (vLit < 0.5) r = min(r, 3.2 * uPx * -mv.z);
  if (flag > 1.5) r = max(r, 5.0 * uPx * -mv.z);
  mv.xy += position.xy * r * 2.0 * (vLit > 0.5 ? 1.7 : 1.0);
  gl_Position = projectionMatrix * mv;
}`
const fragment = /* glsl */ `
uniform vec3 uRamp[4]; varying vec2 vUv; varying float vLit; varying float vAge; varying float vFlag; varying float vT;
vec3 ramp(float t) { t *= 3.0; return t < 1.0 ? mix(uRamp[0], uRamp[1], t) : t < 2.0 ? mix(uRamp[1], uRamp[2], t - 1.0) : mix(uRamp[2], uRamp[3], t - 2.0); }
void main() {
  float d = length(vUv); if (d > 1.0) discard;
  vec3 col; float a;
  if (vLit > 0.5) {
    float core = 1.0 - smoothstep(0.54, 0.6, d);
    float shade = 0.72 + 0.28 * sqrt(max(0.0, 1.0 - d * d * 2.9));
    col = ramp(vT) * mix(1.0, shade, core);
    a = max(core, 0.32 * pow(1.0 - d, 2.0) * (1.0 + 1.6 * exp(-vAge * 3.0)));
  } else { col = vFlag > 0.5 && vFlag < 1.5 ? vec3(0.35, 0.22, 0.2) : vec3(0.36, 0.56, 0.68); a = 0.5 * (1.0 - smoothstep(0.7, 1.0, d)); }
  if (vFlag > 1.5 && d > 0.78) { col = vec3(1.0); a = 1.0; }
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`

function Doms({ geometry, event, selected, ramp, onPick }: { geometry: Geometry; event: EventData | null; selected: number | null; ramp: readonly string[]; onPick: (i: number | null) => void }) {
  const { invalidate, camera, size, gl } = useThree()
  const mat = useRef<THREE.ShaderMaterial>(null)
  const geo = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry()
    const plane = new THREE.PlaneGeometry(1, 1)
    g.index = plane.index; g.setAttribute('position', plane.getAttribute('position')); g.setAttribute('uv', plane.getAttribute('uv'))
    const off = new Float32Array(DOM_COUNT * 3)
    for (let i = 0; i < DOM_COUNT; i++) toScene(geometry.positions[i * 3], geometry.positions[i * 3 + 1], geometry.positions[i * 3 + 2]).toArray(off, i * 3)
    g.setAttribute('offset', new THREE.InstancedBufferAttribute(off, 3))
    for (const n of ['hitTime', 'charge', 'flag']) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(DOM_COUNT), 1))
    g.instanceCount = DOM_COUNT
    return g
  }, [geometry])
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uEnd: { value: 1 }, uPx: { value: 0.001 }, uFlash: { value: 100 }, uRamp: { value: TIME_RAMPS.light.map((c) => new THREE.Color(c)) } }), [])

  useEffect(() => {
    const t = (geo.getAttribute('hitTime') as THREE.InstancedBufferAttribute), q = (geo.getAttribute('charge') as THREE.InstancedBufferAttribute)
    ;(t.array as Float32Array).fill(-1); (q.array as Float32Array).fill(0)
    mat.current!.uniforms.uEnd.value = event?.colourNs ?? event?.endNs ?? 1
    event?.first.forEach((h) => { t.array[h.dom] = Math.max(0, h.timeNs); q.array[h.dom] = h.charge })
    t.needsUpdate = q.needsUpdate = true
    invalidate()
  }, [geo, event, invalidate])
  useEffect(() => {
    const f = geo.getAttribute('flag') as THREE.InstancedBufferAttribute
    ;(f.array as Float32Array).fill(0)
    event?.inactive?.forEach((i) => { f.array[i] = 1 })
    if (selected !== null) f.array[selected] = 2
    f.needsUpdate = true; invalidate()
  }, [geo, event, selected, invalidate])
  useEffect(() => { mat.current!.uniforms.uRamp.value = ramp.map((c) => new THREE.Color(c)); invalidate() }, [ramp, invalidate])
  useEffect(() => {
    mat.current!.uniforms.uPx.value = Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360) / (size.height / 2)
    invalidate()
  }, [camera, size, invalidate])
  useEffect(() => timeline.subscribe((now) => {
    const u = mat.current!.uniforms
    u.uTime.value = now; u.uFlash.value = timeline.endNs / 12
    invalidate()
  }), [invalidate])

  // クリック位置に最も近いDOMを選ぶ。光っているDOMを優先し、同程度なら手前を選ぶ。
  useEffect(() => {
    const el = gl.domElement
    let down: [number, number] | null = null
    const onDown = (e: PointerEvent) => { down = [e.clientX, e.clientY] }
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return
      const r = el.getBoundingClientRect(), off = geo.getAttribute('offset'), hit = geo.getAttribute('hitTime'), v = new THREE.Vector3()
      let best = -1, score = Infinity
      for (let i = 0; i < DOM_COUNT; i++) {
        v.fromBufferAttribute(off, i).project(camera)
        if (v.z > 1) continue
        const d = Math.hypot(((v.x + 1) / 2) * r.width - (e.clientX - r.left), ((1 - v.y) / 2) * r.height - (e.clientY - r.top))
        const lit = hit.getX(i) >= 0 && hit.getX(i) <= timeline.timeNs
        const s = d - (lit ? 10 : 0) + v.z * 4
        if (d < 22 && s < score) { score = s; best = i }
      }
      onPick(best < 0 ? null : best)
    }
    el.addEventListener('pointerdown', onDown); el.addEventListener('pointerup', onUp)
    return () => { el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointerup', onUp) }
  }, [geo, gl, camera, onPick])

  return <mesh geometry={geo} frustumCulled={false} renderOrder={3}><shaderMaterial ref={mat} vertexShader={vertex} fragmentShader={fragment} uniforms={uniforms} transparent depthWrite={false} toneMapped={false} /></mesh>
}

function Strings({ geometry }: { geometry: Geometry }) {
  const g = useMemo(() => {
    const p: number[] = [], P = geometry.positions
    for (let s = 0; s < P.length / 180; s++) {
      const a = toScene(P[s * 180], P[s * 180 + 1], ORIGIN_DEPTH_M - 1380), b = toScene(P[s * 180 + 177], P[s * 180 + 178], P[s * 180 + 179])
      p.push(...a.toArray(), ...b.toArray())
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  }, [geometry])
  return <lineSegments geometry={g}><lineBasicMaterial color="#7fb6d3" transparent opacity={0.17} depthWrite={false} /></lineSegments>
}

/** 真実の軌跡（模擬のみ）。再生時刻に合わせて伸びる */
function Truth({ truth, muon }: { truth: NonNullable<EventData['truth']>; muon: boolean }) {
  const { invalidate } = useThree()
  const refs = useRef<(THREE.Mesh | null)[]>([])
  useEffect(() => timeline.subscribe((t) => {
    truth.tracks.forEach((k, i) => {
      const m = refs.current[i]
      if (!m) return
      const a = toScene(...k.from), b = toScene(...k.to), len = a.distanceTo(b)
      const f = Math.max(0.0001, Math.min(1, ((t - k.startNs) * 0.2998 * U) / len))
      m.visible = t >= k.startNs
      m.scale.set(1, len * f, 1)
      m.position.copy(a).lerp(b, f / 2)
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    })
    invalidate()
  }), [truth, invalidate])
  const v = toScene(...truth.vertex)
  return (
    <group>
      {!truth.outside && !muon && <mesh position={v}><octahedronGeometry args={[0.05]} /><meshBasicMaterial color="#ffffff" wireframe toneMapped={false} /></mesh>}
      {truth.tracks.map((_, i) => <mesh key={i} ref={(m) => { refs.current[i] = m }}><cylinderGeometry args={[0.012, 0.012, 1, 8]} /><meshBasicMaterial color="#ff8b6f" toneMapped={false} /></mesh>)}
    </group>
  )
}

/** 来た方向を示す矢じり付きの線と、生まれた場所の札 */
function Incoming({ event }: { event: EventData }) {
  const route = event.route!, near = event.view !== 'all', colour = route.estimated ? '#9ff0c0' : route.kind === 'muon' ? '#ff8b6f' : '#ffffff'
  const { end, back, q } = useMemo(() => {
    const back = toScene(...route.dir).normalize().negate()
    // 観測の事象は反応した場所も推定なので、光の量の重心へ向けて引く
    let end = toScene(0, 0, 0)
    if (event.truth) end = toScene(...event.truth.vertex)
    else if (event.centre) end = toScene(...event.centre)
    return { end, back, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), back.clone().negate()) }
  }, [event, route])
  const size = near ? 0.05 : 0.13, gap = near ? 0.55 : 1.5, tag = event.truth?.outside ? 1.6 : near ? 2 : 7.4
  const label = useMemo(() => end.clone().addScaledVector(back, tag), [end, back, tag])
  return (
    <group>
      <Line points={[end.clone().addScaledVector(back, 26), end]} color={colour} lineWidth={2} dashed dashSize={near ? 0.12 : 0.3} gapSize={near ? 0.07 : 0.18} transparent opacity={0.75} />
      {[1, 2, 3, 4, 5].map((k) => <mesh key={k} position={end.clone().addScaledVector(back, gap * k - gap * 0.4)} quaternion={q}><coneGeometry args={[size, size * 2.6, 14]} /><meshBasicMaterial color={colour} toneMapped={false} /></mesh>)}
      <Tag3D at={label} title={`${route.from}から`} sub={route.estimated ? '方向は推定' : undefined} className="from" />
    </group>
  )
}

/** 予想した向きの線。模擬の正解と見分けるため、色と太さを変える */
function GuessLine() {
  const { invalidate } = useThree(), ref = useRef<THREE.Group>(null)
  useEffect(() => aim.subscribe((g) => {
    ref.current!.position.copy(toScene(...g.fit.at)); ref.current!.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), toScene(...g.dir).normalize())
    invalidate()
  }), [invalidate])
  return <group ref={ref}>
    <mesh><cylinderGeometry args={[0.012, 0.012, 14, 8]} /><meshBasicMaterial color="#8ee6ff" toneMapped={false} /></mesh>
    {[-4, 0, 4].map((y) => <mesh key={y} position={[0, y, 0]}><coneGeometry args={[0.07, 0.2, 14]} /><meshBasicMaterial color="#8ee6ff" toneMapped={false} /></mesh>)}
  </group>
}

/** 方向当てのときの視点。画面の奥へ向かう向きが、そのまま予想になる */
function AimRig() {
  const { camera, size, controls, invalidate } = useThree()
  useEffect(() => {
    // 操作欄の分だけ絵を左へずらす。視点そのものを横へ動かすと、線が1点に重なって見えなくなる
    const c = camera as THREE.PerspectiveCamera
    if (innerWidth > 820) c.setViewOffset(size.width, size.height, 165, 0, size.width, size.height)
    invalidate()
    return () => { c.clearViewOffset(); invalidate() }
  }, [camera, size, invalidate])
  useEffect(() => {
    const k = controls as unknown as CameraControls | null
    if (!k) return
    const spot = new THREE.Spherical()
    k.stop(); k.setFocalOffset(0, 0, 0, false); k.setTarget(...toScene(...centreOf(aim.lights)).toArray(), false); k.dollyTo(15, false)
    const moved = () => { k.getSpherical(spot, true); aim.turn((spot.phi * 180) / Math.PI, 180 - (spot.theta * 180) / Math.PI, 'camera') }
    k.addEventListener('control', moved)
    const off = aim.subscribe((g, from) => { if (from === 'other') k.rotateTo(Math.PI - (g.lon * Math.PI) / 180, (g.zenithDeg * Math.PI) / 180, false) })
    return () => { off(); k.removeEventListener('control', moved) }
  }, [controls])
  return null
}

function Rig({ view, route, phase, aiming }: { view: View; route: Route; phase: Phase; aiming: boolean }) {
  const ref = useRef<CameraControls>(null)
  const { size } = useThree()
  const last = useRef<Phase | null>(null)
  const narrow = size.width / size.height < 1.25
  const go = useCallback((from: THREE.Vector3, to: THREE.Vector3, smooth: boolean) => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    // 右側の操作欄に隠れないよう、対象を少し左に寄せる
    ref.current?.setFocalOffset(innerWidth > 820 ? from.distanceTo(to) * 0.1 : 0, 0, 0, smooth && !calm)
    ref.current?.setLookAt(from.x, from.y, from.z, to.x, to.y, to.z, smooth && !calm)
  }, [])
  useEffect(() => {
    if (phase !== 'ice') return
    if (aiming) { last.current = 'ice'; return } // 視点は AimRig が動かす。答え合わせを「地球から入ったとき」と扱わない
    const v = VIEWS[view.name], to = view.route && view.target ? toScene(...view.target).multiplyScalar(0.75) : toScene(...v.to), distance = ROUTE_DISTANCE[view.name]
    const from = view.route && distance ? to.clone().addScaledVector(view.side ? toScene(...view.side).normalize() : sideOf(view.route), distance) : toScene(...v.from)
    // 地球から入ったときは、来た道の後ろから追いかけるように近づく
    if (last.current === 'earth' && view.route) go(to.clone().addScaledVector(toScene(...view.route.dir).normalize(), -20).lerp(from, 0.35), to, false)
    go(from, to, last.current !== null)
    last.current = 'ice'
  }, [view, phase, aiming, go])
  useEffect(() => {
    if (phase !== 'earth') return
    const start = startPoint(route), side = sideOf(route), up = new THREE.Vector3(0, 1, 0), out = start.clone().normalize()
    const far = route.kind === 'cosmic', high = route.kind === 'muon', w = narrow ? 1.2 : 1
    const shots: [THREE.Vector3, THREE.Vector3][] = [
      far ? [start.clone().addScaledVector(side, 6.5 * w).addScaledVector(up, 1.6), start] : high ? [POLE.clone().addScaledVector(side, 7).addScaledVector(up, 2), POLE.clone().addScaledVector(up, 0.1)]
        : [start.clone().addScaledVector(out, 6).addScaledVector(side, 3.5), start.clone().multiplyScalar(0.9)],
      far ? (() => { const c = start.clone().lerp(POLE, 0.62).addScaledVector(up, -1.8); return [c.clone().addScaledVector(side, 27 * w), c] as [THREE.Vector3, THREE.Vector3] })()
        : high ? [POLE.clone().addScaledVector(side, 5).addScaledVector(up, 1.2), POLE.clone().addScaledVector(up, 0.1)] : [side.clone().multiplyScalar(17.5 * w), new THREE.Vector3(0, narrow ? 1 : 0, 0)],
      [POLE.clone().addScaledVector(side, 1.7).addScaledVector(up, 0.7), POLE.clone()],
    ]
    let shot = -1
    return voyage.subscribe((t) => {
      const n = t / 1000 < VOYAGE.depart ? 0 : t / 1000 < VOYAGE.arrive ? 1 : 2
      if (n === shot) return
      go(...shots[n], shot >= 0 && last.current === 'earth')
      shot = n; last.current = 'earth'
    })
  }, [route, phase, narrow, go])
  return <CameraControls ref={ref} makeDefault smoothTime={0.55} minDistance={0.6} maxDistance={45} />
}

export type Phase = 'earth' | 'ice'
export default function Detector3D(p: { geometry: Geometry; event: EventData | null; selected: number | null; showTruth: boolean; aim: 'guess' | 'answer' | null; showDust: boolean; ramp: readonly string[]; view: View; phase: Phase; route: Route; onPick: (i: number | null) => void }) {
  // 予想の途中では、正解の道すじも来た方向の線も出さない
  const truth = p.aim === 'answer' || (p.showTruth && !p.aim)
  return (
    <Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ fov: 42, near: 0.05, far: 200, position: [11, 4, 15] }} gl={{ antialias: true, powerPreference: 'high-performance' }}>
      <color attach="background" args={['#050d18']} />
      <Rig view={p.view} route={p.route} phase={p.phase} aiming={p.aim === 'guess'} />
      {p.aim === 'guess' && p.event && <AimRig key={p.event.id} />}
      {p.phase === 'earth' ? <EarthScene route={p.route} /> : <>
        <Strings geometry={p.geometry} />
        {p.showDust && <mesh position={toScene(0, 0, ORIGIN_DEPTH_M - 2050)} renderOrder={1}><cylinderGeometry args={[6.1, 6.1, 1, 6, 1, false]} /><meshBasicMaterial color="#b9a27c" transparent opacity={0.055} depthWrite={false} side={THREE.DoubleSide} /></mesh>}
        {p.aim && <GuessLine />}
        {truth && p.event?.truth && <Truth truth={p.event.truth} muon={p.event.route?.kind === 'muon'} />}
        {p.event?.route && (truth || (p.event.kind === 'observed' && !p.aim)) && <Incoming key={p.event.id} event={p.event} />}
        <Doms geometry={p.geometry} event={p.event} selected={p.selected} ramp={p.ramp} onPick={p.onPick} />
      </>}
    </Canvas>
  )
}
