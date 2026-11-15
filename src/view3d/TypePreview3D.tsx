import { OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useMemo } from 'react'
import { Quaternion, Vector3 } from 'three'
import { directionVector } from '../core/equipmentGeometry'
import { equipmentTo3d, UNKNOWN_SYSTEM_COLOR } from '../core/equipmentTo3d'
import { createEmptyScene, type EquipmentType, type SystemDef } from '../core/scene'
import { Equipment3D } from './Equipment3D'
import { StudioLights } from './Studio'
import { TagLabel } from './TagLabel'

interface Props {
  type: EquipmentType
  systems: SystemDef[]
}

const UP = new Vector3(0, 1, 0)
const MM = 1 / 1000

/** Where a port marker goes (m): the port point, its arrow and the arrow's turn. */
function markerGeometry(type: EquipmentType, index: number, size: number) {
  const port = type.ports[index]!
  const { x, y, z } = port.position
  const d = directionVector(port.direction)
  // Equipment local mm (x, y back, z up) -> three.js m (x, y up, z = -y).
  const position = new Vector3(x * MM, z * MM, -y * MM)
  const dir = new Vector3(d.x, d.z, -d.y)
  const r = size * 0.02
  const length = size * 0.16
  return {
    position,
    middle: position.clone().addScaledVector(dir, length / 2),
    tip: position.clone().addScaledVector(dir, length),
    direction: dir,
    quaternion: new Quaternion().setFromUnitVectors(UP, dir),
    r,
    length,
  }
}

/** Port point with an arrow in its direction and its id, sized to the equipment. */
function PortMarker({
  type,
  index,
  color,
  size,
}: {
  type: EquipmentType
  index: number
  color: string
  size: number
}) {
  const { position, middle, tip, direction, quaternion, r, length } = markerGeometry(
    type,
    index,
    size,
  )
  const port = type.ports[index]!
  return (
    <group>
      <mesh position={position} renderOrder={10}>
        <sphereGeometry args={[r, 16, 12]} />
        <meshBasicMaterial color={color} depthTest={false} transparent />
      </mesh>
      <mesh position={middle} quaternion={quaternion} renderOrder={10}>
        <cylinderGeometry args={[r * 0.35, r * 0.35, length, 8]} />
        <meshBasicMaterial color={color} depthTest={false} transparent />
      </mesh>
      <mesh position={tip} quaternion={quaternion} renderOrder={10}>
        <coneGeometry args={[r * 0.9, r * 2.4, 12]} />
        <meshBasicMaterial color={color} depthTest={false} transparent />
      </mesh>
      <TagLabel
        text={port.id}
        position={tip
          .clone()
          .addScaledVector(direction, r * 3)
          .toArray()}
        height={size * 0.07}
        border={color}
      />
    </group>
  )
}

/**
 * Turnable 3D picture of a catalogue type: the model (or its true-size body) with every port
 * marked where it is defined, in the colour of its system.
 */
export function TypePreview3D({ type, systems }: Props) {
  const item = useMemo(() => {
    const scene = createEmptyScene()
    scene.settings.systems = systems
    scene.equipment = [
      {
        id: 'preview',
        tag: type.tagPrefix,
        type,
        position: { x: 0, y: 0 },
        elevation: 0,
        rotation: 0,
      },
    ]
    return equipmentTo3d(scene)[0]!
  }, [type, systems])
  const shape = type.shape
  const width = shape.kind === 'box' ? shape.width : shape.diameter
  const depth = shape.kind === 'box' ? shape.depth : shape.diameter
  const size = Math.max(width, depth, shape.height) * MM
  const target: [number, number, number] = [0, (shape.height * MM) / 2, 0]
  const distance = size * 2.6
  const color = (systemId: string) =>
    systems.find((s) => s.id === systemId)?.color ?? UNKNOWN_SYSTEM_COLOR

  return (
    <Canvas
      className="type-preview-3d"
      frameloop="demand"
      dpr={[1, 2]}
      camera={{
        fov: 30,
        near: size / 100,
        far: size * 50,
        position: [distance * 0.55, target[1] + distance * 0.35, distance * 0.8],
      }}
      aria-label="3D predogled naprave"
    >
      <color attach="background" args={['#0f1b17']} />
      <StudioLights />
      <Equipment3D
        item={item}
        selected={false}
        conflict={false}
        hiddenSystems={[]}
        showPorts={false}
        showTag={false}
      />
      {type.ports.map((port, index) => (
        <PortMarker
          key={port.id}
          type={type}
          index={index}
          color={color(port.systemId)}
          size={size}
        />
      ))}
      <gridHelper args={[size * 3, 12, '#2a4037', '#1a2a24']} />
      <OrbitControls makeDefault target={target} enableDamping={false} />
    </Canvas>
  )
}
