import { beforeEach, describe, expect, it } from 'vitest'
import { addEquipment } from '../core/equipmentOps'
import type { EquipmentType, Port, Scene } from '../core/scene'
import type { SceneResult } from '../core/sceneResult'
import { roomScene } from '../core/testFixtures'
import { useAutoConnectStore } from './autoConnectStore'

function unwrap(result: SceneResult): Scene {
  if (!result.ok) throw new Error(result.error)
  return result.scene
}

const port = (id: string, extra: Partial<Port> = {}): Port => ({
  id,
  name: id,
  systemId: 'dhw',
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

describe('autoConnectStore', () => {
  beforeEach(() => useAutoConnectStore.getState().close())

  it('fills in ambiguous proposals with the automatic choice (the nearer partner)', () => {
    let scene = unwrap(
      addEquipment(roomScene(), {
        id: 'src',
        type: box('src', [port('out', { flow: 'out' })]),
        position: { x: 800, y: 900 },
      }),
    )
    scene = unwrap(
      addEquipment(scene, {
        id: 'near',
        type: box('near', [port('in', { flow: 'in' })]),
        position: { x: 1400, y: 900 },
      }),
    )
    scene = unwrap(
      addEquipment(scene, {
        id: 'far',
        type: box('far', [port('in', { flow: 'in' })]),
        position: { x: 2800, y: 900 },
      }),
    )
    useAutoConnectStore.getState().open(scene)
    const { choices } = useAutoConnectStore.getState()
    const enabled = Object.entries(choices)
      .filter(([, c]) => c.enabled)
      .map(([id, c]) => [id, c.partner].sort().join(' + '))
    // The nearer partner is chosen; the far one stays free (for a wall terminal).
    expect(enabled).toEqual(['port:near:in + port:src:out'])
  })
})
