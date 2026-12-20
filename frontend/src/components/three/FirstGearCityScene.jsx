import { useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'

/* ---------- Shared Detailed Car ---------- */
function DetailedCar({ path, speed, offset, color, isNight, signalRef, onClick, isHero = false }) {
  const groupRef = useRef()
  const wheelRefs = useRef([])
  const tRef = useRef(offset)
  const tmpPos = useMemo(() => new THREE.Vector3(), [])
  const tmpTan = useMemo(() => new THREE.Vector3(), [])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const phase = signalRef?.current
    const nearStop = signalRef && ((tRef.current > 0.21 && tRef.current < 0.238) || (tRef.current > 0.71 && tRef.current < 0.738))
    const shouldStop = nearStop && phase === 'red'
    if (!shouldStop) {
      tRef.current = (tRef.current + speed * dt) % 1
      for (const w of wheelRefs.current) {
        if (w) w.rotation.x += dt * speed * 48
      }
    }
    path.getPointAt(tRef.current, tmpPos)
    path.getTangentAt(tRef.current, tmpTan)
    if (groupRef.current) {
      groupRef.current.position.set(tmpPos.x, 0.22, tmpPos.z)
      groupRef.current.rotation.y = Math.atan2(tmpTan.x, tmpTan.z)
    }
  })

  return (
    <group ref={groupRef} onClick={(e) => { e.stopPropagation(); onClick?.('car') }}>
      {/* Lower chassis */}
      <RoundedBox args={[0.96, 0.28, 1.95]} radius={0.07} castShadow position={[0, 0.18, 0]}>
        <meshStandardMaterial color={color} roughness={0.28} metalness={0.42} />
      </RoundedBox>
      {/* Cabin greenhouse */}
      <RoundedBox args={[0.8, 0.34, 1.02]} radius={0.09} castShadow position={[0, 0.48, -0.06]}>
        <meshStandardMaterial color={isNight ? '#1e293b' : '#e0f2fe'} roughness={0.12} metalness={0.65} />
      </RoundedBox>
      {/* Roof cap */}
      <RoundedBox args={[0.74, 0.07, 0.78]} radius={0.03} position={[0, 0.66, -0.08]}>
        <meshStandardMaterial color={color} roughness={0.25} metalness={0.4} />
      </RoundedBox>
      {/* Roof L-Learner board */}
      <mesh position={[0, 0.76, -0.06]}>
        <boxGeometry args={[0.28, 0.15, 0.07]} />
        <meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={isNight ? 0.9 : 0.15} />
      </mesh>
      {/* Side mirrors */}
      {[-0.5, 0.5].map((x, i) => (
        <mesh key={i} position={[x, 0.34, 0.25]}>
          <boxGeometry args={[0.14, 0.09, 0.12]} />
          <meshStandardMaterial color={color} />
        </mesh>
      ))}
      {/* Wheels + alloy hubs */}
      {[[-0.48, 0.08, 0.6], [0.48, 0.08, 0.6], [-0.48, 0.08, -0.6], [0.48, 0.08, -0.6]].map((p, i) => (
        <group key={i} ref={(el) => (wheelRefs.current[i] = el)} position={p} rotation={[0, 0, Math.PI / 2]}>
          <mesh>
            <cylinderGeometry args={[0.17, 0.17, 0.15, 16]} />
            <meshStandardMaterial color="#0f172a" roughness={0.9} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.09, 0.09, 0.16, 10]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.2} />
          </mesh>
        </group>
      ))}
      {/* Headlights */}
      {[-0.3, 0.3].map((x, i) => (
        <group key={i}>
          <mesh position={[x, 0.2, 0.98]}>
            <sphereGeometry args={[0.075, 10, 10]} />
            <meshStandardMaterial color="#fef9c3" emissive="#fde047" emissiveIntensity={isNight ? 2.8 : 0.8} />
          </mesh>
          {isNight && (
            <mesh position={[x, 0.06, 2.0]} rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.45, 2.1, 10, 1, true]} />
              <meshBasicMaterial color="#fef08a" transparent opacity={isHero ? 0.16 : 0.1} depthWrite={false} side={THREE.DoubleSide} />
            </mesh>
          )}
        </group>
      ))}
      {/* Taillights */}
      {[-0.3, 0.3].map((x, i) => (
        <mesh key={i} position={[x, 0.2, -0.98]}>
          <boxGeometry args={[0.2, 0.08, 0.04]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={isNight ? 2.2 : 0.6} />
        </mesh>
      ))}
    </group>
  )
}

function DetailedScooter({ path, speed, offset, color, isNight, onClick }) {
  const groupRef = useRef()
  const tRef = useRef(offset)
  const tmpPos = useMemo(() => new THREE.Vector3(), [])
  const tmpTan = useMemo(() => new THREE.Vector3(), [])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    tRef.current = (tRef.current + speed * dt) % 1
    path.getPointAt(tRef.current, tmpPos)
    path.getTangentAt(tRef.current, tmpTan)
    if (groupRef.current) {
      groupRef.current.position.set(tmpPos.x, 0.16, tmpPos.z)
      groupRef.current.rotation.y = Math.atan2(tmpTan.x, tmpTan.z)
    }
  })

  return (
    <group ref={groupRef} onClick={(e) => { e.stopPropagation(); onClick?.('scooter') }}>
      <RoundedBox args={[0.42, 0.3, 1.1]} radius={0.08} castShadow position={[0, 0.2, 0]}>
        <meshStandardMaterial color={color} roughness={0.3} metalness={0.35} />
      </RoundedBox>
      <mesh position={[0, 0.52, 0.36]} rotation={[-0.22, 0, 0]}>
        <boxGeometry args={[0.6, 0.07, 0.07]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position={[0, 0.06, 0.38]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.14, 0.14, 0.12, 12]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>
      <mesh position={[0, 0.06, -0.38]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.14, 0.14, 0.12, 12]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>
      {/* Rider */}
      <mesh position={[0, 0.72, -0.05]} castShadow>
        <capsuleGeometry args={[0.16, 0.3, 6, 10]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>
      <mesh position={[0, 1.09, -0.02]}>
        <sphereGeometry args={[0.17, 12, 12]} />
        <meshStandardMaterial color="#ffb547" roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.36, 0.56]}>
        <sphereGeometry args={[0.065, 8, 8]} />
        <meshStandardMaterial color="#fef9c3" emissive="#fde047" emissiveIntensity={isNight ? 2.5 : 0.6} />
      </mesh>
    </group>
  )
}

function Pedestrian({ startX, startZ, axis = 'x', range = 3.2, speed = 0.7, phase = 0, shirt = '#39d5ff' }) {
  const ref = useRef()
  const tRef = useRef(phase)
  useFrame((_, delta) => {
    tRef.current += Math.min(delta, 0.05) * speed
    const offset = Math.sin(tRef.current) * range
    const bob = Math.abs(Math.sin(tRef.current * 6)) * 0.06
    if (ref.current) {
      ref.current.position.set(
        axis === 'x' ? startX + offset : startX,
        0.34 + bob,
        axis === 'z' ? startZ + offset : startZ
      )
    }
  })
  return (
    <group ref={ref}>
      <mesh castShadow>
        <capsuleGeometry args={[0.13, 0.24, 5, 10]} />
        <meshStandardMaterial color={shirt} />
      </mesh>
      <mesh position={[0, 0.34, 0]}>
        <sphereGeometry args={[0.11, 10, 10]} />
        <meshStandardMaterial color="#fcd34d" />
      </mesh>
    </group>
  )
}

function TrafficSignal({ position, signalRef }) {
  const redRef = useRef()
  const amberRef = useRef()
  const greenRef = useRef()

  useFrame(() => {
    const phase = signalRef.current
    if (redRef.current) redRef.current.emissiveIntensity = phase === 'red' ? 3.4 : 0.15
    if (amberRef.current) amberRef.current.emissiveIntensity = phase === 'amber' ? 3.4 : 0.15
    if (greenRef.current) greenRef.current.emissiveIntensity = phase === 'green' ? 3.4 : 0.15
  })

  return (
    <group position={position}>
      <mesh position={[0, 1.15, 0]}>
        <cylinderGeometry args={[0.06, 0.08, 2.3, 8]} />
        <meshStandardMaterial color="#475569" />
      </mesh>
      <RoundedBox args={[0.34, 0.9, 0.28]} radius={0.05} position={[0, 2.3, 0]}>
        <meshStandardMaterial color="#0f172a" />
      </RoundedBox>
      <mesh position={[0, 2.57, 0.15]}>
        <sphereGeometry args={[0.095, 10, 10]} />
        <meshStandardMaterial ref={redRef} color="#ef4444" emissive="#ef4444" emissiveIntensity={0.2} />
      </mesh>
      <mesh position={[0, 2.3, 0.15]}>
        <sphereGeometry args={[0.095, 10, 10]} />
        <meshStandardMaterial ref={amberRef} color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.2} />
      </mesh>
      <mesh position={[0, 2.03, 0.15]}>
        <sphereGeometry args={[0.095, 10, 10]} />
        <meshStandardMaterial ref={greenRef} color="#22c55e" emissive="#22c55e" emissiveIntensity={3.2} />
      </mesh>
    </group>
  )
}

function StreetLight({ position, isNight }) {
  return (
    <group position={position}>
      <mesh position={[0, 1.25, 0]}>
        <cylinderGeometry args={[0.045, 0.065, 2.5, 6]} />
        <meshStandardMaterial color="#64748b" />
      </mesh>
      <mesh position={[0, 2.52, 0]}>
        <sphereGeometry args={[0.16, 10, 10]} />
        <meshStandardMaterial color="#fef08a" emissive="#fde047" emissiveIntensity={isNight ? 3.2 : 0.35} />
      </mesh>
    </group>
  )
}

function Tree({ position, scale = 1, isNight }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.35, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.13, 0.7, 7]} />
        <meshStandardMaterial color="#92400e" />
      </mesh>
      <mesh position={[0, 0.95, 0]} castShadow>
        <coneGeometry args={[0.62, 0.95, 8]} />
        <meshStandardMaterial color={isNight ? '#0f766e' : '#16a34a'} roughness={0.75} />
      </mesh>
      <mesh position={[0, 1.48, 0]} castShadow>
        <coneGeometry args={[0.45, 0.85, 8]} />
        <meshStandardMaterial color={isNight ? '#14b8a6' : '#22c55e'} roughness={0.7} />
      </mesh>
    </group>
  )
}

function BuildingTower({ position, size, color, isNight }) {
  const [w, h, d] = size
  return (
    <group position={[position[0], h / 2, position[2]]}>
      <RoundedBox args={[w, h, d]} radius={0.12} castShadow receiveShadow>
        <meshStandardMaterial color={isNight ? '#1e293b' : color} roughness={0.48} metalness={0.15} />
      </RoundedBox>
      {/* Glowing window bands */}
      {[0.25, 0.0, -0.25].map((fy, i) => (
        <mesh key={i} position={[0, h * fy, d / 2 + 0.015]}>
          <boxGeometry args={[w * 0.74, h * 0.11, 0.03]} />
          <meshStandardMaterial
            color={isNight ? '#38bdf8' : '#dbeafe'}
            emissive={isNight ? '#38bdf8' : '#93c5fd'}
            emissiveIntensity={isNight ? 0.95 : 0.25}
          />
        </mesh>
      ))}
    </group>
  )
}

function CameraRig({ isMobile, skipIntro, compact }) {
  const { camera, pointer } = useThree()
  const introRef = useRef(skipIntro || compact ? 1 : 0)

  useFrame((_, delta) => {
    if (introRef.current < 1) {
      introRef.current = Math.min(1, introRef.current + Math.min(delta, 0.05) * 0.55)
    }
    const ease = 1 - Math.pow(1 - introRef.current, 3)
    const baseD = compact ? 15.5 : isMobile ? 19 : 16.5
    const baseY = compact ? 9.5 : isMobile ? 11.5 : 9.8
    const targetX = (isMobile ? 0 : pointer.x * 1.4) + THREE.MathUtils.lerp(baseD * 1.2, baseD * 0.85, ease)
    const targetY = THREE.MathUtils.lerp(baseY * 1.35, baseY, ease) + (isMobile ? 0 : pointer.y * 0.65)
    const targetZ = THREE.MathUtils.lerp(baseD * 1.25, baseD, ease)
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetX, 0.06)
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, 0.06)
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ, 0.06)
    camera.lookAt(0, 0.35, 0)
  })
  return null
}

function CityWorld({ isNight, quality, isMobile, skipIntro, compact, onSelectHotspot }) {
  const signalRef = useRef('green')
  const clockRef = useRef(0)

  useFrame((_, delta) => {
    clockRef.current = (clockRef.current + Math.min(delta, 0.05)) % 14
    if (clockRef.current < 7) signalRef.current = 'green'
    else if (clockRef.current < 9) signalRef.current = 'amber'
    else signalRef.current = 'red'
  })

  // Perfectly circular lanes matching the road ring (inner 5.0, outer 9.0, midline 7.0)
  const outerLoop = useMemo(() => {
    const pts = []
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      pts.push(new THREE.Vector3(Math.cos(a) * 8.0, 0, Math.sin(a) * 8.0))
    }
    return new THREE.CatmullRomCurve3(pts, true)
  }, [])

  const innerLoop = useMemo(() => {
    const pts = []
    for (let i = 0; i < 16; i++) {
      const a = -(i / 16) * Math.PI * 2
      pts.push(new THREE.Vector3(Math.cos(a) * 6.0, 0, Math.sin(a) * 6.0))
    }
    return new THREE.CatmullRomCurve3(pts, true)
  }, [])

  const laneDashes = useMemo(() => {
    const arr = []
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2
      arr.push({ x: Math.cos(a) * 7.0, z: Math.sin(a) * 7.0, rot: -a + Math.PI / 2, key: i })
    }
    return arr
  }, [])

  const trees = quality === 'low'
    ? [[-4.2, -3.5], [4.3, 3.2]]
    : [[-4.0, -3.4], [-3.9, 3.5], [4.2, -3.6], [4.4, 3.1], [-10.4, -4.5], [10.4, 4.5], [-10.2, 5.5], [10.2, -5.5], [0, -10.4]]

  return (
    <>
      {/* Crisp bright daylight OR luminous deep-blue twilight (NEVER pitch black!) */}
      <color attach="background" args={[isNight ? '#0e1b33' : '#cfe5ff']} />
      <fog attach="fog" args={[isNight ? '#0e1b33' : '#cfe5ff', 28, 62]} />

      <hemisphereLight args={[isNight ? '#93c5fd' : '#ffffff', isNight ? '#1e3a5f' : '#86efac', isNight ? 1.15 : 1.05]} />
      <ambientLight intensity={isNight ? 0.55 : 0.65} />
      <directionalLight
        position={[14, 24, 12]}
        intensity={isNight ? 1.15 : 1.75}
        color={isNight ? '#bae6fd' : '#fffbeb'}
        castShadow={quality !== 'low'}
        shadow-mapSize-width={quality === 'high' ? 1024 : 512}
        shadow-mapSize-height={quality === 'high' ? 1024 : 512}
      />
      <directionalLight position={[-12, 10, -10]} intensity={isNight ? 0.6 : 0.55} color="#60a5fa" />

      <CameraRig isMobile={isMobile} skipIntro={skipIntro} compact={compact} />

      {/* Ground island slab with bright turf */}
      <RoundedBox args={[24, 1.0, 24]} radius={0.4} receiveShadow position={[0, -0.5, 0]}>
        <meshStandardMaterial color={isNight ? '#16324f' : '#86efac'} roughness={0.9} />
      </RoundedBox>
      {/* Inner courtyard sidewalk */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} receiveShadow>
        <circleGeometry args={[5.15, 48]} />
        <meshStandardMaterial color={isNight ? '#243b55' : '#e2e8f0'} roughness={0.85} />
      </mesh>
      {/* Outer curb ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <ringGeometry args={[9.05, 9.55, 64]} />
        <meshStandardMaterial color={isNight ? '#334e68' : '#cbd5e1'} roughness={0.85} />
      </mesh>
      {/* Asphalt Road Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]} receiveShadow>
        <ringGeometry args={[5.05, 9.05, 72]} />
        <meshStandardMaterial color={isNight ? '#1f2d42' : '#334155'} roughness={0.88} />
      </mesh>
      {/* Center lane divider dashes */}
      {laneDashes.map((d) => (
        <mesh key={d.key} position={[d.x, 0.04, d.z]} rotation={[0, d.rot, 0]}>
          <boxGeometry args={[0.14, 0.02, 0.72]} />
          <meshStandardMaterial color={isNight ? '#38bdf8' : '#f8fafc'} emissive={isNight ? '#38bdf8' : '#000000'} emissiveIntensity={isNight ? 0.9 : 0} />
        </mesh>
      ))}
      {/* Zebra crossing strips */}
      {[-1.3, -0.7, -0.1, 0.5, 1.1].map((o, idx) => (
        <mesh key={idx} position={[o, 0.045, 7.05]}>
          <boxGeometry args={[0.3, 0.02, 3.6]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
      ))}

      {/* Central FirstGear Driving School Building */}
      <group position={[-1.4, 0, -1.1]} onClick={(e) => { e.stopPropagation(); onSelectHotspot?.('school') }}>
        <RoundedBox args={[3.6, 2.5, 2.8]} radius={0.12} castShadow receiveShadow position={[0, 1.25, 0]}>
          <meshStandardMaterial color={isNight ? '#1e3a5f' : '#ffffff'} roughness={0.35} />
        </RoundedBox>
        {/* Glowing blue glass band */}
        <mesh position={[0, 1.75, 1.42]}>
          <boxGeometry args={[3.2, 0.85, 0.06]} />
          <meshStandardMaterial color="#3478f6" emissive="#3478f6" emissiveIntensity={isNight ? 1.5 : 0.35} />
        </mesh>
        {/* Warm entrance lobby */}
        <mesh position={[0, 0.52, 1.42]}>
          <boxGeometry args={[1.4, 0.98, 0.06]} />
          <meshStandardMaterial color="#fef08a" emissive="#fbbf24" emissiveIntensity={isNight ? 1.3 : 0.2} />
        </mesh>
        {/* Rooftop sign */}
        <RoundedBox args={[2.3, 0.5, 0.26]} radius={0.06} position={[0, 2.8, 0.8]}>
          <meshStandardMaterial color="#0b1628" emissive="#39d5ff" emissiveIntensity={isNight ? 1.6 : 0.45} />
        </RoundedBox>
      </group>

      {/* Maintenance Garage */}
      <group position={[2.25, 0, -1.25]} onClick={(e) => { e.stopPropagation(); onSelectHotspot?.('garage') }}>
        <RoundedBox args={[2.4, 1.6, 2.2]} radius={0.1} castShadow position={[0, 0.8, 0]}>
          <meshStandardMaterial color={isNight ? '#334155' : '#475569'} roughness={0.55} />
        </RoundedBox>
        <mesh position={[0, 0.58, 1.12]}>
          <boxGeometry args={[1.65, 1.0, 0.05]} />
          <meshStandardMaterial color="#ffb547" emissive="#f59e0b" emissiveIntensity={isNight ? 0.6 : 0.1} />
        </mesh>
        <mesh position={[0, 1.65, 0]}>
          <boxGeometry args={[2.55, 0.14, 2.35]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
      </group>

      {/* Practice Zone with cones */}
      <group position={[0.3, 0, 2.15]} onClick={(e) => { e.stopPropagation(); onSelectHotspot?.('practice') }}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <planeGeometry args={[5.6, 2.7]} />
          <meshStandardMaterial color={isNight ? '#1e293b' : '#475569'} />
        </mesh>
        {[[-1.9, 0.2], [-0.7, -0.5], [0.5, 0.5], [1.7, -0.2]].map(([cx, cz], i) => (
          <mesh key={i} position={[cx, 0.22, cz]}>
            <coneGeometry args={[0.16, 0.44, 8]} />
            <meshStandardMaterial color="#fb923c" emissive="#f97316" emissiveIntensity={isNight ? 0.4 : 0} />
          </mesh>
        ))}
      </group>

      {/* Corner City Skyline Towers */}
      {quality !== 'low' && (
        <>
          <BuildingTower position={[-10.1, 0, -9.8]} size={[2.8, 5.2, 2.4]} color="#3b82f6" isNight={isNight} />
          <BuildingTower position={[10.0, 0, -9.6]} size={[2.9, 6.0, 2.5]} color="#6366f1" isNight={isNight} />
          <BuildingTower position={[-10.2, 0, 9.5]} size={[2.6, 4.0, 2.4]} color="#0ea5e9" isNight={isNight} />
          <BuildingTower position={[10.1, 0, 9.3]} size={[2.7, 4.6, 2.3]} color="#64748b" isNight={isNight} />
        </>
      )}

      {/* Trees */}
      {trees.map(([x, z], i) => <Tree key={i} position={[x, 0, z]} scale={0.85 + (i % 3) * 0.14} isNight={isNight} />)}

      {/* Streetlights */}
      {[[-4.6, 4.6], [4.6, 4.6], [-4.6, -4.6], [4.6, -4.6]].map(([x, z], i) => (
        <StreetLight key={i} position={[x, 0, z]} isNight={isNight} />
      ))}

      {/* Working Traffic Signals */}
      <TrafficSignal position={[2.0, 0, 5.1]} signalRef={signalRef} />
      <TrafficSignal position={[-2.0, 0, -5.1]} signalRef={signalRef} />

      {/* Moving Cars (outer lane) */}
      <DetailedCar path={outerLoop} speed={0.072} offset={0.04} color="#3478f6" isNight={isNight} signalRef={signalRef} onClick={onSelectHotspot} isHero />
      <DetailedCar path={outerLoop} speed={0.068} offset={0.54} color="#f59e0b" isNight={isNight} signalRef={signalRef} onClick={onSelectHotspot} />
      {quality !== 'low' && (
        <DetailedCar path={outerLoop} speed={0.07} offset={0.3} color="#10b981" isNight={isNight} signalRef={signalRef} onClick={onSelectHotspot} />
      )}

      {/* Moving Scooters (inner lane) */}
      <DetailedScooter path={innerLoop} speed={0.09} offset={0.22} color="#39d5ff" isNight={isNight} onClick={onSelectHotspot} />
      <DetailedScooter path={innerLoop} speed={0.085} offset={0.72} color="#a855f7" isNight={isNight} onClick={onSelectHotspot} />

      {/* Walking Pedestrians */}
      <Pedestrian startX={-1.8} startZ={4.3} axis="x" range={2.4} speed={0.7} shirt="#39d5ff" />
      <Pedestrian startX={1.9} startZ={-4.3} axis="x" range={2.0} speed={0.62} phase={1.4} shirt="#ffb547" />
    </>
  )
}

export default function FirstGearCityScene({
  isNight = false,
  quality = 'balanced',
  skipIntro = false,
  compact = false,
  onSelectHotspot,
}) {
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768
  const dpr = quality === 'high' ? [1, 2] : quality === 'balanced' ? [1, 1.5] : [1, 1]

  return (
    <Canvas
      shadows={quality !== 'low'}
      dpr={dpr}
      camera={{ position: [14, 11, 17], fov: compact ? 36 : isMobile ? 48 : 38 }}
      aria-label="FirstGear City interactive 3D driving school scene"
      className="h-full w-full"
    >
      <CityWorld
        isNight={isNight}
        quality={quality}
        isMobile={isMobile}
        skipIntro={skipIntro}
        compact={compact}
        onSelectHotspot={onSelectHotspot}
      />
    </Canvas>
  )
}
