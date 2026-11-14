import { describe, expect, it } from 'vitest'
import { addEquipment } from '../equipmentOps'
import { addOpening } from '../openingOps'
import { pipeEndKey } from '../pipeEnds'
import { addPipe } from '../pipeOps'
import type { EquipmentType, PipeEnd, Port, Scene } from '../scene'
import type { SceneResult } from '../sceneResult'
import { roomScene } from '../testFixtures'
import { chooseConnections } from './chooseConnections'
import { planConnections } from './planConnections'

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

const at = (equipmentId: string, portId: string): PipeEnd => ({
  kind: 'port',
  equipmentId,
  portId,
})

function place(scene: Scene, id: string, type: EquipmentType, x: number, y: number): Scene {
  return unwrap(addEquipment(scene, { id, type, position: { x, y } }))
}

const keys = (pairs: { from: PipeEnd; to: PipeEnd }[]) =>
  pairs.map((p) => `${pipeEndKey(p.from)} > ${pipeEndKey(p.to)}`)

let n = 0
const newId = () => `n${++n}`

describe('chooseConnections', () => {
  it('pairs out -> in of the same system, never two outs', () => {
    const source = box('src', [port('out', 'dhw', { flow: 'out' })])
    const other = box('oth', [port('out', 'dhw', { flow: 'out' })])
    const sink = box('snk', [port('in', 'dhw', { flow: 'in' })])
    let scene = place(roomScene(), 's', source, 800, 900)
    // The other source is nearer to the first one, but out -> out never pairs.
    scene = place(scene, 'o', other, 1300, 900)
    scene = place(scene, 'k', sink, 2600, 900)
    const { pairs, unpaired } = chooseConnections(scene)
    expect(pairs).toHaveLength(1)
    // The nearer source gets the sink; the pair is oriented out -> in.
    expect(keys(pairs)).toEqual(['port:o:out > port:k:in'])
    expect(unpaired.map((e) => e.key)).toEqual(['port:s:out'])
  })

  it('prefers the same outer diameter and keeps flow and return of a circuit together', () => {
    const boiler = box('boi', [
      port('flow', 'supply', { flow: 'out', position: { x: -100, y: -100, z: 300 } }),
      port('ret', 'return', { flow: 'in', position: { x: 100, y: -100, z: 300 } }),
    ])
    const near = box('nea', [
      port('in', 'supply', { flow: 'in', outerDiameter: 28 }),
      port('out', 'return', { flow: 'out' }),
    ])
    const far = box('far', [
      port('in', 'supply', { flow: 'in' }),
      port('out', 'return', { flow: 'out' }),
    ])
    let scene = place(roomScene(), 'b', boiler, 1600, 900)
    scene = place(scene, 'n', near, 1100, 900)
    scene = place(scene, 'f', far, 2600, 900)
    const { pairs } = chooseConnections(scene)
    // Same diameter beats the reducer to the nearer item; the return follows its flow.
    expect(keys(pairs).sort()).toEqual(['port:b:flow > port:f:in', 'port:f:out > port:b:ret'])
  })

  it('pairs by connection key before anything nearer', () => {
    const a = box('a', [port('o', 'supply', { flow: 'out', connectionKey: 'k' })])
    const b = box('b', [port('i', 'supply', { flow: 'in', connectionKey: 'k' })])
    const c = box('c', [port('i', 'supply', { flow: 'in' })])
    let scene = place(roomScene(), 'a', a, 800, 900)
    scene = place(scene, 'c', c, 1300, 900)
    scene = place(scene, 'b', b, 2800, 900)
    expect(keys(chooseConnections(scene).pairs)).toEqual(['port:a:o > port:b:i'])
  })

  it('uses only one of alternative nozzles (the same connection at two heights)', () => {
    const tank = box('tnk', [
      port('H_VWE-1078', 'supply', { flow: 'in', position: { x: 0, y: -100, z: 1078 } }),
      port('H_VWE-978', 'supply', { flow: 'in', position: { x: 0, y: -100, z: 978 } }),
    ])
    const pump = box('hp', [
      port('A', 'supply', { flow: 'out' }),
      port('B', 'supply', { flow: 'out', position: { x: 100, y: -100, z: 300 } }),
    ])
    let scene = place(roomScene(), 't', tank, 2600, 900)
    scene = place(scene, 'h', pump, 800, 900)
    const { pairs, unpaired } = chooseConnections(scene)
    expect(pairs).toHaveLength(1)
    // The other nozzle is not offered for a terminal; the second pump port is.
    expect(unpaired.map((e) => e.key)).toEqual([expect.stringMatching(/^port:h:/)])
  })

  it('skips groups already connected and never pairs two terminals', () => {
    const tank = box('tnk', [
      port('V-1', 'supply', { flow: 'in' }),
      port('V-2', 'supply', { flow: 'in', position: { x: 0, y: -100, z: 500 } }),
    ])
    const pump = box('hp', [port('A', 'supply', { flow: 'out' })])
    const other = box('ot', [port('A', 'supply', { flow: 'out' })])
    let scene = place(roomScene(), 't', tank, 2600, 900)
    scene = place(scene, 'h', pump, 800, 900)
    scene = place(scene, 'o', other, 1600, 400)
    scene = unwrap(addPipe(scene, { id: 'p', from: at('h', 'A'), to: at('t', 'V-1') }))
    const { pairs } = chooseConnections(scene)
    expect(pairs).toEqual([])
  })
})

describe('planConnections', () => {
  it('gives each free port a wall terminal of its system and diameter, at its height', () => {
    const tank = box('tnk', [port('dhw', 'dhw', { flow: 'out', outerDiameter: 28 })])
    const scene = place(roomScene(), 't', tank, 1600, 900)
    const plan = planConnections(scene, newId)
    expect(plan.terminalIds).toHaveLength(1)
    const terminal = plan.scene.terminals[0]!
    expect(terminal).toMatchObject({
      systemId: 'dhw',
      outerDiameter: 28,
      height: 300,
      tag: 'IZ-01',
    })
    // The port points to -y (front): the wall it faces is the bottom one (w1), right below.
    expect(terminal).toMatchObject({ wallId: 'w1', offset: 1600 })
    expect(keys(plan.pairs)).toEqual([`port:t:dhw > terminal:${terminal.id}`])
  })

  it('orients a pipe from the terminal into an inlet', () => {
    const tank = box('tnk', [port('cold', 'cold', { flow: 'in' })])
    const plan = planConnections(place(roomScene(), 't', tank, 1600, 300), newId)
    const terminal = plan.scene.terminals[0]!
    expect(keys(plan.pairs)).toEqual([`terminal:${terminal.id} > port:t:cold`])
  })

  it('keeps terminals clear of doors, corners and each other', () => {
    const valve = box('val', [
      port('a', 'cold', { position: { x: -10, y: -100, z: 300 } }),
      port('b', 'dhw', { position: { x: 10, y: -100, z: 300 } }),
    ])
    let scene = roomScene()
    // Door in the bottom wall right in front of the valve.
    scene = unwrap(
      addOpening(scene, {
        id: 'd',
        wallId: 'w1',
        type: 'door',
        offset: 1100,
        width: 900,
        height: 2100,
        sillHeight: 0,
      }),
    )
    scene = place(scene, 'v', valve, 1600, 400)
    const plan = planConnections(scene, newId)
    const [a, b] = plan.scene.terminals
    expect(plan.terminalIds).toHaveLength(2)
    for (const t of [a!, b!]) {
      if (t.wallId === 'w1') expect(t.offset < 1100 - 11 || t.offset > 2000 + 11).toBe(true)
      expect(t.offset).toBeGreaterThanOrEqual(100 + 11)
    }
    if (a!.wallId === b!.wallId) {
      const reach = 11 + 11 + scene.settings.pipeSpacing
      expect(
        Math.abs(a!.offset - b!.offset) >= reach || Math.abs(a!.height - b!.height) >= reach,
      ).toBe(true)
    }
  })

  it('does not put a terminal behind equipment standing at the wall', () => {
    const tank = box('tnk', [port('out', 'dhw', { flow: 'out', direction: '-y' })])
    const block: EquipmentType = {
      ...box('blk', []),
      shape: { kind: 'box', width: 3000, depth: 400, height: 2000 },
    }
    let scene = place(roomScene(), 'b', block, 1600, 300)
    scene = place(scene, 't', tank, 1600, 1000)
    const plan = planConnections(scene, newId)
    expect(plan.scene.terminals[0]!.wallId).not.toBe('w1')
  })

  it('reports free ports without an outer diameter and adds no terminal for them', () => {
    const fitting = box('fit', [
      port('a', 'cold', { outerDiameter: undefined }),
      port('drain', 'nedoloceno', { position: { x: 100, y: -100, z: 300 } }),
    ])
    const plan = planConnections(place(roomScene(), 'f', fitting, 1600, 900), newId)
    expect(plan.missingDiameter).toEqual([at('f', 'a')])
    // A port of a system the project does not define gets no terminal either.
    expect(plan.terminalIds).toEqual([])
  })

  it('is deterministic', () => {
    const tank = box('tnk', [
      port('a', 'cold', { flow: 'in' }),
      port('b', 'dhw', { flow: 'out', position: { x: 100, y: -100, z: 300 } }),
    ])
    const scene = place(roomScene(), 't', tank, 1600, 900)
    let i = 0
    let j = 0
    const first = planConnections(scene, () => `x${++i}`)
    const second = planConnections(scene, () => `x${++j}`)
    expect(second).toEqual(first)
  })
})
