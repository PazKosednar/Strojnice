import { describe, expect, it } from 'vitest'
import { addEquipment } from '../equipmentOps'
import type { EquipmentType, Scene } from '../scene'
import type { SceneResult } from '../sceneResult'
import { roomScene } from '../testFixtures'
import { addNetworkTerminals } from './networkTerminals'

function unwrap(result: SceneResult): Scene {
  if (!result.ok) throw new Error(result.error)
  return result.scene
}

/** Small wall-mounted pump; its inlet leaves sideways, parallel to the wall behind it. */
const pump: EquipmentType = {
  id: 'pump',
  name: 'Pump',
  tagPrefix: 'CP',
  shape: { kind: 'box', width: 140, depth: 80, height: 120 },
  mounting: 'wall',
  ports: [
    {
      id: 'in',
      name: 'in',
      systemId: 'dhw',
      position: { x: -70, y: 0, z: 17 },
      direction: '-x',
      size: '',
      outerDiameter: 22,
      flow: 'in',
    },
  ],
}

describe('addNetworkTerminals', () => {
  it('keeps the straight run out of the wall clear of the straight run out of the port', () => {
    // Back to the bottom wall (rotation 180): the inlet is at x = 1820, y = 140 and its
    // straight run goes on to x = 1920, 40 mm in front of the wall face.
    const scene = unwrap(
      addEquipment(roomScene(), {
        id: 'cp',
        type: pump,
        position: { x: 1750, y: 140 },
        rotation: 180,
        elevation: 1240,
      }),
    )
    const result = addNetworkTerminals(
      scene,
      [
        {
          end: { kind: 'port', equipmentId: 'cp', portId: 'in' },
          key: 'cp/in',
          owner: 'cp',
          label: 'CP-01 / in',
          systemId: 'dhw',
          diameter: 22,
          flow: 'in',
        },
      ],
      () => 't1',
    )
    expect(result.failed).toEqual([])
    const terminal = result.scene.terminals[0]!
    // A terminal in the wall behind the pump must not come out through the port's own run
    // (x 1820..1920 at this height): the pipe would have to pass through itself.
    const wall = result.scene.walls.find((w) => w.id === terminal.wallId)!
    const along = wall.start.y === wall.end.y
    const x = along ? Math.min(wall.start.x, wall.end.x) + terminal.offset : wall.start.x
    const behindRun = along && wall.start.y === 0 && x > 1820 - 22 && x < 1920 + 22
    expect(behindRun && Math.abs(terminal.height - 1257) < 22).toBe(false)
  })

  it('puts a drain terminal no higher than the end of the straight run down from the port', () => {
    // Condensate drain facing down at the bottom of a wall unit, 1200 mm above the floor.
    const unit: EquipmentType = {
      ...pump,
      id: 'ac',
      shape: { kind: 'box', width: 800, depth: 200, height: 300 },
      ports: [
        {
          id: 'drain',
          name: 'drain',
          systemId: 'drain',
          position: { x: 300, y: 0, z: 0 },
          direction: '-z',
          size: '',
          outerDiameter: 20,
          flow: 'out',
          network: true,
        },
      ],
    }
    const scene = unwrap(
      addEquipment(roomScene(), {
        id: 'ac',
        type: unit,
        position: { x: 1500, y: 1700 },
        rotation: 0,
        elevation: 1200,
      }),
    )
    const result = addNetworkTerminals(
      scene,
      [
        {
          end: { kind: 'port', equipmentId: 'ac', portId: 'drain' },
          key: 'ac/drain',
          owner: 'ac',
          label: 'AC-01 / drain',
          systemId: 'drain',
          diameter: 20,
          flow: 'out',
        },
      ],
      () => 't1',
    )
    expect(result.failed).toEqual([])
    expect(result.scene.terminals[0]!.height).toBeLessThanOrEqual(
      1200 - scene.settings.portStraight,
    )
  })
})
