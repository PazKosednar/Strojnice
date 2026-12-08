import { describe, expect, it } from 'vitest'
import { parseScene } from './parseScene'
import { INITIAL_SETTINGS, REFRIGERANT_SYSTEMS, SCENE_VERSION } from './scene'

/** Systems appended by later migrations (drain v10, refrigerant v11). */
const ADDED = ['drain', ...REFRIGERANT_SYSTEMS.map((s) => s.id)]
import { migrateScene } from './sceneMigrations'

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

/** A phase-1 scene exactly as stored in the database (version 1, no systems). */
const v1Scene = {
  version: 1,
  units: 'mm',
  settings: {
    wallThickness: 150,
    wallHeight: 2500,
    door: { width: 800, height: 2000, sillHeight: 0 },
    window: { width: 1000, height: 1100, sillHeight: 950 },
    gridSize: 25,
  },
  walls: [
    { id: 'w1', start: { x: 0, y: 0 }, end: { x: 3200, y: 0 }, thickness: 150, height: 2500 },
    { id: 'w2', start: { x: 3200, y: 0 }, end: { x: 3200, y: 1800 }, thickness: 150, height: 2500 },
  ],
  openings: [
    {
      id: 'o1',
      wallId: 'w1',
      type: 'window',
      offset: 400,
      width: 1000,
      height: 1100,
      sillHeight: 950,
    },
  ],
  equipment: [],
  pipes: [],
}

/** A phase-2 scene as stored (version 2: systems without line styles, no terminals). */
const v2Scene = {
  version: 2,
  units: 'mm',
  settings: {
    ...v1Scene.settings,
    systems: [
      { id: 'supply', name: 'Ogrevanje', color: '#aa0000' },
      { id: 'return', name: 'Povratek', color: '#1f77b4' },
      { id: 'gas', name: 'Plin', color: '#ffcc00' },
    ],
  },
  walls: v1Scene.walls,
  openings: v1Scene.openings,
  equipment: [
    {
      id: 'e1',
      tag: 'CYL-01',
      type: {
        id: 't1',
        name: 'Hranilnik',
        tagPrefix: 'CYL',
        shape: { kind: 'cylinder', diameter: 600, height: 1600 },
        mounting: 'floor',
        ports: [
          {
            id: 'p1',
            name: 'Hladna voda',
            systemId: 'cold',
            position: { x: 0, y: -300, z: 200 },
            direction: '-y',
            size: 'G 3/4',
          },
        ],
      },
      position: { x: 1000, y: 400 },
      elevation: 0,
      rotation: 180,
    },
  ],
  pipes: [],
}

const routingDefaults = {
  routingGrid: INITIAL_SETTINGS.routingGrid,
  portStraight: INITIAL_SETTINGS.portStraight,
  pipeSpacing: INITIAL_SETTINGS.pipeSpacing,
}

describe('migrateScene v1 -> current', () => {
  it('reaches the current version with the initial systems and routing settings', () => {
    const migrated = migrateScene(v1Scene) as { version: number; settings: object }
    expect(migrated.version).toBe(SCENE_VERSION)
    expect(migrated.settings).toEqual({
      ...v1Scene.settings,
      systems: INITIAL_SETTINGS.systems,
      ...routingDefaults,
    })
  })

  it('keeps walls and openings unchanged and adds empty terminals', () => {
    const migrated = migrateScene(v1Scene) as typeof v1Scene & { terminals: unknown }
    expect(migrated.walls).toEqual(v1Scene.walls)
    expect(migrated.openings).toEqual(v1Scene.openings)
    expect(migrated.terminals).toEqual([])
  })

  it('does not mutate the stored object', () => {
    const before = JSON.stringify(v1Scene)
    migrateScene(v1Scene)
    expect(JSON.stringify(v1Scene)).toBe(before)
  })

  it('gives a phase-0 scene without settings the initial settings', () => {
    const phase0 = { version: 1, units: 'mm', walls: [], openings: [], equipment: [], pipes: [] }
    expect((migrateScene(phase0) as { settings: unknown }).settings).toEqual(INITIAL_SETTINGS)
  })

  it('leaves current-version scenes and unknown values alone', () => {
    const current = { version: SCENE_VERSION, anything: true }
    expect(migrateScene(current)).toBe(current)
    expect(migrateScene(null)).toBeNull()
    expect(migrateScene('x')).toBe('x')
    const future = { version: 99 }
    expect(migrateScene(future)).toBe(future)
  })
})

describe('migrateScene v2 -> v3', () => {
  it('adds line styles, keeping names and colours the user edited', () => {
    const migrated = migrateScene(clone(v2Scene)) as { settings: { systems: unknown } }
    // Drain (v9 -> v10) and refrigerant systems (v10 -> v11) are appended (tested below).
    expect(
      (migrated.settings.systems as { id: string }[]).filter((x) => !ADDED.includes(x.id)),
    ).toEqual([
      {
        id: 'supply',
        name: 'Ogrevanje',
        color: '#aa0000',
        lineStyle: 'solid',
        insulationThickness: 0,
      },
      {
        id: 'return',
        name: 'Povratek',
        color: '#1f77b4',
        lineStyle: 'dashed',
        insulationThickness: 0,
      },
      { id: 'gas', name: 'Plin', color: '#ffcc00', lineStyle: 'solid', insulationThickness: 0 },
    ])
  })

  it('adds routing settings and terminals, and keeps placed equipment unchanged', () => {
    const migrated = migrateScene(clone(v2Scene)) as typeof v2Scene & {
      terminals: unknown
      settings: Record<string, unknown>
    }
    expect(migrated.version).toBe(SCENE_VERSION)
    expect(migrated.settings).toMatchObject(routingDefaults)
    expect(migrated.terminals).toEqual([])
    expect(migrated.equipment).toEqual(v2Scene.equipment)
  })
})

describe('parseScene on stored older scenes', () => {
  it('upgrades a v1 scene without losing data', () => {
    const result = parseScene(clone(v1Scene))
    if (!result.ok) throw new Error(result.error)
    expect(result.scene).toEqual({
      ...v1Scene,
      version: SCENE_VERSION,
      settings: { ...v1Scene.settings, systems: INITIAL_SETTINGS.systems, ...routingDefaults },
      terminals: [],
      obstacles: [],
      zones: [],
      rules: [],
    })
  })

  it('upgrades a v2 scene with equipment; ports keep having no outer diameter', () => {
    const result = parseScene(clone(v2Scene))
    if (!result.ok) throw new Error(result.error)
    expect(result.scene.equipment).toEqual(v2Scene.equipment)
    expect(result.scene.equipment[0]!.type.ports[0]!.outerDiameter).toBeUndefined()
    expect(result.scene.walls).toEqual(v2Scene.walls)
    expect(result.scene.openings).toEqual(v2Scene.openings)
  })
})

/** A phase-3 scene as stored (version 4): pipes with routes, a terminal, a model. */
const v4Scene = {
  version: 4,
  units: 'mm',
  settings: {
    ...v1Scene.settings,
    systems: [
      { id: 'supply', name: 'Dvižni vod', color: '#d62728', lineStyle: 'solid' },
      { id: 'cold', name: 'Hladna voda', color: '#2ca02c', lineStyle: 'solid' },
    ],
    routingGrid: 50,
    portStraight: 100,
    pipeSpacing: 40,
  },
  walls: v1Scene.walls,
  openings: v1Scene.openings,
  equipment: [
    {
      ...v2Scene.equipment[0]!,
      type: {
        ...v2Scene.equipment[0]!.type,
        ports: [{ ...v2Scene.equipment[0]!.type.ports[0]!, outerDiameter: 22 }],
        model: {
          path: 'library/viessmann/Vitocal-250-A_IDU-A.glb',
          fileName: 'Vitocal-250-A_IDU-A.glb',
          rotation: 0,
          bounds: { min: { x: -225, y: 0, z: -183 }, max: { x: 225, y: 932, z: 183 } },
        },
      },
    },
  ],
  terminals: [
    {
      id: 't1',
      tag: 'IZ-01',
      wallId: 'w1',
      offset: 2000,
      height: 300,
      systemId: 'cold',
      outerDiameter: 22,
    },
  ],
  pipes: [
    {
      id: 'p1',
      systemId: 'cold',
      from: { kind: 'terminal', terminalId: 't1' },
      to: { kind: 'port', equipmentId: 'e1', portId: 'p1' },
      outerDiameter: 22,
      route: [
        { x: 2000, y: 0, z: 300 },
        { x: 2000, y: 200, z: 300 },
        { x: 1000, y: 200, z: 300 },
      ],
      mode: 'manual',
    },
  ],
}

describe('migrateScene v3 -> v4', () => {
  it('only bumps the version (3D models are an optional new field)', () => {
    // A v3 scene has the same shape as a v4 one; both reach the same current scene.
    const fromV3 = migrateScene(clone({ ...v4Scene, version: 3 }))
    expect(fromV3).toEqual(migrateScene(clone(v4Scene)))
  })
})

describe('migrateScene v4 -> v5', () => {
  it('adds insulation 0 to every system and empty obstacles, zones and rules', () => {
    const v5 = migrateScene(clone(v4Scene)) as Record<string, unknown> & typeof v4Scene
    expect(v5.version).toBe(SCENE_VERSION)
    expect(v5.settings.systems.filter((x) => !ADDED.includes(x.id))).toEqual(
      v4Scene.settings.systems.map((s) => ({ ...s, insulationThickness: 0 })),
    )
    expect(v5).toMatchObject({ obstacles: [], zones: [], rules: [] })
  })

  it('loads a phase-3 project unchanged (walls, equipment, terminals, pipes, settings)', () => {
    const result = parseScene(clone(v4Scene))
    if (!result.ok) throw new Error(result.error)
    const { scene } = result
    expect(scene.version).toBe(SCENE_VERSION)
    expect(scene.walls).toEqual(v4Scene.walls)
    expect(scene.openings).toEqual(v4Scene.openings)
    expect(scene.equipment).toEqual(v4Scene.equipment)
    expect(scene.terminals).toEqual(v4Scene.terminals)
    expect(scene.pipes).toEqual(v4Scene.pipes)
    expect({ ...scene.settings, systems: undefined }).toEqual({
      ...v4Scene.settings,
      systems: undefined,
    })
  })
})

describe('migrateScene v5 -> v6', () => {
  it('only bumps the version (connection keys are optional new port fields)', () => {
    const v5 = { ...(migrateScene(clone(v4Scene)) as object), version: 5 }
    // v6 -> v7 changes nothing either, so the result is v5 with the current version.
    expect(migrateScene(clone(v5))).toEqual({ ...v5, version: SCENE_VERSION })
  })
})

describe('migrateScene v6 -> v7', () => {
  it('only bumps the version (the model anchor is an optional new field)', () => {
    const v6 = { ...(migrateScene(clone(v4Scene)) as object), version: 6 }
    expect((migrateScene(clone(v6)) as { version: number }).version).toBe(SCENE_VERSION)
  })
})

describe('migrateScene v7 -> v8', () => {
  it('only bumps the version (a port may have a flow without a key)', () => {
    const v7 = { ...(migrateScene(clone(v4Scene)) as object), version: 7 }
    expect((migrateScene(clone(v7)) as { version: number }).version).toBe(SCENE_VERSION)
  })
})

describe('migrateScene v8 -> v9', () => {
  it('only bumps the version (a type may be marked as outdoor equipment)', () => {
    const v8 = { ...(migrateScene(clone(v4Scene)) as object), version: 8 }
    expect((migrateScene(clone(v8)) as { version: number }).version).toBe(SCENE_VERSION)
  })
})

describe('migrateScene v9 -> v10', () => {
  it('adds the drain system once, keeping the systems the user has', () => {
    const v9 = migrateScene(clone(v4Scene)) as { settings: { systems: { id: string }[] } }
    const without = {
      ...v9,
      version: 9,
      settings: { ...v9.settings, systems: v9.settings.systems.filter((s) => s.id !== 'drain') },
    }
    const migrated = migrateScene(clone(without)) as typeof without
    expect(migrated.version).toBe(SCENE_VERSION)
    expect(migrated.settings.systems.map((s) => s.id)).toEqual([
      ...without.settings.systems.map((s) => s.id),
      'drain',
    ])
    const again = migrateScene({ ...clone(migrated), version: 9 }) as typeof without
    expect(again.settings.systems.filter((s) => s.id === 'drain')).toHaveLength(1)
  })
})

describe('migrateScene v10 -> v11', () => {
  it('adds the refrigerant systems once, keeping the systems the user has', () => {
    const current = migrateScene(clone(v4Scene)) as { settings: { systems: { id: string }[] } }
    const ids = REFRIGERANT_SYSTEMS.map((s) => s.id)
    const without = {
      ...current,
      version: 10,
      settings: {
        ...current.settings,
        systems: current.settings.systems.filter((s) => !ids.includes(s.id)),
      },
    }
    const migrated = migrateScene(clone(without)) as typeof without
    expect(migrated.version).toBe(11)
    expect(migrated.settings.systems.map((s) => s.id)).toEqual([
      ...without.settings.systems.map((s) => s.id),
      ...ids,
    ])
    const again = migrateScene({ ...clone(migrated), version: 10 }) as typeof without
    expect(again.settings.systems.map((s) => s.id)).toEqual(
      migrated.settings.systems.map((s) => s.id),
    )
  })
})
