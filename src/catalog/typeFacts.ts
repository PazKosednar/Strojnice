import type { EquipmentType, Port, PortDirection, SystemDef } from '../core/scene'

/** Facts of an equipment type as text for the catalogue cards and the technical sheet. */

export function shapeText(type: EquipmentType): string {
  return type.shape.kind === 'box' ? 'kvader' : 'valj'
}

/** "600 × 400 × 1200 mm" (w × d × h) or "⌀ 376 × 468 mm". */
export function dimensionsText(type: EquipmentType): string {
  const { shape } = type
  return shape.kind === 'box'
    ? `${shape.width} × ${shape.depth} × ${shape.height} mm`
    : `⌀ ${shape.diameter} × ${shape.height} mm`
}

export function mountingText(type: EquipmentType): string {
  const mounting = type.mounting === 'wall' ? 'stenska' : 'talna'
  return type.outdoor ? `${mounting}, zunanja` : mounting
}

const DIRECTIONS: Record<PortDirection, string> = {
  '+x': 'desno (+x)',
  '-x': 'levo (−x)',
  '+y': 'nazaj (+y)',
  '-y': 'naprej (−y)',
  '+z': 'gor (+z)',
  '-z': 'dol (−z)',
}

export function directionText(direction: PortDirection): string {
  return DIRECTIONS[direction]
}

export interface PortRow {
  id: string
  name: string
  /** System name, or a note that the project has no such system. */
  system: string
  /** Colour of the system, null when the project does not know it. */
  color: string | null
  size: string
  diameter: string
  direction: string
  position: string
  connectionKey: string
  /** "izstop" / "vstop" and "na omrežje", or empty. */
  flow: string
  /** A pipe can be connected only with an outer diameter and a known system. */
  connectable: boolean
}

export function portRow(port: Port, systems: readonly SystemDef[]): PortRow {
  const system = systems.find((s) => s.id === port.systemId)
  const { x, y, z } = port.position
  return {
    id: port.id,
    name: port.name,
    system: system ? system.name : `ni v projektu (${port.systemId})`,
    color: system ? system.color : null,
    size: port.size || '—',
    diameter: port.outerDiameter ? `${port.outerDiameter} mm` : 'ni vnesen',
    direction: directionText(port.direction),
    position: `${x} / ${y} / ${z}`,
    connectionKey: port.connectionKey
      ? `${port.connectionKey} (${port.flow === 'out' ? 'ven' : 'noter'})`
      : '',
    flow: [
      port.flow === 'out' ? 'izstop' : port.flow === 'in' ? 'vstop' : '',
      port.network ? 'na omrežje' : '',
    ]
      .filter(Boolean)
      .join(', '),
    connectable: Boolean(port.outerDiameter) && Boolean(system),
  }
}

/** Service clearances as "spredaj 600, zgoraj 300 mm", or null when none are entered. */
export function clearancesText(type: EquipmentType): string | null {
  const c = type.clearances
  if (!c) return null
  const parts = (
    [
      ['spredaj', c.front],
      ['zadaj', c.back],
      ['levo', c.left],
      ['desno', c.right],
      ['zgoraj', c.top],
    ] as const
  )
    .filter(([, value]) => value > 0)
    .map(([label, value]) => `${label} ${value}`)
  return parts.length ? `${parts.join(', ')} mm` : null
}

/** Case-insensitive search over name, manufacturer, tag prefix and id. */
export function matchesQuery(
  query: string,
  type: EquipmentType,
  manufacturer: string = '',
): boolean {
  const words = query.toLocaleLowerCase('sl').split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const text = [type.name, manufacturer, type.tagPrefix, type.id].join(' ').toLocaleLowerCase('sl')
  return words.every((word) => text.includes(word))
}

/** "1 priključek", "2 priključka", "3 priključki", "5 priključkov" (Slovenian number forms). */
export function portCountText(count: number): string {
  const n = count % 100
  const word =
    n === 1
      ? 'priključek'
      : n === 2
        ? 'priključka'
        : n === 3 || n === 4
          ? 'priključki'
          : 'priključkov'
  return `${count} ${word}`
}
