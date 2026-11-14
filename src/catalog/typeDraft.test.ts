import { describe, expect, it } from 'vitest'
import { INITIAL_SETTINGS } from '../core/scene'
import { parseEquipmentType } from '../core/equipmentType'
import { boxType, cylinderType } from '../core/testFixtures'
import { PUBLIC_PRODUCTS } from './public'
import { EQUIPMENT_TEMPLATES } from './templates'
import {
  draftFromTemplate,
  draftFromType,
  draftToType,
  emptyPortDraft,
  previewType,
} from './typeDraft'

const template = (key: string) => EQUIPMENT_TEMPLATES.find((t) => t.key === key)!

describe('templates', () => {
  it('give shape, prefix, mounting and port roles, never dimensions or port positions', () => {
    const allowed = ['key', 'label', 'mounting', 'outdoor', 'ports', 'shapeKind', 'tagPrefix']
    for (const t of EQUIPMENT_TEMPLATES) {
      for (const k of Object.keys(t)) expect(allowed).toContain(k)
      for (const p of t.ports ?? []) {
        expect(
          Object.keys(p).every((k) =>
            ['id', 'name', 'systemId', 'flow', 'connectionKey', 'network'].includes(k),
          ),
        ).toBe(true)
        expect(INITIAL_SETTINGS.systems.map((s) => s.id)).toContain(p.systemId)
      }
    }
    expect(EQUIPMENT_TEMPLATES.filter((t) => t.outdoor).map((t) => t.key)).toEqual(['outdoor'])
  })

  it('pair every connection key out -> in (with the templates and the public catalogue)', () => {
    const ports = [
      ...EQUIPMENT_TEMPLATES.flatMap((t) => t.ports ?? []),
      ...PUBLIC_PRODUCTS.flatMap((p) => p.type.ports),
    ]
    const keys = new Set(ports.flatMap((p) => (p.connectionKey ? [p.connectionKey] : [])))
    for (const key of keys) {
      const flows = ports.filter((p) => p.connectionKey === key).map((p) => p.flow)
      expect([key, flows.includes('out') && flows.includes('in')]).toEqual([key, true])
    }
  })
})

describe('draftFromTemplate', () => {
  it('leaves every dimension and port position empty; keeps the port roles', () => {
    const draft = draftFromTemplate(template('cylinder'), 'id-1')
    expect(draft).toMatchObject({
      id: 'id-1',
      name: 'Hranilnik STV',
      tagPrefix: 'CYL',
      shapeKind: 'cylinder',
      mounting: 'floor',
      width: '',
      depth: '',
      diameter: '',
      height: '',
      outdoor: false,
    })
    expect(Object.values(draft.clearances).every((v) => v === '')).toBe(true)
    expect(
      draft.ports.map((p) => [p.id, p.systemId, p.flow, p.x, p.y, p.z, p.outerDiameter]),
    ).toEqual([
      ['VWE', 'supply', 'in', '', '', '', ''],
      ['RWE', 'return', 'out', '', '', '', ''],
      ['EK', 'cold', 'in', '', '', '', ''],
      ['AB', 'dhw', 'out', '', '', '', ''],
      ['EZ', 'dhw', 'in', '', '', '', ''],
    ])
    expect(draftFromTemplate(template('outdoor'), 'id-2').outdoor).toBe(true)
  })

  it('cannot be saved until the dimensions and port positions are entered', () => {
    const result = draftToType(draftFromTemplate(template('radiator'), 'id-1'))
    expect(result.ok).toBe(false)
    expect(!result.ok && Object.keys(result.errors).sort()).toEqual([
      'depth',
      'height',
      'ports.0.x',
      'ports.0.y',
      'ports.0.z',
      'ports.1.x',
      'ports.1.y',
      'ports.1.z',
      'width',
    ])
  })

  it('keeps the outdoor mark through the form', () => {
    const draft = {
      ...draftFromTemplate(template('generic'), 'id-3'),
      width: '600',
      depth: '400',
      height: '800',
      outdoor: true,
    }
    const result = draftToType(draft)
    expect(result.ok && result.type.outdoor).toBe(true)
  })
})

describe('draftToType', () => {
  it('round-trips existing types through the form', () => {
    expect(draftToType(draftFromType(boxType))).toEqual({ ok: true, type: boxType })
    expect(draftToType(draftFromType(cylinderType))).toEqual({ ok: true, type: cylinderType })
  })

  it('builds a type that passes core validation', () => {
    const draft = draftFromTemplate(template('cylinder'), 'id-1')
    draft.diameter = '650'
    draft.height = '1800'
    draft.ports = [
      {
        ...emptyPortDraft('p1', 'dhw'),
        name: 'Topla voda',
        x: '0',
        y: '-325',
        z: '1500',
        size: 'G 1',
      },
    ]
    const result = draftToType(draft)
    if (!result.ok) throw new Error(JSON.stringify(result.errors))
    expect(result.type.shape).toEqual({ kind: 'cylinder', diameter: 650, height: 1800 })
    expect(result.type.clearances).toBeUndefined()
    expect(result.type.ports[0]).toMatchObject({
      size: 'G 1',
      position: { x: 0, y: -325, z: 1500 },
    })
    expect(parseEquipmentType(JSON.parse(JSON.stringify(result.type))).ok).toBe(true)
  })

  it('treats empty clearances as 0 and keeps them only when one is set', () => {
    const draft = draftFromType(cylinderType)
    draft.clearances.front = '600'
    const result = draftToType(draft)
    expect(result.ok && result.type.clearances).toEqual({
      front: 600,
      back: 0,
      left: 0,
      right: 0,
      top: 0,
    })
  })

  it('reports each invalid field with a Slovenian message', () => {
    const draft = draftFromType(boxType)
    draft.name = '  '
    draft.tagPrefix = 'I D U'
    draft.width = '60.5'
    draft.clearances.top = '-5'
    draft.ports[0]!.name = ''
    draft.ports[1]!.z = 'abc'
    const result = draftToType(draft)
    expect(!result.ok && result.errors).toEqual({
      name: 'Vnesi ime tipa.',
      tagPrefix: 'Vnesi predpono oznake (brez presledkov, največ 12 znakov).',
      width: 'Vnesi mero v mm (celo število, večje od 0).',
      'clearances.top': 'Odmik mora biti celo število v mm (0 ali več) ali prazno.',
      'ports.0.name': 'Vnesi ime priključka.',
      'ports.1.z': 'Vnesi celo število v mm.',
    })
  })
})

describe('previewType', () => {
  it('is null until the dimensions are complete', () => {
    const draft = draftFromTemplate(template('indoor'), 'id-1')
    draft.width = '600'
    expect(previewType(draft)).toBeNull()
    draft.depth = '400'
    draft.height = '800'
    expect(previewType(draft)?.shape).toEqual({ kind: 'box', width: 600, depth: 400, height: 800 })
  })

  it('skips ports whose coordinates are not complete yet', () => {
    const draft = draftFromType(boxType)
    draft.ports[0]!.x = ''
    expect(previewType(draft)?.ports.map((p) => p.id)).toEqual(['p2'])
  })
})

describe('port outer diameter and 3D model in the form', () => {
  const withDiameter = {
    ...boxType,
    ports: boxType.ports.map((p, i) => (i === 0 ? { ...p, outerDiameter: 22 } : p)),
  }

  it('keeps entered diameters (and leaves missing ones empty) when a type is edited', () => {
    const draft = draftFromType(withDiameter)
    expect(draft.ports.map((p) => p.outerDiameter)).toEqual(['22', ''])
    expect(draftToType(draft)).toEqual({ ok: true, type: withDiameter })
  })

  it('rejects an invalid diameter', () => {
    const draft = draftFromType(withDiameter)
    draft.ports[1]!.outerDiameter = '-5'
    const result = draftToType(draft)
    expect(!result.ok && result.errors['ports.1.outerDiameter']).toBe(
      'Premer mora biti celo število v mm, večje od 0, ali prazno.',
    )
  })

  it('keeps the attached 3D model', () => {
    const model = {
      path: '11111111-2222-3333-4444-555555555555/66666666-7777-8888-9999-000000000000/a.glb',
      fileName: 'a.glb',
      rotation: 180 as const,
      bounds: { min: { x: -1, y: 0, z: -1 }, max: { x: 1, y: 2, z: 1 } },
    }
    const result = draftToType(draftFromType({ ...boxType, model }))
    expect(result.ok && result.type.model).toEqual(model)
  })
})

describe('mounting height in the form', () => {
  const base = {
    ...draftFromTemplate(template('generic'), 'id-4'),
    width: '600',
    depth: '100',
    height: '600',
    mounting: 'wall' as const,
  }

  it('keeps it for wall equipment, leaves it out when empty and rejects an invalid one', () => {
    const ok = draftToType({ ...base, mountingHeight: '150' })
    expect(ok.ok && ok.type.mountingHeight).toBe(150)
    const none = draftToType({ ...base, mountingHeight: '' })
    expect(none.ok && 'mountingHeight' in none.type).toBe(false)
    const bad = draftToType({ ...base, mountingHeight: '-5' })
    expect(!bad.ok && Object.keys(bad.errors)).toEqual(['mountingHeight'])
  })
})
