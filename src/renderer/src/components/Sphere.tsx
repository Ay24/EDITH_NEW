import { Canvas, useFrame } from '@react-three/fiber'
import { useRef, useMemo, useEffect, useState } from 'react'
import * as THREE from 'three'
import { irisService } from '@renderer/services/Iris-voice-ai'

type OrbState = 'idle' | 'listening' | 'speaking'

// Color palettes per state
const STATE_COLORS = {
  idle:      { start: '#00c3ff', end: '#ffffff' },   // Cool cyan — calm
  listening: { start: '#00ff88', end: '#ffffff' },   // Bright emerald green — active mic
  speaking:  { start: '#a855f7', end: '#f0abfc' },   // Purple/violet — AI speaking
}

const CustomParticleSphere = ({ count = 3000, orbState }: { count?: number; orbState: OrbState }) => {
  const mesh = useRef<THREE.Points>(null)
  const dataArray = useMemo(() => new Uint8Array(128), [])

  // Reactive color targets — update when state changes
  const colorStart  = useRef(new THREE.Color(STATE_COLORS.idle.start))
  const colorEnd    = useRef(new THREE.Color(STATE_COLORS.idle.end))
  const colorTarget = useMemo(() => new THREE.Color(), [])
  const lerpedColor = useRef(new THREE.Color(STATE_COLORS.idle.start))

  useEffect(() => {
    const palette = STATE_COLORS[orbState]
    colorStart.current.set(palette.start)
    colorEnd.current.set(palette.end)
  }, [orbState])

  const { positions, originalPositions, spreadFactors } = useMemo(() => {
    const pos    = new Float32Array(count * 3)
    const orig   = new Float32Array(count * 3)
    const spread = new Float32Array(count)

    for (let i = 0; i < count; i++) {
      const x = Math.random() * 2 - 1
      const y = Math.random() * 2 - 1
      const z = Math.random() * 2 - 1
      const vector = new THREE.Vector3(x, y, z).normalize().multiplyScalar(2)
      pos[i * 3]     = orig[i * 3]     = vector.x
      pos[i * 3 + 1] = orig[i * 3 + 1] = vector.y
      pos[i * 3 + 2] = orig[i * 3 + 2] = vector.z
      spread[i] = Math.random()
    }
    return { positions: pos, originalPositions: orig, spreadFactors: spread }
  }, [count])

  useFrame((state, delta) => {
    if (!state.clock.running || !mesh.current) return

    // Rotation speed — faster when active
    const rotSpeed = orbState === 'idle' ? 0.04 : orbState === 'listening' ? 0.18 : 0.12
    mesh.current.rotation.y += delta * rotSpeed
    mesh.current.rotation.z += delta * rotSpeed * 0.6

    // Audio volume from microphone analyser
    let volume = 0
    if (irisService.analyser) {
      irisService.analyser.getByteFrequencyData(dataArray)
      let sum = 0
      for (let i = 0; i < dataArray.length; i++) sum += dataArray[i]
      volume = sum / dataArray.length / 128
    }

    // Synthetic pulse when speaking (no mic input) — heartbeat wave
    if (orbState === 'speaking') {
      volume = Math.max(volume, 0.25 + Math.sin(state.clock.elapsedTime * 6) * 0.2)
    }
    if (orbState === 'idle') {
      // Gentle idle breathe
      volume = 0.05 + Math.sin(state.clock.elapsedTime * 1.2) * 0.04
    }

    // Smoothly interpolate color toward target
    colorTarget.lerpColors(colorStart.current, colorEnd.current, Math.min(volume * 1.5, 1))
    lerpedColor.current.lerp(colorTarget, 0.08)
    ;(mesh.current.material as THREE.PointsMaterial).color.copy(lerpedColor.current)

    // Particle expansion
    const currentPos = mesh.current.geometry.attributes.position.array as Float32Array
    const expansionMultiplier = orbState === 'speaking' ? 0.6 : orbState === 'listening' ? 0.5 : 0.25
    for (let i = 0; i < count; i++) {
      const ix = i * 3, iy = i * 3 + 1, iz = i * 3 + 2
      const expansion = 1 + volume * spreadFactors[i] * expansionMultiplier
      currentPos[ix] = originalPositions[ix] * expansion
      currentPos[iy] = originalPositions[iy] * expansion
      currentPos[iz] = originalPositions[iz] * expansion
    }
    mesh.current.geometry.attributes.position.needsUpdate = true

    // Dynamic point size
    const mat = mesh.current.material as THREE.PointsMaterial
    const targetSize = orbState === 'idle' ? 0.010 : orbState === 'listening' ? 0.016 : 0.013
    mat.size += (targetSize - mat.size) * 0.05
  })

  return (
    <points ref={mesh}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color="#00c3ff"
        size={0.012}
        transparent={true}
        opacity={0.9}
        sizeAttenuation={true}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  )
}

const Sphere = () => {
  const [orbState, setOrbState] = useState<OrbState>('idle')

  useEffect(() => {
    const handler = (e: Event) => {
      const state = (e as CustomEvent).detail as OrbState
      setOrbState(state)
    }
    window.addEventListener('edith-orb-state', handler)
    return () => window.removeEventListener('edith-orb-state', handler)
  }, [])

  // Glow ring color under the orb
  const ringColor = {
    idle:      'shadow-[0_0_60px_20px_rgba(0,195,255,0.12)]',
    listening: 'shadow-[0_0_80px_30px_rgba(0,255,136,0.22)]',
    speaking:  'shadow-[0_0_80px_30px_rgba(168,85,247,0.22)]',
  }[orbState]

  return (
    <div className={`w-full h-full relative transition-all duration-700 rounded-full ${ringColor}`}>
      <Canvas
        camera={{ position: [0, 0, 4.5] }}
        dpr={[1, 1.5]}
        performance={{ min: 0.5 }}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
      >
        <ambientLight intensity={0.6} />
        <CustomParticleSphere orbState={orbState} />
      </Canvas>

      {/* State label badge under orb */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 pointer-events-none">
        <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${
          orbState === 'idle'      ? 'bg-cyan-400' :
          orbState === 'listening' ? 'bg-emerald-400' :
                                     'bg-purple-400'
        }`} />
        <span className={`text-[9px] font-mono font-bold tracking-[0.25em] uppercase ${
          orbState === 'idle'      ? 'text-cyan-500/60' :
          orbState === 'listening' ? 'text-emerald-400/80' :
                                     'text-purple-400/80'
        }`}>
          {orbState === 'idle' ? 'STANDBY' : orbState === 'listening' ? 'LISTENING' : 'SPEAKING'}
        </span>
      </div>
    </div>
  )
}

export default Sphere
