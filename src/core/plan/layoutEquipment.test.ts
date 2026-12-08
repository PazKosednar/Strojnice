import { describe, expect, it } from 'vitest'
import { addEquipment } from '../equipmentOps'
import { portWorld } from '../equipmentGeometry'
import { addOpening } from '../openingOps'
import { addPipe, setPipeRoute, setPipeMode } from '../pipeOps'
import type { EquipmentType, Port, Scene } from '../scene'
import type { SceneResult } from '../sceneResult'
import { bodiesCollide, type Body } from '../collisions'
import { endGeometry, resolveEnd } from '../pipeEnds'
import { addTerminal } from '../terminalOps'
import { wallDirection } from '../wallGeometry'
import { equipmentBody, sceneWarnings } from '../sceneWarnings'
import { roomScene } from '../testFixtures'
import { layoutEquipment } from './layoutEquipment'
import { PLAN_COSTS } from './planCosts'
import { insideWalls } from './roomInterior'

function unwrap(result: SceneResult): Scene {
  if (!result.ok) throw new Error(result.error)
  return result.scene
}

const port = (id: string, systemId: string, extra: Partial<Port> = {}): Port => ({
  id,
  name: id,
  systemId,
  position: { x: 0, y: -100, z: 300 },
  direction: '-y',
  size: '',
  outerDiameter: 22,
  ...extra,
})

const tank: EquipmentType = {
  id: 'tank',
  name: 'tank',
  tagPrefix: 'CYL',
  shape: { kind: 'cylinder', diameter: 600, height: 1600 },
  mounting: 'floor',
  // Nozzles on the back, like the Vitocell cylinders.
  ports: [
    port('in', 'supply', { flow: 'in', position: { x: 0, y: 320, z: 900 }, direction: '+y' }),
    port('out', 'return', { flow: 'out', position: { x: 0, y: 320, z: 300 }, direction: '+y' }),
  ],
  clearances: { front: 500, back: 0, left: 0, right: 0, top: 0 },
}

const boiler: EquipmentType = {
  id: 'boiler',
  name: 'boiler',
  tagPrefix: 'IDU',
  shape: { kind: 'box', width: 450, depth: 360, height: 900 },
  mounting: 'wall',
  ports: [
    port('flow', 'supply', { flow: 'out', position: { x: -100, y: 0, z: 0 }, direction: '-z' }),
    port('ret', 'return', { flow: 'in', position: { x: 100, y: 0, z: 0 }, direction: '-z' }),
  ],
  clearances: { front: 600, back: 0, left: 100, right: 100, top: 200 },
}

const box = (id: string, width: number, depth: number): EquipmentType => ({
  id,
  name: id,
  tagPrefix: id.toUpperCase(),
  shape: { kind: 'box', width, depth, height: 1000 },
  mounting: 'floor',
  ports: [],
})

function place(scene: Scene, id: string, type: EquipmentType, x = 1600, y = 900): Scene {
  return unwrap(addEquipment(scene, { id, type, position: { x, y } }))
}

const layoutWarnings = (scene: Scene) =>
  sceneWarnings(scene).filter((w) => w.kind === 'collision' || w.kind === 'clearance')

describe('layoutEquipment', () => {
  it('places items against walls inside the room without collisions or clearance problems', () => {
    let scene = place(roomScene(), 't', tank)
    scene = place(scene, 'b', boiler)
    scene = place(scene, 'x', box('x', 800, 500))
    const result = layoutEquipment(scene)
    expect(result.notPlaced).toEqual([])
    expect(layoutWarnings(result.scene)).toEqual([])
    for (const e of result.scene.equipment) expect(insideWalls(scene.walls, e.position)).toBe(true)
  })

  it('turns a tank with nozzles on the back so they face the room', () => {
    const result = layoutEquipment(place(roomScene(), 't', tank))
    const t = result.scene.equipment[0]!
    for (const p of t.type.ports) {
      const { position, direction } = portWorld(t, p)
      const end = { x: position.x + direction.x * 120, y: position.y + direction.y * 120 }
      expect(insideWalls(scene().walls, end)).toBe(true)
      // The inner wall faces are at 100 and 3100 / 1700 mm.
      expect(end.x).toBeGreaterThan(100)
      expect(end.x).toBeLessThan(3100)
      expect(end.y).toBeGreaterThan(100)
      expect(end.y).toBeLessThan(1700)
    }
  })

  it('hangs wall-mounted equipment with its back on a wall, its middle at wallMountCenter', () => {
    const result = layoutEquipment(place(roomScene(), 'b', boiler))
    const b = result.scene.equipment[0]!
    expect(b.elevation).toBe(PLAN_COSTS.wallMountCenter - 450)
    // Back on an inner wall face: 180 mm (half depth) from it.
    const { x, y } = b.position
    const gaps = [x - 100, 3100 - x, y - 100, 1700 - y]
    expect(gaps).toContain(180)
  })

  it('hangs wall equipment with a mounting height at that height', () => {
    const radiator: EquipmentType = { ...boiler, mountingHeight: 150, clearances: undefined }
    const { scene: out } = layoutEquipment(place(roomScene(), 'r', radiator))
    expect(out.equipment[0]!.elevation).toBe(150)
  })

  it('pulls together exactly the given pairs', () => {
    // Two identical sinks; the pair says the tank feeds the second one.
    const sink = (id: string): EquipmentType => ({
      ...box(id, 400, 200),
      ports: [port('in', 'supply', { flow: 'in', position: { x: 0, y: -100, z: 300 } })],
    })
    let scene = place(roomScene(), 't', tank)
    scene = place(scene, 'a', sink('a'))
    scene = place(scene, 'b', sink('b'))
    const pairs = [
      {
        from: { kind: 'port' as const, equipmentId: 't', portId: 'in' },
        to: { kind: 'port' as const, equipmentId: 'b', portId: 'in' },
      },
    ]
    const { scene: out } = layoutEquipment(scene, undefined, { pairs })
    const pos = (id: string) => out.equipment.find((e) => e.id === id)!.position
    const d = (id: string) => Math.abs(pos(id).x - pos('t').x) + Math.abs(pos(id).y - pos('t').y)
    expect(d('b')).toBeLessThan(d('a'))
  })

  it('puts connected items near each other', () => {
    let scene = place(roomScene(), 't', tank)
    scene = place(scene, 'b', boiler)
    const { scene: out } = layoutEquipment(scene)
    const [t, b] = ['t', 'b'].map((id) => out.equipment.find((e) => e.id === id)!)
    const d = Math.abs(t!.position.x - b!.position.x) + Math.abs(t!.position.y - b!.position.y)
    expect(d).toBeLessThan(1200)
  })

  it('keeps the door free', () => {
    let scene = unwrap(
      addOpening(roomScene(), {
        id: 'd',
        wallId: 'w1',
        type: 'door',
        offset: 1000,
        width: 900,
        height: 2100,
        sillHeight: 0,
      }),
    )
    for (let i = 0; i < 3; i++) scene = place(scene, `x${i}`, box(`x${i}`, 600, 400))
    const result = layoutEquipment(scene)
    expect(result.notPlaced).toEqual([])
    for (const e of result.scene.equipment) {
      // Door span 1000-1900 on the bottom wall, swing 900 deep into the room (to y = 1000).
      const left = e.position.x - 300
      const right = e.position.x + 300
      const inSwing = right > 1000 && left < 1900 && e.position.y - 300 < 1000
      expect(inSwing).toBe(false)
    }
  })

  it('puts outdoor equipment outside, indoor equipment inside', () => {
    const outdoorType: EquipmentType = {
      ...box('odu', 1000, 400),
      outdoor: true,
      clearances: { front: 0, back: 300, left: 0, right: 0, top: 0 },
    }
    // Dropped the wrong way round: the outdoor unit inside, the tank outside.
    let scene = place(roomScene(), 'odu', outdoorType, 1600, 900)
    scene = place(scene, 't', tank, -800, 900)
    const { scene: out, notPlaced } = layoutEquipment(scene)
    expect(notPlaced).toEqual([])
    const odu = out.equipment.find((e) => e.id === 'odu')!
    const t = out.equipment.find((e) => e.id === 't')!
    expect(insideWalls(out.walls, odu.position)).toBe(false)
    expect(insideWalls(out.walls, t.position)).toBe(true)
    expect(layoutWarnings(out)).toEqual([])
    // Back clearance of 300 mm kept to the outer wall face (-100 / 3300 / 1900 / -100).
    const gaps = [
      -100 - odu.position.x,
      odu.position.x - 3300,
      odu.position.y - 1900,
      -100 - odu.position.y,
    ]
    expect(gaps).toContain(200 + 300)
  })

  it('prefers the wall away from the door', () => {
    let scene = unwrap(
      addOpening(roomScene(), {
        id: 'd',
        wallId: 'w1',
        type: 'door',
        offset: 1100,
        width: 900,
        height: 2100,
        sillHeight: 0,
      }),
    )
    scene = place(scene, 't', tank)
    scene = place(scene, 'b', boiler)
    scene = place(scene, 'x', box('x', 600, 400))
    const { scene: out, notPlaced } = layoutEquipment(scene)
    expect(notPlaced).toEqual([])
    // Door in the bottom wall (y = 0): everything ends up in the upper half of the room.
    for (const e of out.equipment) expect([e.id, e.position.y > 900]).toEqual([e.id, true])
  })

  it('leaves equipment with manual pipes where it is', () => {
    let scene = place(roomScene(), 't', tank, 1600, 900)
    scene = place(scene, 'b', boiler, 1000, 900)
    scene = unwrap(
      addPipe(scene, {
        id: 'p',
        from: { kind: 'port', equipmentId: 'b', portId: 'flow' },
        to: { kind: 'port', equipmentId: 't', portId: 'in' },
      }),
    )
    scene = unwrap(setPipeMode(scene, 'p', 'manual'))
    const result = layoutEquipment(scene)
    expect(result.moved).toEqual([])
    expect(result.scene.equipment).toEqual(scene.equipment)
  })

  it('clears the routes of automatic pipes at moved equipment', () => {
    let scene = place(roomScene(), 't', tank)
    scene = place(scene, 'b', boiler, 1000, 900)
    scene = unwrap(
      addPipe(scene, {
        id: 'p',
        from: { kind: 'port', equipmentId: 'b', portId: 'flow' },
        to: { kind: 'port', equipmentId: 't', portId: 'in' },
      }),
    )
    scene = unwrap(
      setPipeRoute(scene, 'p', {
        route: [
          { x: 0, y: 0, z: 0 },
          { x: 10, y: 0, z: 0 },
        ],
      }),
    )
    const result = layoutEquipment(scene)
    expect(result.moved.length).toBeGreaterThan(0)
    expect(result.scene.pipes[0]!.route).toEqual([])
  })

  it('keeps the straight run of an existing wall terminal free', () => {
    const item = box('x', 600, 400)
    const first = layoutEquipment(place(roomScene(), 'x', item)).scene.equipment[0]!
    // A terminal on the wall right behind the place the item takes without it.
    const near = [...roomScene().walls]
      .map((w) => {
        const d = wallDirection(w)
        const along = (first.position.x - w.start.x) * d.x + (first.position.y - w.start.y) * d.y
        const across = Math.abs(
          (first.position.x - w.start.x) * d.y - (first.position.y - w.start.y) * d.x,
        )
        return { w, along, across }
      })
      .sort((a, b) => a.across - b.across)[0]!
    const scene = unwrap(
      addTerminal(place(roomScene(), 'x', item), {
        id: 'iz',
        wallId: near.w.id,
        offset: Math.round(near.along),
        height: 500,
        systemId: 'cold',
        outerDiameter: 22,
      }),
    )
    const result = layoutEquipment(scene)
    expect(result.notPlaced).toEqual([])
    const placed = result.scene.equipment[0]!
    const end = resolveEnd(result.scene, { kind: 'terminal', terminalId: 'iz' })!
    const geometry = endGeometry(result.scene, end, { x: 1600, y: 900, z: 500 })!
    const reach = near.w.thickness / 2 + scene.settings.portStraight
    const tip = {
      x: geometry.point.x + geometry.direction.x * reach,
      y: geometry.point.y + geometry.direction.y * reach,
    }
    const [x0, x1] = [
      Math.min(geometry.point.x, tip.x) - 11,
      Math.max(geometry.point.x, tip.x) + 11,
    ]
    const [y0, y1] = [
      Math.min(geometry.point.y, tip.y) - 11,
      Math.max(geometry.point.y, tip.y) + 11,
    ]
    const run: Body = {
      footprint: {
        kind: 'polygon',
        points: [
          { x: x0, y: y0 },
          { x: x1, y: y0 },
          { x: x1, y: y1 },
          { x: x0, y: y1 },
        ],
      },
      z0: 489,
      z1: 511,
    }
    expect(bodiesCollide(equipmentBody(placed), run)).toBe(false)
  })

  it('reports what does not fit and leaves it where it was', () => {
    const huge = box('huge', 5000, 500)
    const scene = place(roomScene(), 'h', huge)
    const result = layoutEquipment(scene)
    expect(result.notPlaced).toEqual(['h'])
    expect(result.scene.equipment).toEqual(scene.equipment)
  })

  it('is deterministic', () => {
    let scene = place(roomScene(), 't', tank)
    scene = place(scene, 'b', boiler)
    expect(layoutEquipment(scene)).toEqual(layoutEquipment(scene))
  })
})

function scene() {
  return roomScene()
}
