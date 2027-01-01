import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

const v = new THREE.Vector3()
/** 点から札までの縦のずれ [px] */
const OFFSET: Record<string, number> = { pole: -28, 'pole below': 30, above: -40, origin: 40, 'origin far': 64 }
/**
 * 3Dの点に付ける札。要素を直接置き、描画のたびに位置だけを変える。
 * （drei の Html は別のReactルートを作り、場面の切り替えで壊れたため使わない）
 * 画面の外や操作欄の下に隠れそうなときは、見える範囲の端に寄せる。
 */
export function Tag3D({ at, title, sub, className = '' }: { at: THREE.Vector3; title: string; sub?: string; className?: string }) {
  const { gl, invalidate } = useThree()
  const el = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const d = document.createElement('div'), b = document.createElement('b')
    d.className = `tag3d ${className}`; b.textContent = title; d.append(b)
    if (sub) { const s = document.createElement('small'); s.textContent = sub; d.append(s) }
    gl.domElement.parentElement!.append(d); el.current = d; invalidate()
    return () => { d.remove(); el.current = null }
  }, [gl, title, sub, className, invalidate])
  useFrame(({ camera, size }) => {
    const d = el.current
    if (!d) return
    camera.updateMatrixWorld(); v.copy(at).project(camera)
    const behind = v.z > 1, wide = innerWidth > 820, w = d.offsetWidth / 2 + 8, h = d.offsetHeight / 2 + 6
    const dy = OFFSET[className] ?? 26
    const y = Math.min(size.height - (wide ? 112 : 0) - h, Math.max((wide ? 100 : 90) + h, ((1 - v.y) / 2) * size.height + dy))
    // 狭い画面では、右上の小さな地球（幅104px、下端は約240px）も避ける
    const right = wide ? 340 : className === 'from' && y - h < 240 ? 116 : 0
    const x = Math.max(w, Math.min(size.width - right - w, ((v.x + 1) / 2) * size.width))
    d.style.visibility = behind ? 'hidden' : 'visible'
    d.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
  })
  return null
}
