import type { Mounting, PortFlow } from '../core/scene'

/**
 * Role of a port in a template: name, system, flow and how it pairs. No position, direction
 * or diameter: those come from the manufacturer's documentation.
 */
export interface TemplatePort {
  id: string
  name: string
  systemId: string
  flow?: PortFlow
  connectionKey?: string
  network?: boolean
}

/**
 * Starting points for a new equipment type. A template fixes the shape, the tag prefix, the
 * mounting, whether the item stands outdoors and the roles of its usual ports (so automatic
 * planning knows what goes where). Every dimension, port position and clearance is entered
 * by the user from the manufacturer's documentation.
 *
 * The connection keys are the application's proposal for a usual plant room of a Slovenian
 * house (heat pump or boiler, DHW cylinder, buffer, heating circuits); they are exact text
 * and can be changed in the form.
 */
export interface EquipmentTemplate {
  key: string
  label: string
  shapeKind: 'box' | 'cylinder'
  tagPrefix: string
  mounting: Mounting
  outdoor?: boolean
  ports?: TemplatePort[]
}

const supplyOut = (id: string, name: string, connectionKey?: string): TemplatePort => ({
  id,
  name,
  systemId: 'supply',
  flow: 'out',
  ...(connectionKey ? { connectionKey } : {}),
})
const supplyIn = (id: string, name: string, connectionKey?: string): TemplatePort => ({
  id,
  name,
  systemId: 'supply',
  flow: 'in',
  ...(connectionKey ? { connectionKey } : {}),
})
const returnOut = (id: string, name: string, connectionKey?: string): TemplatePort => ({
  id,
  name,
  systemId: 'return',
  flow: 'out',
  ...(connectionKey ? { connectionKey } : {}),
})
const returnIn = (id: string, name: string, connectionKey?: string): TemplatePort => ({
  id,
  name,
  systemId: 'return',
  flow: 'in',
  ...(connectionKey ? { connectionKey } : {}),
})

export const EQUIPMENT_TEMPLATES: readonly EquipmentTemplate[] = [
  {
    key: 'outdoor',
    label: 'Zunanja enota TČ',
    shapeKind: 'box',
    tagPrefix: 'HP',
    mounting: 'floor',
    outdoor: true,
    ports: [
      supplyOut('VL', 'ogrevalna voda v notranjo enoto', 'hp-primary-flow'),
      returnIn('RL', 'ogrevalna voda iz notranje enote', 'hp-primary-return'),
    ],
  },
  {
    key: 'indoor',
    label: 'Notranja enota TČ',
    shapeKind: 'box',
    tagPrefix: 'IDU',
    mounting: 'wall',
    ports: [
      supplyIn('HP-VL', 'ogrevalna voda iz zunanje enote', 'hp-primary-flow'),
      returnOut('HP-RL', 'ogrevalna voda v zunanjo enoto', 'hp-primary-return'),
      supplyOut('VL', 'dvižni vod ogrevanja'),
      returnIn('RL', 'povratek ogrevanja'),
      supplyOut('STV-VL', 'dvižni vod hranilnik STV', 'dhw-coil-flow'),
      returnIn('STV-RL', 'povratek hranilnik STV', 'dhw-coil-return'),
    ],
  },
  {
    key: 'boiler',
    label: 'Kotel (plin, olje)',
    shapeKind: 'box',
    tagPrefix: 'K',
    mounting: 'wall',
    ports: [
      supplyOut('VL', 'dvižni vod ogrevanja'),
      returnIn('RL', 'povratek ogrevanja'),
      supplyOut('STV-VL', 'dvižni vod hranilnik STV', 'dhw-coil-flow'),
      returnIn('STV-RL', 'povratek hranilnik STV', 'dhw-coil-return'),
    ],
  },
  {
    key: 'biomass',
    label: 'Kotel na biomaso (polena, pelete)',
    shapeKind: 'box',
    tagPrefix: 'K',
    mounting: 'floor',
    ports: [supplyOut('VL', 'dvižni vod'), returnIn('RL', 'povratek')],
  },
  {
    key: 'cylinder',
    label: 'Hranilnik STV',
    shapeKind: 'cylinder',
    tagPrefix: 'CYL',
    mounting: 'floor',
    ports: [
      supplyIn('VWE', 'dvižni vod ogrevalne vode (tuljava)', 'dhw-coil-flow'),
      returnOut('RWE', 'povratek ogrevalne vode (tuljava)', 'dhw-coil-return'),
      {
        id: 'EK',
        name: 'hladna voda',
        systemId: 'cold',
        flow: 'in',
        connectionKey: 'dhw-cylinder-cold-inlet',
      },
      {
        id: 'AB',
        name: 'topla voda',
        systemId: 'dhw',
        flow: 'out',
        connectionKey: 'dhw-cylinder-hot-outlet',
      },
      {
        id: 'EZ',
        name: 'cirkulacija',
        systemId: 'dhw',
        flow: 'in',
        connectionKey: 'dhw-cylinder-circulation',
      },
    ],
  },
  {
    key: 'buffer',
    label: 'Hranilnik ogrevalne vode (zalogovnik)',
    shapeKind: 'cylinder',
    tagPrefix: 'BUF',
    mounting: 'floor',
    ports: [
      supplyIn('VL-in', 'dvižni vod iz generatorja'),
      returnOut('RL-out', 'povratek v generator'),
      supplyOut('VL-out', 'dvižni vod k porabnikom'),
      returnIn('RL-in', 'povratek od porabnikov'),
    ],
  },
  {
    key: 'expansion',
    label: 'Raztezna posoda (ogrevanje)',
    shapeKind: 'cylinder',
    tagPrefix: 'EV',
    mounting: 'wall',
    ports: [{ id: 'A', name: 'priključek', systemId: 'return' }],
  },
  {
    key: 'expansion-dhw',
    label: 'Raztezna posoda (pitna voda)',
    shapeKind: 'cylinder',
    tagPrefix: 'EV',
    mounting: 'wall',
    ports: [{ id: 'A', name: 'priključek', systemId: 'cold' }],
  },
  {
    key: 'manifold',
    label: 'Razdelilnik in zbiralnik ogrevalnih krogov',
    shapeKind: 'box',
    tagPrefix: 'MF',
    mounting: 'wall',
    ports: [
      supplyIn('VL', 'dovod iz generatorja'),
      returnOut('RL', 'povratek v generator'),
      supplyOut('K1-VL', 'krog 1 dvižni vod'),
      returnIn('K1-RL', 'krog 1 povratek'),
      supplyOut('K2-VL', 'krog 2 dvižni vod'),
      returnIn('K2-RL', 'krog 2 povratek'),
    ],
  },
  {
    key: 'pump-group',
    label: 'Črpalna skupina ogrevalnega kroga',
    shapeKind: 'box',
    tagPrefix: 'CS',
    mounting: 'wall',
    ports: [
      supplyIn('VL-in', 'dvižni vod vstop'),
      supplyOut('VL-out', 'dvižni vod izstop'),
      returnIn('RL-in', 'povratek vstop'),
      returnOut('RL-out', 'povratek izstop'),
    ],
  },
  {
    key: 'floor-heating',
    label: 'Razdelilnik talnega ogrevanja',
    shapeKind: 'box',
    tagPrefix: 'TO',
    mounting: 'wall',
    ports: [supplyIn('VL', 'dvižni vod'), returnOut('RL', 'povratek')],
  },
  {
    key: 'radiator',
    label: 'Radiator',
    shapeKind: 'box',
    tagPrefix: 'RAD',
    mounting: 'wall',
    ports: [supplyIn('VL', 'dvižni vod'), returnOut('RL', 'povratek')],
  },
  {
    key: 'dirt-separator',
    label: 'Izločevalnik nečistoč in magnetita',
    shapeKind: 'box',
    tagPrefix: 'IZL',
    mounting: 'wall',
    ports: [returnIn('in', 'vstop'), returnOut('out', 'izstop')],
  },
  {
    key: 'softener',
    label: 'Mehčalna naprava',
    shapeKind: 'box',
    tagPrefix: 'MEH',
    mounting: 'floor',
    ports: [
      { id: 'in', name: 'vstop', systemId: 'cold', flow: 'in' },
      { id: 'out', name: 'izstop', systemId: 'cold', flow: 'out' },
    ],
  },
  {
    // One stream split in two (e.g. the flow to a radiator branching off the main line).
    // System and diameters are chosen by the user for the line it sits in.
    key: 'tee-split',
    label: 'T-kos (razcep)',
    shapeKind: 'box',
    tagPrefix: 'T',
    mounting: 'wall',
    ports: [
      supplyIn('in', 'vstop'),
      supplyOut('out', 'izstop (naprej)'),
      supplyOut('branch', 'odcep'),
    ],
  },
  {
    // Two streams joined (e.g. a radiator return into the main return).
    key: 'tee-join',
    label: 'T-kos (zbiranje)',
    shapeKind: 'box',
    tagPrefix: 'T',
    mounting: 'wall',
    ports: [returnIn('in', 'vstop'), returnIn('branch', 'priključek'), returnOut('out', 'izstop')],
  },
  {
    key: 'generic',
    label: 'Splošna naprava',
    shapeKind: 'box',
    tagPrefix: 'EQ',
    mounting: 'floor',
  },
]
