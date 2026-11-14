import { describe, expect, it } from 'vitest'
import { initialSettings, type EquipmentType, type Port } from '../core/scene'
import {
  clearancesText,
  dimensionsText,
  directionText,
  matchesQuery,
  mountingText,
  portCountText,
  portRow,
} from './typeFacts'

const port: Port = {
  id: 'A',
  name: 'A – ogrevalna voda',
  systemId: 'return',
  position: { x: 202, y: 0, z: 130 },
  direction: '+x',
  size: 'R 3/4"',
}

const vessel: EquipmentType = {
  id: 'reflex-n-35-7208501',
  name: 'Reflex N 35 (7208501)',
  tagPrefix: 'EV',
  shape: { kind: 'cylinder', diameter: 376, height: 468 },
  mounting: 'floor',
  ports: [port],
}

const systems = initialSettings().systems

describe('typeFacts', () => {
  it('describes dimensions, mounting and directions', () => {
    expect(dimensionsText(vessel)).toBe('⌀ 376 × 468 mm')
    expect(
      dimensionsText({ ...vessel, shape: { kind: 'box', width: 160, depth: 54, height: 147 } }),
    ).toBe('160 × 54 × 147 mm')
    expect(mountingText(vessel)).toBe('talna')
    expect(directionText('-z')).toBe('dol (−z)')
  })

  it('shows a port row exactly as entered, and whether it can be connected', () => {
    expect(portRow(port, systems)).toMatchObject({
      id: 'A',
      size: 'R 3/4"',
      diameter: 'ni vnesen',
      direction: 'desno (+x)',
      position: '202 / 0 / 130',
      connectionKey: '',
      connectable: false,
    })
    expect(portRow({ ...port, outerDiameter: 28 }, systems)).toMatchObject({
      diameter: '28 mm',
      connectable: true,
    })
    expect(portRow({ ...port, systemId: 'nedoloceno', size: '' }, systems)).toMatchObject({
      system: 'ni v projektu (nedoloceno)',
      color: null,
      size: '—',
      connectable: false,
    })
    expect(
      portRow({ ...port, connectionKey: 'k', flow: 'out', outerDiameter: 28 }, systems)
        .connectionKey,
    ).toBe('k (ven)')
  })

  it('lists only the clearances that are entered', () => {
    expect(clearancesText(vessel)).toBeNull()
    expect(
      clearancesText({
        ...vessel,
        clearances: { front: 600, back: 0, left: 0, right: 0, top: 300 },
      }),
    ).toBe('spredaj 600, zgoraj 300 mm')
  })

  it('searches name, manufacturer, prefix and id, every word', () => {
    expect(matchesQuery('', vessel)).toBe(true)
    expect(matchesQuery('reflex 35', vessel)).toBe(true)
    expect(matchesQuery('ev', vessel)).toBe(true)
    expect(matchesQuery('REFLEX', vessel, 'Reflex')).toBe(true)
    expect(matchesQuery('viessmann', vessel, 'Reflex')).toBe(false)
  })

  it('counts ports with Slovenian number forms', () => {
    expect([0, 1, 2, 3, 4, 5, 101, 102].map(portCountText)).toEqual([
      '0 priključkov',
      '1 priključek',
      '2 priključka',
      '3 priključki',
      '4 priključki',
      '5 priključkov',
      '101 priključek',
      '102 priključka',
    ])
  })
})
