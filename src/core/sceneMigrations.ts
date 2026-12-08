import { DRAIN_SYSTEM, initialSettings, REFRIGERANT_SYSTEMS, SCENE_VERSION } from './scene'

type Obj = Record<string, unknown>

const isObj = (value: unknown): value is Obj =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * v1 -> v2 (phase 2): settings gain the list of systems. Walls, openings and all other
 * settings are kept as they are. Phase-0 scenes without settings get the initial settings.
 */
function v1ToV2(scene: Obj): Obj {
  // Version 2 had systems without line styles; v2ToV3 adds them.
  const systems = initialSettings().systems.map(({ id, name, color }) => ({ id, name, color }))
  const initial = initialSettings()
  const settings = isObj(scene.settings)
    ? { ...scene.settings, systems }
    : {
        wallThickness: initial.wallThickness,
        wallHeight: initial.wallHeight,
        door: initial.door,
        window: initial.window,
        gridSize: initial.gridSize,
        systems,
      }
  return { ...scene, version: 2, settings }
}

/** Line styles of the four initial systems (v2 systems had none). */
/** Line style of every initial system (a phase-0 scene gets all of them in v1 -> v2). */
const INITIAL_LINE_STYLES: Record<string, string> = Object.fromEntries(
  initialSettings().systems.map((system) => [system.id, system.lineStyle]),
)

/**
 * v2 -> v3 (phase 3): systems gain a line style, settings gain the routing values, the
 * scene gains wall terminals. Everything else (pipes were always empty) is kept.
 */
function v2ToV3(scene: Obj): Obj {
  const initial = initialSettings()
  const settings = isObj(scene.settings) ? scene.settings : {}
  const systems = Array.isArray(settings.systems)
    ? settings.systems.map((system: unknown) =>
        isObj(system)
          ? {
              ...system,
              lineStyle:
                (typeof system.id === 'string' && INITIAL_LINE_STYLES[system.id]) || 'solid',
            }
          : system,
      )
    : settings.systems
  return {
    ...scene,
    version: 3,
    settings: {
      ...settings,
      systems,
      routingGrid: initial.routingGrid,
      portStraight: initial.portStraight,
      pipeSpacing: initial.pipeSpacing,
    },
    terminals: [],
  }
}

/**
 * v3 -> v4: equipment types may carry an optional 3D model. Nothing to convert; only the
 * version changes, so every change of the stored shape stays visible in the version.
 */
function v3ToV4(scene: Obj): Obj {
  return { ...scene, version: 4 }
}

/**
 * v4 -> v5 (phase 3b): systems gain an insulation thickness (0 = none, as before), the
 * scene gains obstacles, zones and project rules (all empty). Nothing else changes.
 */
function v4ToV5(scene: Obj): Obj {
  const settings = isObj(scene.settings) ? scene.settings : {}
  const systems = Array.isArray(settings.systems)
    ? settings.systems.map((system: unknown) =>
        isObj(system) ? { ...system, insulationThickness: 0 } : system,
      )
    : settings.systems
  return {
    ...scene,
    version: 5,
    settings: { ...settings, systems },
    obstacles: [],
    zones: [],
    rules: [],
  }
}

/**
 * v5 -> v6 (phase 3b, part B): ports may carry an optional connection key and flow. Nothing
 * to convert; only the version changes.
 */
function v5ToV6(scene: Obj): Obj {
  return { ...scene, version: 6 }
}

/**
 * v6 -> v7: an equipment model may carry an optional anchor (the point placed at the centre
 * of the footprint). Nothing to convert; only the version changes.
 */
function v6ToV7(scene: Obj): Obj {
  return { ...scene, version: 7 }
}

/**
 * v7 -> v8: a port may have a flow without a connection key. Nothing to convert; only the
 * version changes.
 */
function v7ToV8(scene: Obj): Obj {
  return { ...scene, version: 8 }
}

/**
 * v8 -> v9: an equipment type may be marked as outdoor equipment. Nothing to convert; only
 * the version changes.
 */
function v8ToV9(scene: Obj): Obj {
  return { ...scene, version: 9 }
}

/**
 * v9 -> v10: projects gain the drain system (when they have no system with its id); an
 * equipment type may carry a mounting height.
 */
function v9ToV10(scene: Obj): Obj {
  const settings = isObj(scene.settings) ? scene.settings : null
  if (!settings || !Array.isArray(settings.systems)) return { ...scene, version: 10 }
  const has = settings.systems.some((s: unknown) => isObj(s) && s.id === DRAIN_SYSTEM.id)
  const systems = has ? settings.systems : [...settings.systems, { ...DRAIN_SYSTEM }]
  return { ...scene, version: 10, settings: { ...settings, systems } }
}

/**
 * v10 -> v11: projects gain the refrigerant systems (liquid and gas line of a split air
 * conditioner), each only when they have no system with its id.
 */
function v10ToV11(scene: Obj): Obj {
  const settings = isObj(scene.settings) ? scene.settings : null
  if (!settings || !Array.isArray(settings.systems)) return { ...scene, version: 11 }
  const systems: unknown[] = [...settings.systems]
  for (const system of REFRIGERANT_SYSTEMS) {
    if (!systems.some((s) => isObj(s) && s.id === system.id)) systems.push({ ...system })
  }
  return { ...scene, version: 11, settings: { ...settings, systems } }
}

const MIGRATIONS: Record<number, (scene: Obj) => Obj> = {
  1: v1ToV2,
  2: v2ToV3,
  3: v3ToV4,
  4: v4ToV5,
  5: v5ToV6,
  6: v6ToV7,
  7: v7ToV8,
  8: v8ToV9,
  9: v9ToV10,
  10: v10ToV11,
}

/**
 * Upgrades stored scene JSON of an older version to the current version, step by step.
 * Values it does not understand are returned unchanged for the validator to reject.
 */
export function migrateScene(json: unknown): unknown {
  let scene = json
  while (isObj(scene) && typeof scene.version === 'number' && scene.version < SCENE_VERSION) {
    const step = MIGRATIONS[scene.version]
    if (!step) return scene
    scene = step(scene)
  }
  return scene
}
