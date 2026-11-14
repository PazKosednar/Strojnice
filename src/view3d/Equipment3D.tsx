import { Edges } from '@react-three/drei'
import { useMemo } from 'react'
import { Quaternion, Vector3 } from 'three'
import type { Equipment3d, Port3d } from '../core/equipmentTo3d'
import { ModelMesh } from './ModelMesh'
import { TagLabel } from './TagLabel'
import { clickHandlers } from './clickHandlers'
import { illustrationTextures } from './textures'

const COLORS = {
  body: '#f2f3f1',
  selected: '#9cc0ff',
  conflict: '#f1b0b0',
  edges: '#c3c6c4',
}

const UP = new Vector3(0, 1, 0)
const BRASS = '#c9a54e'

/**
 * Connection nipple pointing where the pipe leaves the equipment: brass, with a band in the
 * system colour so the medium stays recognisable.
 */
function PortStub({ port }: { port: Port3d }) {
  const [dx, dy, dz] = port.direction
  // A cylinder's axis is +y; turn it to the port direction.
  const quaternion = useMemo(
    () => new Quaternion().setFromUnitVectors(UP, new Vector3(dx, dy, dz)),
    [dx, dy, dz],
  )
  return (
    <group position={port.center} quaternion={quaternion}>
      <mesh>
        <cylinderGeometry args={[port.radius, port.radius, port.length, 16]} />
        <meshStandardMaterial color={BRASS} metalness={0.85} roughness={0.35} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[port.radius * 1.12, port.radius * 1.12, port.length * 0.35, 16]} />
        <meshStandardMaterial color={port.color} roughness={0.5} />
      </mesh>
    </group>
  )
}

interface Props {
  item: Equipment3d
  selected: boolean
  conflict: boolean
  hiddenSystems: readonly string[]
  /** Symbolic port stubs (the catalogue preview draws its own markers). */
  showPorts?: boolean
  showTag?: boolean
  /** Click on the item (not after dragging the view). */
  onSelect?: () => void
}

/** One placed equipment item: body in true dimensions, port stubs and the tag label. */
export function Equipment3D({
  item,
  selected,
  conflict,
  hiddenSystems,
  showPorts = true,
  showTag = true,
  onSelect,
}: Props) {
  const color = conflict ? COLORS.conflict : selected ? COLORS.selected : COLORS.body
  const geometry =
    item.shape.kind === 'box' ? (
      <boxGeometry args={item.shape.size} />
    ) : (
      <cylinderGeometry args={[item.shape.radius, item.shape.radius, item.shape.height, 40]} />
    )
  const body = (
    <mesh position={item.center} rotation-y={item.rotationY}>
      {geometry}
      {/* Powder-coated casing: white, a faint orange peel, a clear lacquer gloss. */}
      <meshPhysicalMaterial
        color={color}
        roughness={0.55}
        roughnessMap={illustrationTextures().enamelRoughness}
        metalness={0.05}
        clearcoat={0.6}
        clearcoatRoughness={0.25}
      />
      <Edges color={COLORS.edges} />
    </mesh>
  )
  return (
    <group {...clickHandlers(onSelect)}>
      {item.model ? (
        <>
          <ModelMesh
            path={item.model.path}
            base={item.model.base}
            equipmentRotationY={item.rotationY}
            modelRotationY={item.model.rotationY}
            offset={item.model.offset}
            fallback={body}
          />
          {(selected || conflict) && (
            // Outline of the type dimensions, so selection and conflicts stay visible.
            <mesh position={item.center} rotation-y={item.rotationY}>
              {geometry}
              <meshBasicMaterial visible={false} />
              <Edges color={conflict ? '#dc2626' : '#2563eb'} lineWidth={2} />
            </mesh>
          )}
        </>
      ) : (
        body
      )}
      {showPorts &&
        item.ports
          .filter((port) => !hiddenSystems.includes(port.systemId))
          .map((port) => <PortStub key={port.key} port={port} />)}
      {showTag && <TagLabel text={item.tag} position={item.labelPosition} />}
    </group>
  )
}
