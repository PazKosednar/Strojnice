import { describe, expect, it } from 'vitest'
import { addEquipment } from '../equipmentOps'
import type { EquipmentType, Port, Scene } from '../scene'
import type { SceneResult } from '../sceneResult'
import { roomScene } from '../testFixtures'
import { acceptedPlan, planRoom } from './planRoom'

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

const box = (id: string, ports: Port[]): EquipmentType => ({
  id,
  name: id,
  tagPrefix: id.toUpperCase(),
  shape: { kind: 'box', width: 400, depth: 200, height: 600 },
  mounting: 'floor',
  ports,
})

function scene(): Scene {
  const source = box('src', [
    port('out', 'dhw', { flow: 'out' }),
    port('in', 'cold', { flow: 'in', position: { x: 100, y: -100, z: 300 } }),
  ])
  const sink = box('snk', [port('in', 'dhw', { flow: 'in' })])
  let s = unwrap(
    addEquipment(roomScene(), { id: 'a', type: source, position: { x: 1600, y: 900 } }),
  )
  s = unwrap(addEquipment(s, { id: 'b', type: sink, position: { x: 1600, y: 900 } }))
  return s
}

let n = 0
const newId = () => `id${++n}`

describe('planRoom', () => {
  it('arranges, pairs, adds terminals and pipes; everything new is listed for routing', () => {
    const plan = planRoom(scene(), newId)
    if ('error' in plan) throw new Error(plan.error.error)
    expect(plan.notPlaced).toEqual([])
    expect(plan.moved.sort()).toEqual(['a', 'b'])
    // a.out -> b.in, and the cold inlet of a from a new wall terminal.
    expect(plan.newPipeIds).toHaveLength(2)
    expect(plan.terminalIds).toHaveLength(1)
    expect(plan.routeIds).toEqual(plan.newPipeIds)
    expect(plan.scene.pipes.every((p) => p.route.length === 0)).toBe(true)
  })

  it('drops the pipes left out and the terminals they used', () => {
    const plan = planRoom(scene(), newId)
    if ('error' in plan) throw new Error(plan.error.error)
    const toTerminal = plan.scene.pipes.find(
      (p) => p.from.kind === 'terminal' || p.to.kind === 'terminal',
    )!
    const others = plan.newPipeIds.filter((id) => id !== toTerminal.id)
    const result = unwrap(acceptedPlan(plan.scene, plan, others))
    expect(result.pipes.map((p) => p.id)).toEqual(others)
    expect(result.terminals).toEqual([])
    // Accepting everything keeps the terminal.
    expect(unwrap(acceptedPlan(plan.scene, plan, plan.newPipeIds)).terminals).toHaveLength(1)
    expect(acceptedPlan(plan.scene, plan, ['unknown'])).toMatchObject({ ok: false })
  })
})
