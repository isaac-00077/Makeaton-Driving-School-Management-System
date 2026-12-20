import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'

const LANES = [-2.3, 0, 2.3]

function HighwayGameWorld({ controlsRef, onTelemetry, onResetScore }) {
  const carRef = useRef()
  const wheelsRef = useRef([])
  const dashesRef = useRef([])
  const archesRef = useRef([])
  const buildingsRef = useRef([])
  const conesRef = useRef([])
  const lightPoolRef = useRef()
  const beamMatRef = useRef()

  const stateRef = useRef({
    laneIdx: 1,
    carX: 0,
    speed: 62, // km/h
    score: 0,
    streak: 0,
    flash: 0,
    telemetryTimer: 0,
    bob: 0,
    cones: [
      { lane: 0, z: -26, kind: 'cone' },
      { lane: 2, z: -42, kind: 'checkpoint' },
      { lane: 1, z: -58, kind: 'cone' },
    ],
  })

  // Keyboard listener (ignores inputs so typing in email/password NEVER steers the car!)
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return
      const s = stateRef.current
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        s.laneIdx = Math.max(0, s.laneIdx - 1)
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        s.laneIdx = Math.min(2, s.laneIdx + 1)
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        s.speed = Math.min(120, s.speed + 10)
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        s.speed = Math.max(20, s.speed - 10)
      } else if (e.key === ' ') {
        e.preventDefault()
        s.flash = 1.0
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Wire touch/HUD button commands from parent ref
  useEffect(() => {
    if (!controlsRef) return
    controlsRef.current = {
      left: () => { stateRef.current.laneIdx = Math.max(0, stateRef.current.laneIdx - 1) },
      right: () => { stateRef.current.laneIdx = Math.min(2, stateRef.current.laneIdx + 1) },
      faster: () => { stateRef.current.speed = Math.min(120, stateRef.current.speed + 12) },
      brake: () => { stateRef.current.speed = Math.max(20, stateRef.current.speed - 14) },
      flash: () => { stateRef.current.flash = 1.0 },
    }
  }, [controlsRef, onResetScore])

  const roadBuildings = useMemo(
    () => [
      [-9.2, -32, 3.4, 9.5, 3.4], [9.2, -29, 3.6, 11.0, 3.4],
      [-9.8, -19, 3.6, 12.2, 3.2], [9.6, -16, 3.2, 8.6, 3.4],
      [-9.4, -7, 3.4, 7.6, 3.2], [9.4, -4, 3.5, 9.8, 3.2],
      [-9.6, 5, 3.6, 6.4, 3.0], [9.6, 8, 3.4, 7.4, 3.2],
    ],
    []
  )

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const s = stateRef.current
    const move = (s.speed / 55) * 14 * dt
    const targetX = LANES[s.laneIdx]
    const prevX = s.carX
    s.carX = THREE.MathUtils.lerp(s.carX, targetX, Math.min(1, dt * 10))
    const steerTilt = (s.carX - prevX) * -1.4
    s.bob += dt * 7
    s.flash = Math.max(0, s.flash - dt * 2.5)

    if (carRef.current) {
      carRef.current.position.set(s.carX, 0.2 + Math.sin(s.bob) * 0.012, 1.2)
      carRef.current.rotation.y = steerTilt * 0.55
      carRef.current.rotation.z = steerTilt * 0.35
    }
    if (lightPoolRef.current) {
      lightPoolRef.current.position.x = s.carX
    }
    if (beamMatRef.current) {
      beamMatRef.current.opacity = 0.22 + s.flash * 0.28
    }
    for (const w of wheelsRef.current) {
      if (w) w.rotation.x -= dt * (s.speed * 0.24)
    }
    for (const m of dashesRef.current) {
      if (!m) continue
      m.position.z += move
      if (m.position.z > 12) m.position.z -= 48
    }
    for (const a of archesRef.current) {
      if (!a) continue
      a.position.z += move
      if (a.position.z > 12) a.position.z -= 48
    }
    for (const b of buildingsRef.current) {
      if (!b) continue
      b.position.z += move * 0.55
      if (b.position.z > 14) b.position.z -= 48
    }

    // Move cones & golden checkpoints (simple safe-driving mini-game!)
    s.cones.forEach((item, idx) => {
      item.z += move
      const mesh = conesRef.current[idx]
      if (mesh) {
        mesh.position.set(LANES[item.lane], item.kind === 'checkpoint' ? 0.55 : 0.3, item.z)
        if (item.kind === 'checkpoint') mesh.rotation.y += dt * 2.2
      }
      // Collision check around car z=1.2
      if (item.z > 0.2 && item.z < 2.2 && Math.abs(s.carX - LANES[item.lane]) < 0.95) {
        if (item.kind === 'checkpoint') {
          s.score += 100
          s.streak += 1
        } else {
          s.streak = 0
          s.speed = Math.max(30, s.speed - 12)
        }
        item.z = -46 - Math.random() * 14
        item.lane = Math.floor(Math.random() * 3)
        item.kind = Math.random() > 0.42 ? 'checkpoint' : 'cone'
      } else if (item.z > 12) {
        if (item.kind === 'cone') {
          s.score += 25 // Clean dodge bonus!
          s.streak += 1
        }
        item.z = -44 - Math.random() * 14
        item.lane = Math.floor(Math.random() * 3)
        item.kind = Math.random() > 0.45 ? 'checkpoint' : 'cone'
      }
    })

    // Throttle HUD callback to ~6 Hz (never spam React state every frame!)
    s.telemetryTimer += dt
    if (onTelemetry && s.telemetryTimer > 0.16) {
      s.telemetryTimer = 0
      const gear = s.speed < 32 ? '1' : s.speed < 55 ? '2' : s.speed < 82 ? '3' : s.speed < 105 ? '4' : '5'
      onTelemetry({ speed: Math.round(s.speed), gear, score: s.score, streak: s.streak })
    }
  })

  return (
    <>
      <color attach="background" args={['#0c1220']} />
      <fog attach="fog" args={['#0c1220', 14, 46]} />

      <hemisphereLight args={['#f59e0b', '#0a0e17', 0.9]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[10, 14, 6]} intensity={1.15} color="#fff7ed" />
      <directionalLight position={[-10, 8, -12]} intensity={0.65} color="#60a5fa" />
      <pointLight position={[0, 3.2, 4]} intensity={24} distance={20} color="#fbbf24" />

      {/* Warm twilight horizon sun arc */}
      <mesh position={[0, 4.2, -38]}>
        <circleGeometry args={[9, 36]} />
        <meshBasicMaterial color="#f59e0b" transparent opacity={0.14} />
      </mesh>
      <mesh position={[0, 4.2, -38.5]}>
        <circleGeometry args={[15, 36]} />
        <meshBasicMaterial color="#3b82f6" transparent opacity={0.08} />
      </mesh>

      {/* Asphalt Highway (3 wide lanes spanning full screen!) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -10]}>
        <planeGeometry args={[48, 68]} />
        <meshStandardMaterial color="#0f1522" roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, -10]}>
        <planeGeometry args={[8.4, 64]} />
        <meshStandardMaterial color="#1b2230" roughness={0.8} metalness={0.18} />
      </mesh>

      {/* Amber Racing Guardrails */}
      {[-4.35, 4.35].map((x, i) => (
        <mesh key={i} position={[x, 0.09, -10]}>
          <boxGeometry args={[0.14, 0.14, 62]} />
          <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={1.6} />
        </mesh>
      ))}

      {/* Smooth light-pool headlights projected flat onto asphalt (NO ugly floating cones!) */}
      <mesh ref={lightPoolRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, -4.5]}>
        <planeGeometry args={[2.5, 9.5]} />
        <meshBasicMaterial ref={beamMatRef} color="#fde68a" transparent opacity={0.22} depthWrite={false} />
      </mesh>

      {/* Two dashed lane dividers */}
      {[-1.15, 1.15].map((lx, laneDIdx) =>
        Array.from({ length: 12 }).map((_, i) => (
          <mesh
            key={`${laneDIdx}-${i}`}
            ref={(el) => { dashesRef.current[laneDIdx * 12 + i] = el }}
            position={[lx, 0.035, -36 + i * 4]}
          >
            <boxGeometry args={[0.1, 0.02, 1.55]} />
            <meshStandardMaterial color="#e2e8f0" emissive="#fbbf24" emissiveIntensity={0.45} />
          </mesh>
        ))
      )}

      {/* Overhead Highway Gantry Arches */}
      {Array.from({ length: 4 }).map((_, i) => (
        <group key={i} ref={(el) => (archesRef.current[i] = el)} position={[0, 0, -34 + i * 12]}>
          <mesh position={[-4.8, 2.5, 0]}>
            <boxGeometry args={[0.2, 5.0, 0.2]} />
            <meshStandardMaterial color="#1f2937" />
          </mesh>
          <mesh position={[4.8, 2.5, 0]}>
            <boxGeometry args={[0.2, 5.0, 0.2]} />
            <meshStandardMaterial color="#1f2937" />
          </mesh>
          <mesh position={[0, 4.95, 0]}>
            <boxGeometry args={[9.8, 0.14, 0.18]} />
            <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={1.45} />
          </mesh>
        </group>
      ))}

      {/* Passing Illuminated Skyline */}
      {roadBuildings.map(([x, z, w, h, d], idx) => (
        <group key={idx} ref={(el) => (buildingsRef.current[idx] = el)} position={[x, h / 2, z]}>
          <RoundedBox args={[w, h, d]} radius={0.12}>
            <meshStandardMaterial color="#162032" roughness={0.5} />
          </RoundedBox>
          {[-0.28, 0, 0.28].map((fy, j) => (
            <mesh key={j} position={[x < 0 ? w / 2 + 0.02 : -w / 2 - 0.02, h * fy, 0]}>
              <boxGeometry args={[0.04, h * 0.08, d * 0.68]} />
              <meshStandardMaterial color={j === 1 ? '#fbbf24' : '#38bdf8'} emissive={j === 1 ? '#f59e0b' : '#38bdf8'} emissiveIntensity={0.95} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Interactive Obstacles (Cones) & Safety Checkpoints (Amber Rings) */}
      {stateRef.current.cones.map((item, idx) => (
        <group key={idx} ref={(el) => (conesRef.current[idx] = el)} position={[LANES[item.lane], 0.35, item.z]}>
          {item.kind === 'checkpoint' ? (
            <mesh>
              <torusGeometry args={[0.42, 0.09, 10, 20]} />
              <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={2.0} />
            </mesh>
          ) : (
            <mesh>
              <coneGeometry args={[0.28, 0.66, 8]} />
              <meshStandardMaterial color="#f97316" emissive="#ea580c" emissiveIntensity={0.6} />
            </mesh>
          )}
        </group>
      ))}

      {/* Sleek Hero FirstGear Learner Car */}
      <group ref={carRef} position={[0, 0.2, 1.2]}>
        <RoundedBox args={[1.5, 0.42, 3.05]} radius={0.11} position={[0, 0.22, 0]}>
          <meshStandardMaterial color="#f59e0b" roughness={0.22} metalness={0.55} />
        </RoundedBox>
        <RoundedBox args={[1.24, 0.42, 1.56]} radius={0.12} position={[0, 0.6, -0.08]}>
          <meshStandardMaterial color="#0f172a" roughness={0.1} metalness={0.85} />
        </RoundedBox>
        {/* Subtle rear spoiler */}
        <mesh position={[0, 0.52, 1.38]}>
          <boxGeometry args={[1.38, 0.07, 0.26]} />
          <meshStandardMaterial color="#111827" metalness={0.6} />
        </mesh>
        {/* Roof L-Learner Sign */}
        <mesh position={[0, 0.86, -0.08]}>
          <boxGeometry args={[0.52, 0.14, 0.16]} />
          <meshStandardMaterial color="#ffffff" emissive="#fef08a" emissiveIntensity={0.75} />
        </mesh>
        {/* Side mirrors */}
        {[-0.82, 0.82].map((x, i) => (
          <mesh key={i} position={[x, 0.44, -0.35]}>
            <boxGeometry args={[0.2, 0.1, 0.16]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.5} />
          </mesh>
        ))}
        {/* Wheels */}
        {[[-0.75, 0.06, 0.9], [0.75, 0.06, 0.9], [-0.75, 0.06, -0.9], [0.75, 0.06, -0.9]].map((p, i) => (
          <group key={i} ref={(el) => (wheelsRef.current[i] = el)} position={p} rotation={[0, 0, Math.PI / 2]}>
            <mesh>
              <cylinderGeometry args={[0.26, 0.26, 0.22, 16]} />
              <meshStandardMaterial color="#0f172a" roughness={0.9} />
            </mesh>
            <mesh>
              <cylinderGeometry args={[0.14, 0.14, 0.24, 10]} />
              <meshStandardMaterial color="#e5e7eb" metalness={0.85} roughness={0.2} />
            </mesh>
          </group>
        ))}
        {/* Sharp LED Taillight bar */}
        <mesh position={[0, 0.31, 1.54]}>
          <boxGeometry args={[1.32, 0.07, 0.05]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={3.8} />
        </mesh>
      </group>
    </>
  )
}

export default function InteractiveHighwayScene({ controlsRef, onTelemetry }) {
  return (
    <Canvas dpr={[1, 1.5]} camera={{ position: [0.35, 3.0, 7.6], fov: 46 }} className="h-full w-full" aria-hidden="true">
      <HighwayGameWorld controlsRef={controlsRef} onTelemetry={onTelemetry} />
    </Canvas>
  )
}
