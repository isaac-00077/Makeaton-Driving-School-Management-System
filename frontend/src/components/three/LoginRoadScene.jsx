import { useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'

function ShowroomHighway() {
  const carRef = useRef()
  const dashesRef = useRef([])
  const archesRef = useRef([])
  const buildingsRef = useRef([])
  const wheelsRef = useRef([])
  const tRef = useRef(0)

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    tRef.current += dt

    if (carRef.current) {
      carRef.current.position.x = Math.sin(tRef.current * 0.7) * 0.45
      carRef.current.position.y = 0.22 + Math.sin(tRef.current * 5) * 0.015
      carRef.current.rotation.y = Math.cos(tRef.current * 0.7) * 0.06
      carRef.current.rotation.z = -Math.cos(tRef.current * 0.7) * 0.02
    }
    for (const w of wheelsRef.current) {
      if (w) w.rotation.x -= dt * 14
    }
    for (const m of dashesRef.current) {
      if (!m) continue
      m.position.z += dt * 13
      if (m.position.z > 10) m.position.z -= 36
    }
    for (const a of archesRef.current) {
      if (!a) continue
      a.position.z += dt * 13
      if (a.position.z > 12) a.position.z -= 40
    }
    for (const b of buildingsRef.current) {
      if (!b) continue
      b.position.z += dt * 7
      if (b.position.z > 14) b.position.z -= 42
    }
  })

  return (
    <>
      <color attach="background" args={['#0c1a36']} />
      <fog attach="fog" args={['#0c1a36', 12, 38]} />

      <hemisphereLight args={['#60a5fa', '#0f172a', 1.1]} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[6, 12, 8]} intensity={1.35} color="#dbeafe" />
      <pointLight position={[0, 3.5, 4]} intensity={22} distance={18} color="#38bdf8" />
      <pointLight position={[0, 1.5, -10]} intensity={18} distance={22} color="#3b82f6" />

      {/* Distant luminous horizon disc */}
      <mesh position={[0, 3.2, -32]}>
        <circleGeometry args={[7, 32]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.18} />
      </mesh>
      <mesh position={[0, 3.2, -32.2]}>
        <circleGeometry args={[12, 32]} />
        <meshBasicMaterial color="#2563eb" transparent opacity={0.1} />
      </mesh>

      {/* Highway base & side shoulders */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -8]}>
        <planeGeometry args={[28, 52]} />
        <meshStandardMaterial color="#0f1f3d" roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, -8]}>
        <planeGeometry args={[7.8, 50]} />
        <meshStandardMaterial color="#1e293b" roughness={0.78} metalness={0.2} />
      </mesh>

      {/* Glowing lane edge rails */}
      {[-3.6, 3.6].map((x, i) => (
        <mesh key={i} position={[x, 0.06, -8]}>
          <boxGeometry args={[0.14, 0.07, 48]} />
          <meshStandardMaterial color="#39d5ff" emissive="#39d5ff" emissiveIntensity={2.1} />
        </mesh>
      ))}
      {[-1.85, 1.85].map((x, i) => (
        <mesh key={i} position={[x, 0.04, -8]}>
          <boxGeometry args={[0.05, 0.02, 48]} />
          <meshStandardMaterial color="#3478f6" emissive="#3478f6" emissiveIntensity={0.8} />
        </mesh>
      ))}

      {/* Moving lane dashes */}
      {Array.from({ length: 12 }).map((_, i) => (
        <mesh key={i} ref={(el) => (dashesRef.current[i] = el)} position={[0, 0.045, -24 + i * 3]}>
          <boxGeometry args={[0.14, 0.025, 1.35]} />
          <meshStandardMaterial color="#f8fafc" emissive="#93c5fd" emissiveIntensity={1.2} />
        </mesh>
      ))}

      {/* Sleek glowing highway portal arches */}
      {Array.from({ length: 4 }).map((_, i) => (
        <group key={i} ref={(el) => (archesRef.current[i] = el)} position={[0, 0, -28 + i * 10]}>
          <mesh position={[-4.2, 2.2, 0]}>
            <boxGeometry args={[0.18, 4.4, 0.18]} />
            <meshStandardMaterial color="#1e3a5f" />
          </mesh>
          <mesh position={[4.2, 2.2, 0]}>
            <boxGeometry args={[0.18, 4.4, 0.18]} />
            <meshStandardMaterial color="#1e3a5f" />
          </mesh>
          <mesh position={[0, 4.4, 0]}>
            <boxGeometry args={[8.6, 0.14, 0.16]} />
            <meshStandardMaterial color="#39d5ff" emissive="#39d5ff" emissiveIntensity={1.8} />
          </mesh>
        </group>
      ))}

      {/* Passing illuminated city skyline on both sides */}
      {[
        [-7.2, -26, 2.6, 6.2, 2.8], [7.2, -24, 2.8, 7.2, 2.8],
        [-7.8, -14, 2.8, 8.0, 2.6], [7.6, -12, 2.5, 5.8, 2.8],
        [-7.4, -2, 2.6, 5.4, 2.6], [7.4, 0, 2.7, 6.8, 2.6],
        [-7.6, 8, 2.8, 4.8, 2.5], [7.6, 10, 2.6, 5.5, 2.6],
      ].map(([x, z, w, h, d], idx) => (
        <group key={idx} ref={(el) => (buildingsRef.current[idx] = el)} position={[x, h / 2, z]}>
          <RoundedBox args={[w, h, d]} radius={0.1}>
            <meshStandardMaterial color="#152847" roughness={0.5} />
          </RoundedBox>
          {[-0.25, 0, 0.25].map((fy, j) => (
            <mesh key={j} position={[x < 0 ? w / 2 + 0.02 : -w / 2 - 0.02, h * fy, 0]}>
              <boxGeometry args={[0.04, h * 0.1, d * 0.65]} />
              <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.2} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Hero stylized sports training car */}
      <group ref={carRef} position={[0, 0.22, 1.5]}>
        <RoundedBox args={[1.55, 0.44, 3.1]} radius={0.12} position={[0, 0.24, 0]}>
          <meshStandardMaterial color="#3b82f6" roughness={0.22} metalness={0.62} />
        </RoundedBox>
        <RoundedBox args={[1.28, 0.44, 1.6]} radius={0.12} position={[0, 0.64, -0.08]}>
          <meshStandardMaterial color="#0f172a" roughness={0.12} metalness={0.85} />
        </RoundedBox>
        {/* Cyan roof accent + L sign */}
        <mesh position={[0, 0.87, -0.1]}>
          <boxGeometry args={[0.5, 0.08, 0.16]} />
          <meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={1.5} />
        </mesh>
        {/* Side mirrors */}
        {[-0.84, 0.84].map((x, i) => (
          <mesh key={i} position={[x, 0.46, 0.45]}>
            <boxGeometry args={[0.2, 0.11, 0.18]} />
            <meshStandardMaterial color="#3b82f6" metalness={0.6} roughness={0.2} />
          </mesh>
        ))}
        {/* Wheels */}
        {[[-0.76, 0.06, 0.92], [0.76, 0.06, 0.92], [-0.76, 0.06, -0.92], [0.76, 0.06, -0.92]].map((p, i) => (
          <group key={i} ref={(el) => (wheelsRef.current[i] = el)} position={p} rotation={[0, 0, Math.PI / 2]}>
            <mesh>
              <cylinderGeometry args={[0.26, 0.26, 0.22, 16]} />
              <meshStandardMaterial color="#0f172a" roughness={0.9} />
            </mesh>
            <mesh>
              <cylinderGeometry args={[0.14, 0.14, 0.24, 10]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.2} />
            </mesh>
          </group>
        ))}
        {/* Taillight bar (visible to camera behind car!) */}
        <mesh position={[0, 0.34, 1.56]}>
          <boxGeometry args={[1.28, 0.09, 0.05]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={3.2} />
        </mesh>
        {/* Forward headlight beams */}
        {[-0.5, 0.5].map((x, i) => (
          <mesh key={i} position={[x, 0.12, -3.2]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.68, 3.6, 12, 1, true]} />
            <meshBasicMaterial color="#fef08a" transparent opacity={0.18} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
    </>
  )
}

export default function LoginRoadScene() {
  return (
    <Canvas dpr={[1, 1.5]} camera={{ position: [0, 2.75, 7.2], fov: 44 }} className="h-full w-full" aria-hidden="true">
      <ShowroomHighway />
    </Canvas>
  )
}
