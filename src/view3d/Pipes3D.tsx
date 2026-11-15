import { useMemo } from 'react'
import { Matrix4, Quaternion, Vector3 } from 'three'
import type { PipeElbow3d, PipeSegment3d, Pipes3d } from '../core/pipesTo3d'
import type { PipeLook } from '../stores/editorStore'
import { clickHandlers, type ClickHandlers } from './clickHandlers'
import { illustrationTextures } from './textures'

const UP = new Vector3(0, 1, 0)
const SELECTED = '#08df9c'
/** Press fittings are a little darker and smoother than the drawn tube. */
const FITTING = '#b8703f'

interface MaterialProps {
  color: string
  look: PipeLook
  highlight: boolean
  ghost: boolean
  /** Which copper texture: along a straight tube or along a bend. */
  shape?: 'straight' | 'bend' | 'fitting'
}

/**
 * Drawn copper (brushed streaks, metallic, reflecting the studio light) or the plain
 * system colour.
 */
function PipeMaterial({ color, look, highlight, ghost, shape = 'straight' }: MaterialProps) {
  const t = illustrationTextures()
  const copper = look === 'copper'
  const fitting = shape === 'fitting'
  const map = shape === 'bend' ? t.copperBend : t.copperStraight
  const roughnessMap = shape === 'bend' ? t.copperBendRoughness : t.copperStraightRoughness
  return (
    <meshStandardMaterial
      color={copper ? (fitting ? FITTING : '#ffffff') : color}
      map={copper && !fitting ? map : null}
      roughnessMap={copper && !fitting ? roughnessMap : null}
      metalness={copper ? 0.85 : 0.15}
      roughness={copper ? (fitting ? 0.28 : 0.6) : 0.45}
      emissive={highlight ? SELECTED : '#000000'}
      emissiveIntensity={highlight ? 0.55 : 0}
      transparent={ghost}
      opacity={ghost ? 0.45 : 1}
    />
  )
}

/** Matte foam sleeve of an insulated pipe (copper look) or the system colour, lighter. */
function InsulationMaterial({ color, look, highlight, ghost }: MaterialProps) {
  const copper = look === 'copper'
  return (
    <meshStandardMaterial
      color={copper ? '#ffffff' : color}
      map={copper ? illustrationTextures().foam : null}
      roughness={0.95}
      metalness={0}
      emissive={highlight ? SELECTED : '#000000'}
      emissiveIntensity={highlight ? 0.4 : 0}
      transparent
      opacity={ghost ? 0.35 : copper ? 1 : 0.55}
    />
  )
}

/** Cylinder between two points with the pipe's true outer diameter. */
function Segment({
  segment,
  handlers,
  ...material
}: { segment: PipeSegment3d; handlers?: ClickHandlers } & Omit<MaterialProps, 'color'>) {
  const [sx, sy, sz] = segment.start
  const [ex, ey, ez] = segment.end
  const { position, quaternion, length } = useMemo(() => {
    const dir = new Vector3(ex - sx, ey - sy, ez - sz)
    const length = dir.length()
    return {
      position: [(sx + ex) / 2, (sy + ey) / 2, (sz + ez) / 2] as [number, number, number],
      quaternion: new Quaternion().setFromUnitVectors(UP, dir.normalize()),
      length,
    }
  }, [sx, sy, sz, ex, ey, ez])
  if (length < 1e-6) return null
  const outer = segment.radius + (segment.insulation ?? 0)
  return (
    <group position={position} quaternion={quaternion} {...handlers}>
      <mesh>
        <cylinderGeometry args={[segment.radius, segment.radius, length, 20]} />
        <PipeMaterial color={segment.color} {...material} />
      </mesh>
      {outer > segment.radius && (
        <mesh>
          <cylinderGeometry args={[outer, outer, length, 20, 1, true]} />
          <InsulationMaterial color={segment.color} {...material} />
        </mesh>
      )}
    </group>
  )
}

/** Press ring at one end of a bend: a short, slightly thicker sleeve along `axis`. */
function FittingRing({
  at,
  axis,
  radius,
  ...material
}: { at: Vector3; axis: Vector3; radius: number } & Omit<MaterialProps, 'color'>) {
  const quaternion = useMemo(() => new Quaternion().setFromUnitVectors(UP, axis), [axis])
  return (
    <mesh position={at} quaternion={quaternion}>
      <cylinderGeometry args={[radius * 1.22, radius * 1.22, radius * 1.4, 20]} />
      <PipeMaterial color="" {...material} shape="fitting" />
    </mesh>
  )
}

/** Smooth bend: a quarter torus turned into the plane of the two runs. */
function Elbow({
  elbow,
  handlers,
  ...material
}: { elbow: PipeElbow3d; handlers?: ClickHandlers } & Omit<MaterialProps, 'color'>) {
  const matrix = useMemo(() => {
    const x = new Vector3(...elbow.xAxis)
    const y = new Vector3(...elbow.yAxis)
    const z = new Vector3().crossVectors(x, y)
    return new Matrix4().makeBasis(x, y, z).setPosition(...elbow.center)
  }, [elbow.xAxis, elbow.yAxis, elbow.center])
  // Ends of the arc and the run directions there (for the press rings).
  const ends = useMemo(() => {
    const c = new Vector3(...elbow.center)
    const x = new Vector3(...elbow.xAxis)
    const y = new Vector3(...elbow.yAxis)
    return [
      { at: c.clone().addScaledVector(x, elbow.bendRadius), axis: y },
      { at: c.clone().addScaledVector(y, elbow.bendRadius), axis: x },
    ]
  }, [elbow.center, elbow.xAxis, elbow.yAxis, elbow.bendRadius])
  const outer = elbow.radius + (elbow.insulation ?? 0)
  const insulated = outer > elbow.radius
  return (
    <group {...handlers}>
      <mesh matrix={matrix} matrixAutoUpdate={false}>
        <torusGeometry args={[elbow.bendRadius, elbow.radius, 14, 12, Math.PI / 2]} />
        <PipeMaterial color={elbow.color} {...material} shape="bend" />
      </mesh>
      {insulated ? (
        <mesh matrix={matrix} matrixAutoUpdate={false}>
          <torusGeometry args={[elbow.bendRadius, outer, 14, 12, Math.PI / 2]} />
          <InsulationMaterial color={elbow.color} {...material} />
        </mesh>
      ) : (
        material.look === 'copper' &&
        ends.map((end, i) => (
          <FittingRing key={i} at={end.at} axis={end.axis} radius={elbow.radius} {...material} />
        ))
      )}
    </group>
  )
}

interface Props {
  pipes: Pipes3d
  hiddenSystems: readonly string[]
  selectedPipeId: string | null
  look?: PipeLook
  /** Proposed pipes (not yet accepted) are drawn transparent. */
  ghost?: boolean
  /** Click on a pipe (not after dragging the view). */
  onSelect?: (pipeId: string) => void
}

/** Pipes (straight runs, bends) and wall-terminal stubs. */
export function Pipes3D({
  pipes,
  hiddenSystems,
  selectedPipeId,
  look = 'system',
  ghost = false,
  onSelect,
}: Props) {
  const visible = (systemId: string) => !hiddenSystems.includes(systemId)
  const pick = (pipeId: string) =>
    clickHandlers(onSelect && pipeId ? () => onSelect(pipeId) : undefined)
  return (
    <group>
      {pipes.segments
        .filter((s) => visible(s.systemId))
        .map((s) => (
          <Segment
            key={s.key}
            handlers={pick(s.pipeId)}
            segment={s}
            look={look}
            highlight={s.pipeId === selectedPipeId}
            ghost={ghost}
          />
        ))}
      {pipes.elbows
        .filter((e) => visible(e.systemId))
        .map((e) => (
          <Elbow
            key={e.key}
            handlers={pick(e.pipeId)}
            elbow={e}
            look={look}
            highlight={e.pipeId === selectedPipeId}
            ghost={ghost}
          />
        ))}
      {pipes.joints
        .filter((j) => visible(j.systemId))
        .map((j) => (
          <mesh key={j.key} position={j.center}>
            <sphereGeometry args={[j.radius, 16, 12]} />
            <PipeMaterial
              color={j.color}
              look={look}
              highlight={j.pipeId === selectedPipeId}
              ghost={ghost}
            />
          </mesh>
        ))}
      {pipes.terminals
        .filter((t) => visible(t.systemId))
        .map((t) => (
          <Segment
            key={t.key}
            segment={{ ...t, radius: t.radius * 1.15 }}
            look="system"
            highlight={false}
            ghost={ghost}
          />
        ))}
    </group>
  )
}
