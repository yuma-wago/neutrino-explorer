import { useEffect } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import type { Route } from '../detector/examples.ts'
import { EarthScene, POLE, sideOf, startPoint } from './Earth3D.tsx'

function Eye({ route }: { route: Route }) {
  const { camera, invalidate } = useThree()
  useEffect(() => {
    const far = route.kind === 'cosmic', target = far ? startPoint(route).lerp(POLE, 0.6).multiplyScalar(0.75) : POLE.clone().multiplyScalar(0.04)
    camera.position.copy(target).addScaledVector(sideOf(route), far ? 36 : 17); camera.lookAt(target); invalidate()
  }, [route, camera, invalidate])
  return null
}
export default function MiniEarth({ route }: { route: Route }) {
  return <Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ fov: 42, near: 1, far: 90 }} gl={{ antialias: true, alpha: true }}><Eye route={route} /><EarthScene route={route} still /></Canvas>
}
