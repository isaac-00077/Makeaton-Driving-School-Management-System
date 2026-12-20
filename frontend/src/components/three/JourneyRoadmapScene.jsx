import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'

function RoadmapWorld({ milestones = [], vehicleType = 'CAR' }) {
  const actorRef = useRef()
  const count = Math.max(milestones.length, 2)
  const completedCount = milestones.filter((m) => m.done).length
  const progress = Math.min(1, Math.max(0.02, (completedCount - 0.5) / Math.max(1, count - 1)))

  const curve = useMemo(() => {
    const pts = []
    for (let i = 0; i < count; i++) {
      const frac = i / Math.max(1, count - 1)
      const x = THREE.MathUtils.lerp(-7.5, 7.5, frac)
      const z = Math.sin(frac * Math.PI * 2.2) * 2.2
      pts.push(new THREE.Vector3(x, 0, z))
    }
    return new THREE.CatmullRomCurve3(pts)
  }, [count])

  const markerPositions = useMemo(() => {
    return milestones.map((m, idx) => {
      const frac = idx / Math.max(1, count - 1)
      return { ...m, pos: curve.getPointAt(frac) }
    })
  }, [milestones, count, curve])

  const targetPos = useMemo(() => curve.getPointAt(progress), [curve, progress])
  const targetTan = useMemo(() => curve.getTangentAt(progress), [curve, progress])

  const bobRef = useRef(0)
  useFrame((_, delta) => {
    bobRef.current += Math.min(delta, 0.05) * 2.4
    if (actorRef.current) {
      actorRef.current.position.set(targetPos.x, 0.25 + Math.sin(bobRef.current) * 0.04, targetPos.z)
      actorRef.current.rotation.y = Math.atan2(targetTan.x, targetTan.z)
    }
  })

  const isScooter = vehicleType === 'SCOOTER'

  return (
    <>
      <color attach="background" args={['#0b1628']} />
      <ambientLight intensity={0.65} />
      <directionalLight position={[6, 12, 8]} intensity={1.2} color="#dbeafe" />
      <pointLight position={[targetPos.x, 3, targetPos.z]} intensity={10} distance={8} color="#39d5ff" />

      {/* Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <planeGeometry args={[24, 14]} />
        <meshStandardMaterial color="#0f1d32" />
      </mesh>

      {/* Road ribbon */}
      {curve.getPoints(48).map((p, i) => (
        <mesh key={i} position={[p.x, 0.02, p.z]}>
          <cylinderGeometry args={[0.72, 0.72, 0.05, 10]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
      ))}

      {/* Milestone pillars */}
      {markerPositions.map((m, idx) => {
        const isDone = m.done
        const isCurrent = !isDone && (idx === 0 || markerPositions[idx - 1]?.done)
        const col = isDone ? '#22c55e' : isCurrent ? '#39d5ff' : '#475569'
        return (
          <group key={m.key} position={[m.pos.x, 0, m.pos.z - 1.1]}>
            <mesh position={[0, 0.45, 0]}>
              <cylinderGeometry args={[0.14, 0.18, 0.9, 10]} />
              <meshStandardMaterial color={col} emissive={col} emissiveIntensity={isDone || isCurrent ? 1.2 : 0.05} />
            </mesh>
            <mesh position={[0, 1.05, 0]}>
              <sphereGeometry args={[0.24, 12, 12]} />
              <meshStandardMaterial color={col} emissive={col} emissiveIntensity={isCurrent ? 2.2 : isDone ? 0.9 : 0} />
            </mesh>
          </group>
        )
      })}

      {/* Stylized Vehicle (Car or Scooter based on actual course enrollment!) */}
      <group ref={actorRef}>
        {isScooter ? (
          <>
            <RoundedBox args={[0.42, 0.36, 1.15]} radius={0.08} position={[0, 0.22, 0]}>
              <meshStandardMaterial color="#39d5ff" roughness={0.3} metalness={0.45} />
            </RoundedBox>
            <mesh position={[0, 0.72, -0.05]}>
              <capsuleGeometry args={[0.17, 0.3, 6, 10]} />
              <meshStandardMaterial color="#1e293b" />
            </mesh>
            <mesh position={[0, 1.08, 0]}>
              <sphereGeometry args={[0.17, 10, 10]} />
              <meshStandardMaterial color="#ffb547" />
            </mesh>
          </>
        ) : (
          <>
            <RoundedBox args={[1.05, 0.42, 2.0]} radius={0.1} position={[0, 0.22, 0]}>
              <meshStandardMaterial color="#3478f6" roughness={0.3} metalness={0.5} />
            </RoundedBox>
            <RoundedBox args={[0.88, 0.36, 1.05]} radius={0.09} position={[0, 0.54, -0.06]}>
              <meshStandardMaterial color="#dbeafe" roughness={0.2} metalness={0.6} />
            </RoundedBox>
          </>
        )}
      </group>
    </>
  )
}

export default function JourneyRoadmapScene({ milestones = [], vehicleType = 'CAR' }) {
  return (
    <Canvas dpr={[1, 1.5]} camera={{ position: [0, 6.2, 11.2], fov: 40 }} className="h-full w-full" aria-hidden="true">
      <RoadmapWorld milestones={milestones} vehicleType={vehicleType} />
    </Canvas>
  )
}
