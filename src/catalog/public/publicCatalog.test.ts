import { describe, expect, it } from 'vitest'
import { isPublicModelPath, parseEquipmentType } from '../../core/equipmentType'
import { modelDimensions } from '../../core/modelDimensions'
import { groupByManufacturer, PUBLIC_PRODUCTS, type PublicProduct } from './index'

// Lazy glob: only the file names are needed, nothing is loaded.
const PUBLIC_FILES = Object.keys(
  import.meta.glob('../../../public/library/**/*.glb', { query: '?url' }),
)

describe('public catalogue', () => {
  it('contains Viessmann', () => {
    expect(PUBLIC_PRODUCTS.some((p) => p.manufacturer === 'Viessmann')).toBe(true)
  })

  it('has unique product ids', () => {
    const ids = PUBLIC_PRODUCTS.map((p) => p.type.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it.each(PUBLIC_PRODUCTS.map((p) => [p.type.name, p] as const))(
    '%s is a valid type with an existing model',
    (_name, product) => {
      const { type } = product
      expect(parseEquipmentType(JSON.parse(JSON.stringify(type)))).toEqual({ ok: true, type })
      if (type.model) {
        expect(isPublicModelPath(type.model.path)).toBe(true)
        expect(PUBLIC_FILES).toContain(`../../../public/${type.model.path}`)
        expect(type.model.path.endsWith(`/${type.model.fileName}`)).toBe(true)
      }
    },
  )

  it.each(PUBLIC_PRODUCTS.map((p) => [p.type.name, p] as const))(
    '%s has ports within its extents (the model, when there is one)',
    (_name, { type }) => {
      const { shape } = type
      // Connection nozzles may stick out of the casing, so a model's extents count when
      // there is one (model x = local x, model z towards the viewer = local -y, model y up).
      const model = type.model
      const local =
        model && model.rotation === 0
          ? (() => {
              const cx = model.anchor?.x ?? (model.bounds.min.x + model.bounds.max.x) / 2
              const cz = model.anchor?.z ?? (model.bounds.min.z + model.bounds.max.z) / 2
              return {
                x: [model.bounds.min.x - cx, model.bounds.max.x - cx],
                y: [-(model.bounds.max.z - cz), -(model.bounds.min.z - cz)],
                z: [0, model.bounds.max.y - model.bounds.min.y],
              }
            })()
          : (() => {
              const [halfW, halfD] =
                shape.kind === 'box'
                  ? [shape.width / 2, shape.depth / 2]
                  : [shape.diameter / 2, shape.diameter / 2]
              return { x: [-halfW, halfW], y: [-halfD, halfD], z: [0, shape.height] }
            })()
      for (const port of type.ports) {
        for (const axis of ['x', 'y', 'z'] as const) {
          const v = port.position[axis]
          // 1 mm for the rounding of measured extents.
          expect(v, `${port.id}.${axis}`).toBeGreaterThanOrEqual(local[axis][0]! - 1)
          expect(v, `${port.id}.${axis}`).toBeLessThanOrEqual(local[axis][1]! + 1)
        }
        // Optional: left empty where the pipe material decides it (Reflex, simplified models).
        if (port.outerDiameter !== undefined) {
          expect(port.outerDiameter, `${port.id}.outerDiameter`).toBeGreaterThan(0)
        }
      }
    },
  )

  it('Viessmann Vitocal 250-A has the ports of data sheet 6246346', () => {
    const ports = (id: string) =>
      PUBLIC_PRODUCTS.find((p) => p.type.id === id)!.type.ports.map((p) => p.id)
    expect(ports('viessmann-vitocal-250-a-idu-a')).toEqual(['A', 'B', 'C', 'D', 'E', 'F'])
    expect(ports('viessmann-vitocal-250-a-odu-250-a')).toEqual(['A', 'B'])
  })

  it('Viessmann dimensions match the model extents', () => {
    for (const { type } of PUBLIC_PRODUCTS.filter((p) => p.manufacturer === 'Viessmann')) {
      if (!type.model) throw new Error(type.name)
      const size = modelDimensions(type.model.bounds, type.model.rotation)
      if (type.shape.kind === 'box') {
        expect(size).toEqual({
          width: type.shape.width,
          depth: type.shape.depth,
          height: type.shape.height,
        })
      } else {
        // Cylinder: diameter = model width (the depth includes the connection nozzles).
        expect([type.shape.diameter, type.shape.height]).toEqual([size.width, size.height])
      }
    }
  })
})

describe('groupByManufacturer', () => {
  const product = (manufacturer: string, name: string): PublicProduct => ({
    manufacturer,
    type: { ...PUBLIC_PRODUCTS[0]!.type, id: name, name },
  })

  it('groups and sorts manufacturers and products by name', () => {
    const groups = groupByManufacturer([
      product('Viessmann', 'B'),
      product('Buderus', 'X'),
      product('Viessmann', 'A'),
    ])
    expect(groups.map((g) => [g.manufacturer, g.products.map((p) => p.type.name)])).toEqual([
      ['Buderus', ['X']],
      ['Viessmann', ['A', 'B']],
    ])
  })
})

describe('Vitocal 250-A connection keys', () => {
  it('pair ODU <-> IDU (primary) and IDU B/E <-> the DHW cylinders, nothing else', () => {
    const keys = PUBLIC_PRODUCTS.flatMap(({ type }) =>
      type.ports
        .filter((p) => p.connectionKey?.startsWith('vitocal-250-a'))
        .map((p) => `${type.id}:${p.id}:${p.connectionKey}:${p.flow}`),
    )
    expect(keys.sort()).toEqual(
      [
        'viessmann-vitocal-250-a-idu-a:C:vitocal-250-a-primary-flow:in',
        'viessmann-vitocal-250-a-idu-a:D:vitocal-250-a-primary-return:out',
        'viessmann-vitocal-250-a-odu-250-a:A:vitocal-250-a-primary-flow:out',
        'viessmann-vitocal-250-a-odu-250-a:B:vitocal-250-a-primary-return:in',
        'viessmann-vitocal-250-a-idu-a:B:vitocal-250-a-dhw-coil-flow:out',
        'viessmann-vitocal-250-a-idu-a:E:vitocal-250-a-dhw-coil-return:in',
        'viessmann-vitocell-100-v-cvwb-300:H_VWE:vitocal-250-a-dhw-coil-flow:in',
        'viessmann-vitocell-100-v-cvwb-300:H_RWE:vitocal-250-a-dhw-coil-return:out',
        'viessmann-vitocell-100-w-cvwa-390:H_VWE:vitocal-250-a-dhw-coil-flow:in',
        'viessmann-vitocell-100-w-cvwa-390:H_RWE:vitocal-250-a-dhw-coil-return:out',
        'viessmann-vitocell-100-w-cvwa-500:H_VWE:vitocal-250-a-dhw-coil-flow:in',
        'viessmann-vitocell-100-w-cvwa-500:H_RWE:vitocal-250-a-dhw-coil-return:out',
      ].sort(),
    )
  })
})

describe('Viessmann Vitocell cylinders', () => {
  const type = (id: string) => PUBLIC_PRODUCTS.find((p) => p.type.id === id)!.type
  const ports = (id: string) =>
    type(id).ports.map((p) => [p.id, p.systemId, p.size, p.outerDiameter, p.direction])

  it('have the ports of the port files, without H_EL, H_E and the lower H_AB', () => {
    expect(ports('viessmann-vitocell-100-v-cvwb-300')).toEqual([
      ['H_AB', 'dhw', 'DN25 (Ø33.7)', 34, '+y'],
      ['H_EZ', 'dhw', 'DN20 (Ø26.9)', 27, '+y'],
      ['H_VWE', 'supply', 'DN32 (Ø42.4)', 42, '+y'],
      ['H_RWE', 'return', 'DN32 (Ø42.4)', 42, '+y'],
      ['H_EK', 'cold', 'DN25 (Ø33.7)', 34, '+y'],
    ])
    expect(type('viessmann-vitocell-100-e-svwa-200').ports.map((p) => p.id)).toEqual([
      'H_VWE-1078',
      'H_VWE-978',
      'H_RWE-359',
      'H_RWE-259',
    ])
    for (const id of ['viessmann-vitocell-100-w-cvwa-390', 'viessmann-vitocell-100-w-cvwa-500']) {
      const ab = type(id).ports.filter((p) => p.id.startsWith('H_AB'))
      expect(ab).toHaveLength(1)
      expect(ab[0]!.position.z).toBeGreaterThan(572)
    }
    expect(type('viessmann-vitocell-100-e-svpa-46')).toMatchObject({
      tagPrefix: 'BUF',
      mounting: 'wall',
      shape: { kind: 'box', width: 450, depth: 382, height: 925 },
    })
  })

  it('have keys only on the DHW cylinders with a single coil flow and return', () => {
    const keyed = PUBLIC_PRODUCTS.filter(
      (p) => p.type.id.includes('vitocell') && p.type.ports.some((port) => port.connectionKey),
    ).map((p) => p.type.id)
    // SVWA 200 has two heights per nozzle (the user chooses), SVPA 46 is a buffer tank.
    expect(keyed.sort()).toEqual([
      'viessmann-vitocell-100-v-cvwb-300',
      'viessmann-vitocell-100-w-cvwa-390',
      'viessmann-vitocell-100-w-cvwa-500',
    ])
  })
})

describe('DHW roles (connection keys and network ports)', () => {
  it('every key has an out and an in end, and network ports carry no key', () => {
    const ports = PUBLIC_PRODUCTS.flatMap((p) => p.type.ports)
    const keys = new Set(ports.flatMap((p) => (p.connectionKey ? [p.connectionKey] : [])))
    for (const key of keys) {
      const flows = new Set(ports.filter((p) => p.connectionKey === key).map((p) => p.flow))
      expect([key, [...flows].sort()]).toEqual([key, ['in', 'out']])
    }
    for (const p of ports.filter((x) => x.network)) expect(p.connectionKey).toBeUndefined()
  })
})

describe('simplified generic models', () => {
  const generic = PUBLIC_PRODUCTS.filter((p) => p.manufacturer === 'Generično')
  const type = (id: string) => generic.find((p) => p.type.id === id)!.type

  it('are five wall-mounted products labelled as simplified', () => {
    expect(generic).toHaveLength(5)
    for (const product of generic) {
      expect(product.simplified).toBe(true)
      expect(product.type.mounting).toBe('wall')
      expect(product.type.name).toContain('(poenostavljen model, mere približne)')
    }
    expect(PUBLIC_PRODUCTS.filter((p) => p.simplified)).toEqual(generic)
  })

  it('have the ports of the port files with the given sizes and systems, no diameter', () => {
    expect(
      type('generic-mesalni-ventil-caleffi-521-3-4').ports.map((p) => [
        p.id,
        p.name,
        p.position,
        p.direction,
      ]),
    ).toEqual([
      ['hot', 'topla voda (vstop)', { x: -72, y: 22, z: 40 }, '-x'],
      ['cold', 'hladna voda (vstop)', { x: 72, y: 22, z: 40 }, '+x'],
      ['mix', 'mešana voda (izstop)', { x: 0, y: 22, z: 156 }, '+z'],
    ])
    expect(type('generic-varnostna-skupina-caleffi-5261-3-4').shape).toEqual({
      kind: 'box',
      width: 98,
      depth: 69,
      height: 122,
    })
    const ports = (id: string) => type(id).ports.map((p) => [p.id, p.systemId, p.size])
    expect(ports('generic-reducirni-ventil-honeywell-d06f-3-4')).toEqual([
      ['in', 'cold', '3/4"'],
      ['out', 'cold', '3/4"'],
    ])
    expect(ports('generic-filter-honeywell-ff06-3-4')).toEqual([
      ['in', 'cold', '3/4"'],
      ['out', 'cold', '3/4"'],
    ])
    expect(ports('generic-varnostna-skupina-caleffi-5261-3-4')).toEqual([
      ['in', 'cold', '3/4" M'],
      ['out', 'cold', '3/4" F'],
      ['drain', 'nedoloceno', '1" M'],
    ])
    expect(ports('generic-mesalni-ventil-caleffi-521-3-4')).toEqual([
      ['hot', 'dhw', '3/4" M'],
      ['cold', 'cold', '3/4" M'],
      ['mix', 'dhw', '3/4" M'],
    ])
    expect(ports('generic-cirkulacijska-crpalka-grundfos-comfort-15-14')).toEqual([
      ['in', 'dhw', 'G 1'],
      ['out', 'dhw', 'G 1'],
    ])
    expect(type('generic-cirkulacijska-crpalka-grundfos-comfort-15-14').tagPrefix).toBe('CP')
    expect(generic.flatMap((p) => p.type.ports).some((p) => p.outerDiameter)).toBe(false)
  })
})

describe('Reflex', () => {
  const reflex = PUBLIC_PRODUCTS.filter((p) => p.manufacturer === 'Reflex')

  it('has the three products; N 35 stands on the floor', () => {
    expect(reflex.map((p) => [p.type.id, p.type.tagPrefix, p.type.mounting])).toEqual([
      ['reflex-n-35-7208501', 'EV', 'floor'],
      ['reflex-refix-dd-25-7380400', 'EV', 'wall'],
      ['reflex-fillset-compact-twist-6811805', 'FS', 'wall'],
    ])
  })

  it('has the ports read from the model geometry, without outer diameters', () => {
    const ports = reflex.map((p) => [
      p.type.id,
      p.type.ports.map((q) => [q.id, q.systemId, q.position, q.direction, q.size]),
    ])
    expect(ports).toEqual([
      ['reflex-n-35-7208501', [['A', 'return', { x: 202, y: 0, z: 130 }, '+x', 'R 3/4"']]],
      ['reflex-refix-dd-25-7380400', [['A', 'cold', { x: 0, y: 0, z: 0 }, '-z', 'G 3/4"']]],
      [
        'reflex-fillset-compact-twist-6811805',
        [
          ['A', 'cold', { x: -87, y: 43, z: 111 }, '-x', 'R 1/2"'],
          ['B', 'supply', { x: 87, y: 43, z: 111 }, '+x', 'R 1/2"'],
        ],
      ],
    ])
    expect(reflex.flatMap((p) => p.type.ports).some((q) => q.outerDiameter)).toBe(false)
  })

  it('places the vessel models on their axis, not on the centre of the bounds', () => {
    expect(reflex.map((p) => p.type.model?.anchor)).toEqual([
      { x: 43.9, z: 46.4 },
      { x: 43.9, z: 46.4 },
      { x: 130.6, z: 89.4 },
    ])
  })

  it('vessels have the diameter of the product description and the height of the model', () => {
    for (const [id, diameter] of [
      ['reflex-n-35-7208501', 376],
      ['reflex-refix-dd-25-7380400', 280],
    ] as const) {
      const { shape, model } = reflex.find((p) => p.type.id === id)!.type
      if (shape.kind !== 'cylinder' || !model) throw new Error(id)
      expect(shape.diameter).toBe(diameter)
      expect(shape.height).toBe(modelDimensions(model.bounds, model.rotation).height)
    }
  })
})
