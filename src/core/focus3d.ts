import { equipmentHeight, footprintSize } from './equipmentGeometry'
import { endGeometry, resolveEnd } from './pipeEnds'
import type { Point3, Scene } from './scene'
import type { Vec3 } from './sceneToBoxes'
import { pointAtOffset, wallLength } from './wallGeometry'

/** What the 3D camera turns to: a point (m, three.js axes) and the size around it (m). */
export interface Focus3d {
  center: Vec3
  /** Radius of a sphere around the element (m), at least `MIN_FOCUS_RADIUS`. */
  radius: number
}

/** Smallest focus radius (m), so tiny elements are not looked at from millimetres. */
export const MIN_FOCUS_RADIUS = 0.15

const MM = 1 / 1000
const toWorld = (p: Point3): Vec3 => [p.x * MM + 0, p.z * MM + 0, -p.y * MM + 0]
const focus = (center: Point3, radiusMm: number): Focus3d => ({
  center: toWorld(center),
  radius: Math.max(radiusMm * MM, MIN_FOCUS_RADIUS),
})

/** Focus of a box given by its centre and size (mm). */
const boxFocus = (center: Point3, width: number, depth: number, height: number) =>
  focus(center, Math.hypot(width, depth, height) / 2)

/** The element a selection refers to, as a 3D focus; null when there is none. */
export function focusOf(
  scene: Scene,
  selection: { kind: string; id: string } | null,
): Focus3d | null {
  if (!selection) return null
  const { kind, id } = selection
  if (kind === 'equipment') {
    const e = scene.equipment.find((x) => x.id === id)
    if (!e) return null
    const { width, depth } = footprintSize(e.type)
    const height = equipmentHeight(e.type)
    const center = { ...e.position, z: e.elevation + height / 2 }
    return boxFocus(center, width, depth, height)
  }
  if (kind === 'pipe') {
    const pipe = scene.pipes.find((p) => p.id === id)
    const points = pipe?.route ?? []
    if (points.length === 0) return null
    const min = (k: 'x' | 'y' | 'z') => Math.min(...points.map((p) => p[k]))
    const max = (k: 'x' | 'y' | 'z') => Math.max(...points.map((p) => p[k]))
    const center = {
      x: (min('x') + max('x')) / 2,
      y: (min('y') + max('y')) / 2,
      z: (min('z') + max('z')) / 2,
    }
    return boxFocus(center, max('x') - min('x'), max('y') - min('y'), max('z') - min('z'))
  }
  if (kind === 'terminal') {
    const resolved = resolveEnd(scene, { kind: 'terminal', terminalId: id })
    const geometry = resolved ? endGeometry(scene, resolved) : null
    return geometry ? focus(geometry.point, 0) : null
  }
  if (kind === 'wall') {
    const wall = scene.walls.find((w) => w.id === id)
    if (!wall) return null
    const length = wallLength(wall)
    const mid = pointAtOffset(wall, length / 2)
    return boxFocus({ ...mid, z: wall.height / 2 }, length, wall.thickness, wall.height)
  }
  if (kind === 'opening') {
    const opening = scene.openings.find((o) => o.id === id)
    const wall = opening && scene.walls.find((w) => w.id === opening.wallId)
    if (!opening || !wall) return null
    const mid = pointAtOffset(wall, opening.offset + opening.width / 2)
    const z = opening.sillHeight + opening.height / 2
    return boxFocus({ ...mid, z }, opening.width, wall.thickness, opening.height)
  }
  if (kind === 'obstacle' || kind === 'zone') {
    const box = [...scene.obstacles, ...scene.zones].find((b) => b.id === id)
    if (!box) return null
    const center = { ...box.center, z: box.bottom + box.height / 2 }
    return boxFocus(center, box.width, box.depth, box.height)
  }
  return null
}
