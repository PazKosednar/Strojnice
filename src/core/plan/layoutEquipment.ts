import { clearanceZones } from '../clearances'
import { bodiesCollide, type Body } from '../collisions'
import { flowsFit } from '../connect/proposeConnections'
import {
  equipmentFootprint,
  equipmentHeight,
  footprintSize,
  normalizeRotation,
  portWorld,
  rotationTrig,
  throughWallPort,
} from '../equipmentGeometry'
import { planBoxCorners } from '../planBox'
import type { ChosenPair } from '../connect/proposeConnections'
import type { Equipment, PipeEnd, Point, Point3, Port, Scene, Wall } from '../scene'
import { equipmentBody, wallBodies } from '../sceneWarnings'
import { wallDirection, wallLength } from '../wallGeometry'
import { PLAN_COSTS, type PlanCosts } from './planCosts'
import { insideWalls } from './roomInterior'

export interface LayoutResult {
  scene: Scene
  /** Equipment that got a new place. */
  moved: string[]
  /** Equipment for which no free place was found (left where it was). */
  notPlaced: string[]
}

type Pose = Pick<Equipment, 'position' | 'rotation' | 'elevation'>

interface Stub {
  owner: string
  port: Port
  /** Connection point. */
  start: Point3
  /** End of the straight run out of the port. */
  point: Point3
  /** Pipe radius (0 when the outer diameter is not entered yet). */
  radius: number
}

const manhattan = (a: Point3, b: Point3) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z)

function boxBody(box: { bottom: number; height: number } & Parameters<typeof planBoxCorners>[0]) {
  return {
    footprint: { kind: 'polygon' as const, points: planBoxCorners(box) },
    z0: box.bottom,
    z1: box.bottom + box.height,
  }
}

/** Room for doors to open and windows to stay free, on both sides of their wall. */
function openingBodies(scene: Scene, costs: PlanCosts): Body[] {
  const bodies: Body[] = []
  for (const o of scene.openings) {
    const wall = scene.walls.find((w) => w.id === o.wallId)
    if (!wall) continue
    const d = wallDirection(wall)
    const n = { x: -d.y, y: d.x }
    const reach = wall.thickness / 2 + (o.type === 'door' ? o.width : costs.windowClearance)
    const along = (s: number, t: number): Point => ({
      x: wall.start.x + d.x * s + n.x * t,
      y: wall.start.y + d.y * s + n.y * t,
    })
    bodies.push({
      footprint: {
        kind: 'polygon',
        points: [
          along(o.offset, -reach),
          along(o.offset + o.width, -reach),
          along(o.offset + o.width, reach),
          along(o.offset, reach),
        ],
      },
      z0: o.sillHeight,
      z1: o.sillHeight + o.height,
    })
  }
  return bodies
}

/** Plan points that must lie inside the room for the equipment to stand in it. */
function outlinePoints(e: Equipment): Point[] {
  const f = equipmentFootprint(e)
  if (f.kind === 'polygon') return f.points
  const r = f.radius - 1
  return Array.from({ length: 8 }, (_, i) => ({
    x: f.center.x + r * Math.cos((i * Math.PI) / 4),
    y: f.center.y + r * Math.sin((i * Math.PI) / 4),
  }))
}

function stubsOf(e: Equipment, portStraight: number): Stub[] {
  return e.type.ports.map((port) => {
    const { position, direction } = portWorld(e, port)
    const reach = portStraight + (port.outerDiameter ?? 0) / 2
    return {
      owner: e.id,
      port,
      start: position,
      radius: (port.outerDiameter ?? 0) / 2,
      point: {
        x: position.x + direction.x * reach,
        y: position.y + direction.y * reach,
        z: position.z + direction.z * reach,
      },
    }
  })
}

/** Box around the straight run of a port, widened by its radius plus `extra`. */
function stubBody(stub: Pick<Stub, 'start' | 'point' | 'radius'>, extra: number): Body {
  const r = stub.radius + extra
  const x0 = Math.min(stub.start.x, stub.point.x) - r
  const x1 = Math.max(stub.start.x, stub.point.x) + r
  const y0 = Math.min(stub.start.y, stub.point.y) - r
  const y1 = Math.max(stub.start.y, stub.point.y) + r
  return {
    footprint: {
      kind: 'polygon',
      points: [
        { x: x0, y: y0 },
        { x: x1, y: y0 },
        { x: x1, y: y1 },
        { x: x0, y: y1 },
      ],
    },
    z0: Math.min(stub.start.z, stub.point.z) - r,
    z1: Math.max(stub.start.z, stub.point.z) + r,
  }
}

/**
 * Straight runs out of the wall terminals already in the scene: from the wall axis
 * perpendicular into the room (on every side of the wall that lies inside the room), as
 * long as a port's straight run, as wide as the pipe. No equipment may stand in them.
 */
function terminalRuns(scene: Scene): Body[] {
  const runs: Body[] = []
  for (const t of scene.terminals) {
    const wall = scene.walls.find((w) => w.id === t.wallId)
    if (!wall) continue
    const d = wallDirection(wall)
    const p = { x: wall.start.x + d.x * t.offset, y: wall.start.y + d.y * t.offset }
    const reach = wall.thickness / 2 + scene.settings.portStraight + t.outerDiameter / 2
    for (const side of [1, -1]) {
      const n = { x: -d.y * side, y: d.x * side }
      const point = { x: p.x + n.x * reach, y: p.y + n.y * reach, z: t.height }
      if (!insideWalls(scene.walls, point)) continue
      const stub = { start: { ...p, z: t.height }, point, radius: t.outerDiameter / 2 }
      runs.push(stubBody(stub, 0))
    }
  }
  return runs
}

/** The body grown by `gap` on every side (for the free space between items). */
function grown(body: Body, gap: number): Body {
  const f = body.footprint
  if (f.kind === 'circle') {
    return { footprint: { ...f, radius: f.radius + gap }, z0: body.z0 - gap, z1: body.z1 + gap }
  }
  const c = {
    x: f.points.reduce((sum, q) => sum + q.x, 0) / f.points.length,
    y: f.points.reduce((sum, q) => sum + q.y, 0) / f.points.length,
  }
  // Rectangle corners move outwards along the diagonal, at least `gap` from every side.
  const points = f.points.map((p) => {
    const len = Math.hypot(p.x - c.x, p.y - c.y) || 1
    const k = (gap * Math.SQRT2) / len
    return { x: p.x + (p.x - c.x) * k, y: p.y + (p.y - c.y) * k }
  })
  return { footprint: { kind: 'polygon', points }, z0: body.z0 - gap, z1: body.z1 + gap }
}

/** Half of the footprint's extent along the unit plan vector `n`. */
function support(e: Pick<Equipment, 'type'>, rotation: number, n: Point): number {
  if (e.type.shape.kind === 'cylinder') return e.type.shape.diameter / 2
  const { width, depth } = footprintSize(e.type)
  const { cos, sin } = rotationTrig(rotation)
  return (
    (width / 2) * Math.abs(cos * n.x + sin * n.y) + (depth / 2) * Math.abs(-sin * n.x + cos * n.y)
  )
}

/**
 * Height of the bottom of wall-mounted equipment: its middle at `wallMountCenter`, not
 * lower than `wallMountMinElevation`, its top (with the top clearance) within the wall.
 */
function wallElevation(e: Equipment, wall: Wall, costs: PlanCosts): number {
  const height = equipmentHeight(e.type)
  const highest = wall.height - (e.type.clearances?.top ?? 0) - height
  const wanted =
    e.type.mountingHeight ??
    Math.max(costs.wallMountMinElevation, costs.wallMountCenter - height / 2)
  return Math.max(0, Math.round(Math.min(wanted, highest)))
}

/**
 * Heights to try: floor items stand on the floor; wall items with a mounting height hang
 * there; other wall items at the planning height and, when there is no room, higher or lower
 * by `wallHeightSteps` (`shift` = how far from the planning height).
 */
function wallElevations(
  e: Equipment,
  wall: Wall,
  costs: PlanCosts,
): { elevation: number; shift: number }[] {
  if (e.type.mounting !== 'wall') return [{ elevation: 0, shift: 0 }]
  const base = wallElevation(e, wall, costs)
  if (e.type.mountingHeight !== undefined) return [{ elevation: base, shift: 0 }]
  const highest = wall.height - (e.type.clearances?.top ?? 0) - equipmentHeight(e.type)
  const out = [{ elevation: base, shift: 0 }]
  for (const step of costs.wallHeightSteps) {
    const elevation = base + step
    if (elevation >= costs.wallMountMinElevation && elevation <= highest) {
      out.push({ elevation, shift: Math.abs(step) })
    }
  }
  return out
}

type Candidate = Pose & { turn: number; shift: number }

/** Poses against every wall face inside the room: back to the wall, or turned. */
function candidatePoses(scene: Scene, e: Equipment, costs: PlanCosts): Candidate[] {
  const poses: Candidate[] = []
  const step = Math.max(costs.layoutStep, 1)
  for (const wall of scene.walls) {
    const length = wallLength(wall)
    const d = wallDirection(wall)
    for (const side of [1, -1]) {
      const n = { x: -d.y * side, y: d.x * side }
      const mid = {
        x: wall.start.x + (d.x * length) / 2 + n.x * (wall.thickness / 2 + 10),
        y: wall.start.y + (d.y * length) / 2 + n.y * (wall.thickness / 2 + 10),
      }
      // Indoor equipment goes to the faces inside the room, outdoor equipment outside.
      if (insideWalls(scene.walls, mid) === (e.type.outdoor === true)) continue
      // Back (local +y) into the wall: (-sin θ, cos θ) = -n.
      const back = normalizeRotation((Math.atan2(n.x, -n.y) * 180) / Math.PI)
      const turns = e.type.mounting === 'wall' ? [0] : [0, 90, 270, 180]
      const elevations = wallElevations(e, wall, costs)
      for (const turn of turns) {
        const rotation = normalizeRotation(back + turn)
        // The side facing the wall keeps its clearance from it.
        const c = e.type.clearances
        const facing = c ? { 0: c.back, 90: c.right, 270: c.left, 180: c.front }[turn]! : 0
        const offset = wall.thickness / 2 + support(e, rotation, n) + facing
        for (let along = 0; along <= length; along += step) {
          for (const { elevation, shift } of elevations) {
            poses.push({
              position: {
                x: Math.round(wall.start.x + d.x * along + n.x * offset) + 0,
                y: Math.round(wall.start.y + d.y * along + n.y * offset) + 0,
              },
              rotation,
              elevation,
              turn,
              shift,
            })
          }
        }
      }
    }
  }
  return poses
}

interface World {
  /** Walls, obstacles, forbidden zones, openings to keep free. */
  solids: Body[]
  /** Wall bodies (computed once). */
  walls: Body[]
  /** Equipment standing (placed or fixed), with its body and clearance zones. */
  items: Equipment[]
  bodies: Body[]
  zones: Body[]
  stubs: Stub[]
  /** Straight runs of the standing items (without spacing). */
  stubBodies: Body[]
  /** Straight runs of the wall terminals already in the scene (without spacing). */
  terminalRuns: Body[]
}

function stand(world: World, e: Equipment, portStraight: number) {
  const stubs = stubsOf(e, portStraight)
  world.items.push(e)
  world.bodies.push(equipmentBody(e))
  world.zones.push(...clearanceZones(e))
  world.stubs.push(...stubs)
  world.stubBodies.push(...stubs.map((st) => stubBody(st, 0)))
}

function fits(scene: Scene, world: World, e: Equipment, costs: PlanCosts): boolean {
  const outdoor = e.type.outdoor === true
  if (!outlinePoints(e).every((p) => insideWalls(scene.walls, p) !== outdoor)) return false
  const body = equipmentBody(e)
  if (world.solids.some((s) => bodiesCollide(body, s))) return false
  const others = world.bodies
  // Room between items for pipes and hands.
  const roomy = grown(body, costs.itemGap)
  if (others.some((o) => bodiesCollide(roomy, o))) return false
  const zones = clearanceZones(e)
  const walls = world.walls
  if (zones.some((z) => [...walls, ...others].some((o) => bodiesCollide(z, o)))) return false
  if (world.zones.some((z) => bodiesCollide(z, body))) return false
  // Every port must keep its straight run free (with the pipe spacing) and inside the room.
  const wallHeight = Math.max(...scene.walls.map((w) => w.height))
  const spacing = scene.settings.pipeSpacing
  const otherStubs = world.stubBodies
  for (const stub of stubsOf(e, scene.settings.portStraight)) {
    // A port on the back of wall equipment goes into the wall it hangs on.
    const intoWall = throughWallPort(e.type, stub.port)
    if (!intoWall && insideWalls(scene.walls, stub.point) === outdoor) return false
    if (stub.point.z > wallHeight) return false
    const run = stubBody(stub, 0)
    const wide = stubBody(stub, spacing)
    if (!intoWall && walls.some((w) => bodiesCollide(run, w))) return false
    if (others.some((o) => bodiesCollide(wide, o))) return false
    if (otherStubs.some((o) => bodiesCollide(wide, o))) return false
  }
  if (world.stubs.some((st) => bodiesCollide(stubBody(st, spacing), body))) return false
  // Wall terminals keep their straight run free, like ports.
  const spaced = grown(body, spacing)
  if (world.terminalRuns.some((run) => bodiesCollide(spaced, run))) return false
  for (const stub of stubsOf(e, scene.settings.portStraight)) {
    const wide = stubBody(stub, spacing)
    if (world.terminalRuns.some((run) => bodiesCollide(wide, run))) return false
  }
  return true
}

/** Estimated pipe length from the ports of `e` to fitting ports of equipment already standing. */
/** Partner end (`equipmentId:portId`) of every port in the known pairs. */
type PairMap = Map<string, string>

function pairMap(pairs: readonly ChosenPair[]): PairMap {
  const map: PairMap = new Map()
  const key = (end: PipeEnd) => (end.kind === 'port' ? `${end.equipmentId}:${end.portId}` : null)
  for (const { from, to } of pairs) {
    const a = key(from)
    const b = key(to)
    if (a && b) {
      map.set(a, b)
      map.set(b, a)
    }
  }
  return map
}

function connectionCost(
  scene: Scene,
  world: World,
  e: Equipment,
  costs: PlanCosts,
  pairs: PairMap | null,
): number {
  let total = 0
  for (const stub of stubsOf(e, scene.settings.portStraight)) {
    if (pairs) {
      // Known pairs: exactly the partner counts (when it stands already).
      const partner = pairs.get(`${e.id}:${stub.port.id}`)
      const s = partner && world.stubs.find((x) => `${x.owner}:${x.port.id}` === partner)
      if (s) total += manhattan(s.point, stub.point)
      continue
    }
    // Network ports go to a wall, which is always near: they do not pull items together.
    if (stub.port.network) continue
    const fitting = world.stubs.filter(
      (s) =>
        !s.port.network && s.port.systemId === stub.port.systemId && flowsFit(s.port, stub.port),
    )
    const keyed = fitting.filter(
      (s) => stub.port.connectionKey && s.port.connectionKey === stub.port.connectionKey,
    )
    let best = Infinity
    for (const s of keyed.length > 0 ? keyed : fitting) {
      const reducer =
        s.port.outerDiameter !== undefined &&
        stub.port.outerDiameter !== undefined &&
        s.port.outerDiameter !== stub.port.outerDiameter
          ? costs.diameterMismatch
          : 0
      best = Math.min(best, manhattan(s.point, stub.point) + reducer)
    }
    if (best < Infinity) total += best
  }
  return total
}

/**
 * Distance from the nearest wall with a door, measured square to that wall (so the wall
 * opposite the door scores highest, not the side walls); 0 without doors.
 */
function doorDistance(scene: Scene, p: Point): number {
  let best = Infinity
  for (const o of scene.openings) {
    if (o.type !== 'door') continue
    const wall = scene.walls.find((w) => w.id === o.wallId)
    if (!wall) continue
    const d = wallDirection(wall)
    const across = Math.abs((p.x - wall.start.x) * d.y - (p.y - wall.start.y) * d.x)
    best = Math.min(best, across)
  }
  return best === Infinity ? 0 : best
}

function cornerDistance(scene: Scene, p: Point): number {
  let best = Infinity
  for (const w of scene.walls) {
    for (const c of [w.start, w.end]) best = Math.min(best, Math.hypot(c.x - p.x, c.y - p.y))
  }
  return best
}

/**
 * Equipment to arrange: everything without manual pipes. Indoor equipment first (big floor
 * items, then wall items), outdoor equipment last, so it follows the indoor connections.
 */
function arrangeOrder(scene: Scene): Equipment[] {
  const manual = new Set(
    scene.pipes
      .filter((p) => p.mode === 'manual')
      .flatMap((p) => [p.from, p.to])
      .flatMap((end) => (end.kind === 'port' ? [end.equipmentId] : [])),
  )
  const area = (e: Equipment) => {
    const { width, depth } = footprintSize(e.type)
    return width * depth
  }
  return scene.equipment
    .filter((e) => !manual.has(e.id))
    .sort(
      (a, b) =>
        Number(a.type.outdoor === true) - Number(b.type.outdoor === true) ||
        Number(a.type.mounting === 'wall') - Number(b.type.mounting === 'wall') ||
        area(b) - area(a) ||
        (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0),
    )
}

/**
 * Arranges the equipment without asking; outdoor equipment (`type.outdoor`) goes outside,
 * against an outer wall face, everything else into the room. Each item, the big floor items first,
 * goes to the best place against a wall face inside the room: wall-mounted items with their
 * back to the wall, their middle at `wallMountCenter`, floor items back to the wall or turned so their ports
 * face the room. A place is allowed only when the item does not collide with walls, other
 * equipment, obstacles or forbidden zones, keeps its own and the others' clearances, keeps
 * doors and windows free and every port has its straight run free inside the room. Of the
 * allowed places the one with the shortest estimated pipes to the items already standing
 * wins (connection keys first; a reducer counts as `diameterMismatch`), then the one farther
 * from the doors (the entrance stays free) and nearer a corner. Equipment outside the room (e.g. an outdoor unit) and equipment with manual
 * pipes stays where it is. Deterministic.
 */
export interface LayoutOptions {
  /**
   * Pipes that will be made (e.g. chosen by the user): the layout then pulls exactly these
   * ports together instead of any fitting ports of the same system.
   */
  pairs?: readonly ChosenPair[]
}

export function layoutEquipment(
  scene: Scene,
  costs: PlanCosts = PLAN_COSTS,
  options: LayoutOptions = {},
): LayoutResult {
  const pairs = options.pairs ? pairMap(options.pairs) : null
  const order = arrangeOrder(scene)
  const moving = new Set(order.map((e) => e.id))
  const fixed = scene.equipment.filter((e) => !moving.has(e.id))
  const solids: Body[] = [
    ...wallBodies(scene).map((w) => w.body),
    ...scene.obstacles.map(boxBody),
    ...scene.zones.filter((z) => z.kind === 'forbidden').map(boxBody),
    ...openingBodies(scene, costs),
  ]
  const world: World = {
    solids,
    walls: wallBodies(scene).map((w) => w.body),
    items: [],
    bodies: [],
    zones: [],
    stubs: [],
    stubBodies: [],
    terminalRuns: terminalRuns(scene),
  }
  for (const e of fixed) stand(world, e, scene.settings.portStraight)

  const placed = new Map<string, Pose>()
  const notPlaced: string[] = []
  for (const item of order) {
    let best: { pose: Pose; cost: number } | null = null
    for (const pose of candidatePoses(scene, item, costs)) {
      const candidate: Equipment = { ...item, ...pose }
      const cost =
        connectionCost(scene, world, candidate, costs, pairs) +
        (pose.turn === 0 ? 0 : costs.turnPenalty) +
        costs.heightShiftWeight * pose.shift +
        (item.type.outdoor
          ? 0
          : costs.cornerWeight * cornerDistance(scene, pose.position) -
            costs.doorWeight * doorDistance(scene, pose.position))
      if (best && cost >= best.cost) continue
      if (!fits(scene, world, candidate, costs)) continue
      best = {
        pose: { position: pose.position, rotation: pose.rotation, elevation: pose.elevation },
        cost,
      }
    }
    const standing: Equipment = best ? { ...item, ...best.pose } : item
    if (best) placed.set(item.id, best.pose)
    else notPlaced.push(item.id)
    stand(world, standing, scene.settings.portStraight)
  }

  const moved = [...placed.keys()].filter((id) => {
    const before = scene.equipment.find((e) => e.id === id)!
    const after = placed.get(id)!
    return (
      before.position.x !== after.position.x ||
      before.position.y !== after.position.y ||
      before.rotation !== after.rotation ||
      before.elevation !== after.elevation
    )
  })
  const equipment = scene.equipment.map((e) => {
    const pose = placed.get(e.id)
    return pose ? { ...e, ...pose } : e
  })
  // Automatic pipes at moved equipment lose their route; the caller routes them again.
  const movedSet = new Set(moved)
  const touches = (end: { kind: string; equipmentId?: string }) =>
    end.kind === 'port' && movedSet.has(end.equipmentId!)
  const pipes = scene.pipes.map((p) =>
    p.mode === 'auto' && (touches(p.from) || touches(p.to)) ? { ...p, route: [] } : p,
  )
  return { scene: { ...scene, equipment, pipes }, moved, notPlaced }
}
