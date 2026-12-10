import type { ChosenPair, FreeEnd } from '../connect/proposeConnections'
import { equipmentFootprint, equipmentHeight, footprintContains } from '../equipmentGeometry'
import { endGeometry, resolveEnd } from '../pipeEnds'
import { insulationOf } from '../pipeSize'
import { axisDir, DIRS } from '../routing/stubs'
import { segmentDistance } from '../rules/geometry'
import {
  DRAIN_SYSTEM,
  type IdFactory,
  type Point,
  type Point3,
  type Scene,
  type Wall,
} from '../scene'
import { addTerminal } from '../terminalOps'
import { wallDirection, wallLength } from '../wallGeometry'
import { PLAN_COSTS, type PlanCosts } from './planCosts'

export interface NetworkTerminals {
  scene: Scene
  /** New pipes: each free port to its new terminal, oriented out -> in. */
  pairs: ChosenPair[]
  /** Ports for which no place on a wall was found. */
  failed: FreeEnd[]
}

interface Spot {
  wall: Wall
  offset: number
  height: number
  cost: number
}

const radiusOf = (scene: Scene, systemId: string, diameter: number) =>
  diameter / 2 + insulationOf(scene, systemId)

/** True when a point at a height lies inside a placed equipment body. */
function insideEquipment(scene: Scene, p: Point, z: number, margin: number): boolean {
  return scene.equipment.some((e) => {
    const z0 = e.elevation - margin
    const z1 = e.elevation + equipmentHeight(e.type) + margin
    return z >= z0 && z <= z1 && footprintContains(equipmentFootprint(e), p)
  })
}

/** Is there room for a terminal of radius r at (offset, height) on the wall? */
function spotFree(
  scene: Scene,
  wall: Wall,
  offset: number,
  height: number,
  r: number,
  towards: Point,
  /** Straight run out of the port this terminal serves. */
  portRun: { a: Point3; b: Point3 },
): boolean {
  const gap = scene.settings.pipeSpacing
  for (const o of scene.openings) {
    if (o.wallId !== wall.id) continue
    const alongClash = offset > o.offset - r - gap && offset < o.offset + o.width + r + gap
    const heightClash =
      height > o.sillHeight - r - gap && height < o.sillHeight + o.height + r + gap
    if (alongClash && heightClash) return false
  }
  for (const t of scene.terminals) {
    if (t.wallId !== wall.id) continue
    const reach = r + radiusOf(scene, t.systemId, t.outerDiameter) + gap
    if (Math.abs(t.offset - offset) < reach && Math.abs(t.height - height) < reach) return false
  }
  // The pipe leaves the wall towards the port: its first straight run must be free.
  const d = wallDirection(wall)
  let n = { x: -d.y, y: d.x }
  const axis = { x: wall.start.x + d.x * offset, y: wall.start.y + d.y * offset }
  if ((towards.x - axis.x) * n.x + (towards.y - axis.y) * n.y < 0) n = { x: -n.x, y: -n.y }
  // ... and it must not pass through the straight run out of the port itself (one pipe
  // cannot cross itself): the two runs stay a pipe diameter and the spacing apart.
  const out = wall.thickness / 2 + scene.settings.portStraight
  const wallRun = {
    a: { x: axis.x, y: axis.y, z: height },
    b: { x: axis.x + n.x * out, y: axis.y + n.y * out, z: height },
    index: 0,
  }
  if (segmentDistance(wallRun, { ...portRun, index: 0 }).distance < 2 * r + gap) return false
  const reach = wall.thickness / 2 + scene.settings.portStraight + r
  for (let s = wall.thickness / 2; s <= reach; s += Math.max(r, 10)) {
    if (insideEquipment(scene, { x: axis.x + n.x * s, y: axis.y + n.y * s }, height, r)) {
      return false
    }
  }
  return true
}

/** Best place for a terminal serving the port at `p` (leaving in direction `dir`). */
function bestSpot(
  scene: Scene,
  p: Point3,
  dir: Point3,
  r: number,
  costs: PlanCosts,
  /** A drain flows down: the terminal goes no higher than the end of the port's run. */
  drain: boolean,
): Spot | null {
  const thickest = Math.max(0, ...scene.walls.map((w) => w.thickness))
  const margin = thickest / 2 + r + scene.settings.pipeSpacing
  const straight = DIRS[axisDir(dir)]!
  const length = scene.settings.portStraight
  const portRun = {
    a: p,
    b: { x: p.x + straight.x * length, y: p.y + straight.y * length, z: p.z + straight.z * length },
  }
  let best: Spot | null = null
  for (const wall of scene.walls) {
    const length = wallLength(wall)
    const lo = Math.ceil(margin)
    const hi = Math.floor(length - margin)
    const wallTop = wall.height - costs.terminalMinHeight - r
    const top = drain ? Math.min(wallTop, Math.floor(portRun.b.z)) : wallTop
    const bottom = costs.terminalMinHeight + r
    if (lo > hi || bottom > top) continue
    const wanted = drain ? portRun.b.z : p.z
    const height = Math.round(Math.min(Math.max(wanted, bottom), top))
    const d = wallDirection(wall)
    const raw = (p.x - wall.start.x) * d.x + (p.y - wall.start.y) * d.y
    const step = costs.terminalStep
    const start = Math.round(Math.min(Math.max(raw, lo), hi) / step) * step
    const offsets = [start]
    for (let k = 1; k * step <= length; k++) offsets.push(start - k * step, start + k * step)
    for (const offset of offsets) {
      if (offset < lo || offset > hi) continue
      const q = { x: wall.start.x + d.x * offset, y: wall.start.y + d.y * offset }
      const facing = dir.x * (q.x - p.x) + dir.y * (q.y - p.y) > 0 ? costs.facingWallBonus : 0
      const cost = Math.abs(q.x - p.x) + Math.abs(q.y - p.y) + Math.abs(height - p.z) - facing
      if (best && cost >= best.cost) continue
      if (!spotFree(scene, wall, offset, height, r, p, portRun)) continue
      best = { wall, offset, height, cost }
    }
  }
  return best
}

/**
 * Gives every free PORT a wall terminal of its system and outer diameter (the connection to
 * the building's network that is not drawn) and pairs them. The terminal goes to the
 * nearest free place on a wall: away from corners, openings and other terminals, at the
 * height of the port where the wall allows, with its first straight run free of equipment.
 * Ports of a system the project does not define are left out.
 */
export function addNetworkTerminals(
  scene: Scene,
  ends: readonly FreeEnd[],
  newId: IdFactory,
  costs: PlanCosts = PLAN_COSTS,
): NetworkTerminals {
  const systems = new Set(scene.settings.systems.map((s) => s.id))
  let next = scene
  const pairs: ChosenPair[] = []
  const failed: FreeEnd[] = []
  for (const end of ends) {
    if (end.end.kind !== 'port' || !systems.has(end.systemId)) continue
    const resolved = resolveEnd(next, end.end)
    const geometry = resolved ? endGeometry(next, resolved) : null
    if (!geometry) continue
    const r = radiusOf(next, end.systemId, end.diameter)
    const drain = end.systemId === DRAIN_SYSTEM.id && end.flow !== 'in'
    const spot = bestSpot(next, geometry.point, geometry.direction, r, costs, drain)
    const id = spot ? newId() : null
    const added =
      spot && id
        ? addTerminal(next, {
            id,
            wallId: spot.wall.id,
            offset: spot.offset,
            height: spot.height,
            systemId: end.systemId,
            outerDiameter: end.diameter,
          })
        : null
    if (!added?.ok || !id) {
      failed.push(end)
      continue
    }
    next = added.scene
    const terminal = { kind: 'terminal' as const, terminalId: id }
    pairs.push(
      end.flow === 'in' ? { from: terminal, to: end.end } : { from: end.end, to: terminal },
    )
  }
  return { scene: next, pairs, failed }
}
