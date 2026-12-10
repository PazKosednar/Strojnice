import { describe, expect, it } from 'vitest'
import { addChosenPipes } from '../../core/connect/proposeConnections'
import { addEquipment } from '../../core/equipmentOps'
import { endLabel, resolveEnd } from '../../core/pipeEnds'
import { setPortDiameter } from '../../core/pipeOps'
import { layoutEquipment } from '../../core/plan/layoutEquipment'
import { insideWalls } from '../../core/plan/roomInterior'
import { planConnections } from '../../core/plan/planConnections'
import { wallCrossings } from '../../core/routing/routeGeometry'
import { untimedRouteAll } from '../../core/routing/untimed'
import { routeSegments, segmentDistance } from '../../core/rules/geometry'
import type { EquipmentType, PipeEnd, Point3, Scene } from '../../core/scene'
import type { SceneResult } from '../../core/sceneResult'
import { sceneWarnings } from '../../core/sceneWarnings'
import { roomScene } from '../../core/testFixtures'
import { PUBLIC_PRODUCTS } from './index'

function unwrap(result: SceneResult): Scene {
  if (!result.ok) throw new Error(result.error)
  return result.scene
}

const typeOf = (id: string): EquipmentType => PUBLIC_PRODUCTS.find((p) => p.type.id === id)!.type

/**
 * The plant room of the demo project: heat pump (outdoor unit outside), indoor unit, DHW
 * cylinder, expansion vessel, safety group, mixing valve and circulation pump, all dropped
 * in the middle of a 3200 × 1800 room (the outdoor unit too). Outer diameters of the generic fittings are test
 * values (the catalogue leaves them to the user).
 */
function plantRoom(): Scene {
  let scene = roomScene()
  const items: [string, string, number, number][] = [
    ['odu', 'viessmann-vitocal-250-a-odu-250-a', 1600, 900],
    ['idu', 'viessmann-vitocal-250-a-idu-a', 1600, 900],
    ['cyl', 'viessmann-vitocell-100-v-cvwb-300', 1600, 900],
    ['ev', 'reflex-n-35-7208501', 1600, 900],
    ['sg', 'generic-varnostna-skupina-caleffi-5261-3-4', 1600, 900],
    ['mix', 'generic-mesalni-ventil-caleffi-521-3-4', 1600, 900],
    ['cp', 'generic-cirkulacijska-crpalka-grundfos-comfort-15-14', 1600, 900],
  ]
  for (const [id, type, x, y] of items) {
    scene = unwrap(addEquipment(scene, { id, type: typeOf(type), position: { x, y } }))
  }
  const diameters: [string, string, number][] = [
    ['sg', 'in', 22],
    ['sg', 'out', 22],
    ['mix', 'hot', 22],
    ['mix', 'cold', 22],
    ['mix', 'mix', 22],
    ['cp', 'in', 22],
    ['cp', 'out', 22],
  ]
  for (const [id, portId, d] of diameters) scene = unwrap(setPortDiameter(scene, id, portId, d))
  return scene
}

/** Points every 20 mm along a route. */
function sampled(route: readonly Point3[]): Point3[] {
  return routeSegments(route).flatMap(({ a, b }) => {
    const n = Math.max(
      1,
      Math.ceil((Math.abs(b.x - a.x) + Math.abs(b.y - a.y) + Math.abs(b.z - a.z)) / 20),
    )
    return Array.from({ length: n + 1 }, (_, k) => ({
      x: a.x + ((b.x - a.x) * k) / n,
      y: a.y + ((b.y - a.y) * k) / n,
      z: a.z + ((b.z - a.z) * k) / n,
    }))
  })
}

const point = (p: Point3) => ({ a: p, b: p, index: 0 })

const label = (scene: Scene, end: PipeEnd) => {
  const resolved = resolveEnd(scene, end)!
  return resolved.kind === 'terminal' ? 'IZ' : endLabel(resolved).split(' – ')[0]!
}

describe('planning a plant room without input', () => {
  it('arranges the equipment, connects what belongs together and routes every pipe', () => {
    const start = plantRoom()
    const layout = layoutEquipment(start)
    expect(layout.notPlaced).toEqual([])
    // The outdoor unit, dropped in the room too, goes outside; everything else stays in.
    for (const e of layout.scene.equipment) {
      expect([e.tag, insideWalls(layout.scene.walls, e.position)]).toEqual([
        e.tag,
        e.tag !== 'HP-01',
      ])
    }
    expect(
      sceneWarnings(layout.scene).filter((w) => w.kind === 'collision' || w.kind === 'clearance'),
    ).toEqual([])

    let n = 0
    const plan = planConnections(layout.scene, () => `n${++n}`)
    const pairs = plan.pairs.map((p) => `${label(plan.scene, p.from)} > ${label(plan.scene, p.to)}`)
    expect(pairs).toEqual(
      expect.arrayContaining([
        'HP-01 / A > IDU-01 / C',
        'IDU-01 / D > HP-01 / B',
        'IDU-01 / B > CYL-01 / H_VWE',
        'CYL-01 / H_RWE > IDU-01 / E',
        'SG-01 / do hranilnika STV > CYL-01 / H_EK',
        'CYL-01 / H_AB > MIX-01 / topla voda (vstop)',
        'CP-01 / izstop > CYL-01 / H_EZ',
        'IZ > SG-01 / hladna voda iz omrežja',
        'IZ > MIX-01 / hladna voda (vstop)',
        'MIX-01 / mešana voda (izstop) > IZ',
        'IZ > CP-01 / vstop',
        'IDU-01 / A > IZ',
        'IZ > IDU-01 / F',
      ]),
    )
    expect(pairs).toHaveLength(13)
    // The expansion vessel and the drain have no outer diameter in the catalogue.
    expect(plan.missingDiameter.map((e) => label(plan.scene, e))).toEqual([
      'EV-01 / A',
      'SG-01 / odtok v lijak (1")',
    ])

    const added = addChosenPipes(plan.scene, plan.pairs, () => `p${++n}`)
    if (!added.ok) throw new Error(added.error)
    const routed = untimedRouteAll(added.scene, added.ids ?? [])
    const failed = routed.results.filter((r) => !r.outcome.ok)
    expect(failed).toEqual([])

    // Every route can be built: it never passes through itself or turns straight back, has
    // no elbow inside a wall body and no leg between two elbows shorter than the pipe is thick.
    const defects: string[] = []
    for (const pipe of routed.scene.pipes) {
      const name = `${label(routed.scene, pipe.from)} > ${label(routed.scene, pipe.to)}`
      const { route } = pipe
      // A pipe never passes through itself: two legs that are not neighbours stay apart.
      const legs = route.slice(1).map((b, i) => ({ a: route[i]!, b }))
      const between = (v: number, p: number, q: number) =>
        v >= Math.min(p, q) && v <= Math.max(p, q)
      legs.forEach((s, i) => {
        legs.slice(i + 2).forEach((t) => {
          const meet = (['x', 'y', 'z'] as const).every(
            (k) =>
              between(s.a[k], t.a[k], t.b[k]) ||
              between(s.b[k], t.a[k], t.b[k]) ||
              between(t.a[k], s.a[k], s.b[k]),
          )
          if (meet) defects.push(`${name}: crosses itself at leg ${i + 1}`)
        })
      })
      route.forEach((p, i) => {
        const a = route[i - 1]
        const b = route[i + 1]
        if (!a || !b) return
        const dot =
          (p.x - a.x) * (b.x - p.x) + (p.y - a.y) * (b.y - p.y) + (p.z - a.z) * (b.z - p.z)
        if (dot < 0) defects.push(`${name}: turns back at ${p.x},${p.y},${p.z}`)
        const inWall = routed.scene.walls.some((w) => {
          const horizontal = w.start.y === w.end.y
          const across = horizontal ? p.y - w.start.y : p.x - w.start.x
          const along = horizontal ? p.x : p.y
          const [lo, hi] = horizontal
            ? [Math.min(w.start.x, w.end.x), Math.max(w.start.x, w.end.x)]
            : [Math.min(w.start.y, w.end.y), Math.max(w.start.y, w.end.y)]
          return Math.abs(across) < w.thickness / 2 && along > lo && along < hi && p.z < w.height
        })
        if (inWall) defects.push(`${name}: elbow inside a wall at ${p.x},${p.y},${p.z}`)
        const leg = Math.abs(b.x - p.x) + Math.abs(b.y - p.y) + Math.abs(b.z - p.z)
        // (Connections that are simply not in line may leave a short offset; a leg shorter
        // than the pipe is thick is never one of those.)
        if (i + 2 < route.length && leg < pipe.outerDiameter) {
          defects.push(`${name}: ${leg} mm leg at ${p.x},${p.y},${p.z}`)
        }
      })
    }
    expect(defects).toEqual([])
  }, 120_000)

  it('plans a Samsung split air conditioner: refrigerant lines to the outdoor unit, drain to the wall', () => {
    let scene = roomScene()
    scene = unwrap(
      addEquipment(scene, {
        id: 'ac',
        type: typeOf('samsung-wind-free-comfort-ar12txfcawkneu'),
        position: { x: 1600, y: 900 },
      }),
    )
    scene = unwrap(
      addEquipment(scene, {
        id: 'aco',
        type: typeOf('samsung-wind-free-comfort-ar12txfcawkxeu'),
        position: { x: 1600, y: 900 },
      }),
    )
    const layout = layoutEquipment(scene)
    expect(layout.notPlaced).toEqual([])
    for (const e of layout.scene.equipment) {
      expect([e.tag, insideWalls(layout.scene.walls, e.position)]).toEqual([
        e.tag,
        e.tag === 'AC-01',
      ])
    }

    let n = 0
    const plan = planConnections(layout.scene, () => `n${++n}`)
    const pairs = plan.pairs.map((p) => `${label(plan.scene, p.from)} > ${label(plan.scene, p.to)}`)
    expect(pairs.sort()).toEqual(
      [
        'ACO-01 / kapljevinski ventil (1/4") > AC-01 / kapljevinski vod (1/4")',
        'AC-01 / plinski vod (3/8") > ACO-01 / plinski ventil (3/8")',
        'AC-01 / odvod kondenza > IZ',
      ].sort(),
    )
    const added = addChosenPipes(plan.scene, plan.pairs, () => `p${++n}`)
    if (!added.ok) throw new Error(added.error)
    const routed = untimedRouteAll(added.scene, added.ids ?? [])
    expect(routed.results.filter((r) => !r.outcome.ok)).toEqual([])
    // The two refrigerant lines go straight from the back of the indoor unit through the wall
    // behind it, then outside to the outdoor unit: one penetration, behind the indoor unit.
    const ac = routed.scene.equipment.find((e) => e.id === 'ac')!
    for (const pipe of routed.scene.pipes.filter((p) => p.systemId.startsWith('refrigerant'))) {
      const crossings = wallCrossings(routed.scene, pipe.route)
      expect(crossings).toHaveLength(1)
      const at = crossings[0]!.point
      expect(Math.hypot(at.x - ac.position.x, at.y - ac.position.y)).toBeLessThan(500)
      const inRoom = pipe.route.filter((p) => insideWalls(routed.scene.walls, p))
      expect(inRoom.length).toBeLessThanOrEqual(1)
    }
    // ... together as one bundle: every point of one line is close to the other line.
    const [liquid, gas] = ['refrigerant-liquid', 'refrigerant-gas'].map(
      (id) => routed.scene.pipes.find((p) => p.systemId === id)!.route,
    )
    const gap = (route: Point3[], other: Point3[]) =>
      Math.max(
        ...sampled(route).map((p) =>
          Math.min(...routeSegments(other).map((s) => segmentDistance(s, point(p)).distance)),
        ),
      )
    expect(gap(liquid!, gas!)).toBeLessThan(100)
    expect(gap(gas!, liquid!)).toBeLessThan(100)
  }, 120_000)
})
