import type { PublicProduct } from './product'

export const GENERIC = 'Generično'

/**
 * System for a port without one (the drain of the safety group): no project has it, so the
 * port is drawn grey with a warning and cannot be connected.
 */
export const UNASSIGNED = 'nedoloceno'

/**
 * Simplified models (files/3dmodels/generic/*.ports.json): dimensions are approximate. Ports
 * (id, name, position, direction) are copied exactly from the port files. Sizes and systems
 * were given by the user from the data sheets named in each source comment (Resideo,
 * Caleffi, Grundfos). Outer diameters are left empty (they depend on the pipe material).
 * The drain of the safety group keeps UNASSIGNED: there is no drain system yet, so it stays
 * unconnectable.
 *
 * Flows follow the port names. Connection keys and network ports are the application's
 * proposal for a usual DHW plant room, so automatic planning knows what goes where:
 * cold water filter -> pressure reducer -> safety group -> cylinder H_EK; cylinder H_AB ->
 * hot inlet of the mixing valve; circulation pump -> cylinder H_EZ. Mixed water (to the taps)
 * and the circulation return (from the taps) always go to the network (wall terminal).
 */
export const GENERIC_PRODUCTS: PublicProduct[] = [
  {
    // Source: Resideo D06F, Product Specification Sheet EN0H-1002GE23 R0119 (3/4": L160, I90, H89, h58, D54)
    manufacturer: GENERIC,
    simplified: true,
    type: {
      id: 'generic-reducirni-ventil-honeywell-d06f-3-4',
      name: 'Reducirni ventil Honeywell D06F 3/4" (poenostavljen model, mere približne)',
      tagPrefix: 'PRV',
      // size_mm_w_d_h of the port file.
      shape: { kind: 'box', width: 160, depth: 54, height: 147 },
      mounting: 'wall',
      ports: [
        {
          id: 'in',
          name: 'vstop',
          systemId: 'cold',
          position: { x: -80, y: 0, z: 58 },
          direction: '-x',
          size: '3/4"',
          flow: 'in',
          connectionKey: 'cold-water-filtered',
        },
        {
          id: 'out',
          name: 'izstop',
          systemId: 'cold',
          position: { x: 80, y: 0, z: 58 },
          direction: '+x',
          size: '3/4"',
          flow: 'out',
          connectionKey: 'cold-water-reduced',
        },
      ],
      model: {
        path: 'library/generic/Generic-Reducirni-ventil-Honeywell-D06F-3-4.glb',
        fileName: 'Generic-Reducirni-ventil-Honeywell-D06F-3-4.glb',
        rotation: 0,
        bounds: {
          min: { x: -80, y: 0, z: -28 },
          max: { x: 80, y: 147, z: 28 },
        },
      },
    },
  },
  {
    // Source: Resideo FF06, Product Specification Sheet EN0H-1115GE23 R0420 (3/4": L158, I90, h180); head 60 mm and bowl Ø70 estimated
    manufacturer: GENERIC,
    simplified: true,
    type: {
      id: 'generic-filter-honeywell-ff06-3-4',
      name: 'Filter Honeywell FF06 3/4" (poenostavljen model, mere približne)',
      tagPrefix: 'FLT',
      // size_mm_w_d_h of the port file.
      shape: { kind: 'box', width: 158, depth: 70, height: 210 },
      mounting: 'wall',
      ports: [
        {
          id: 'in',
          name: 'vstop',
          systemId: 'cold',
          position: { x: -79, y: 0, z: 180 },
          direction: '-x',
          size: '3/4"',
          flow: 'in',
        },
        {
          id: 'out',
          name: 'izstop',
          systemId: 'cold',
          position: { x: 79, y: 0, z: 180 },
          direction: '+x',
          size: '3/4"',
          flow: 'out',
          connectionKey: 'cold-water-filtered',
        },
      ],
      model: {
        path: 'library/generic/Generic-Filter-Honeywell-FF06-3-4.glb',
        fileName: 'Generic-Filter-Honeywell-FF06-3-4.glb',
        rotation: 0,
        bounds: {
          min: { x: -80, y: 0, z: -36 },
          max: { x: 80, y: 210, z: 36 },
        },
      },
    },
  },
  {
    // Source: Caleffi 521, tehnični list 01050/26 EN (3/4": B71.5, C143, D156.5, E91, F65.5); razlaga črk in razporeditev priključkov nepotrjena
    manufacturer: GENERIC,
    simplified: true,
    type: {
      id: 'generic-mesalni-ventil-caleffi-521-3-4',
      name: 'Mešalni ventil Caleffi 521 3/4" (poenostavljen model, mere približne)',
      tagPrefix: 'MIX',
      // size_mm_w_d_h of the port file.
      shape: { kind: 'box', width: 143, depth: 92, height: 156 },
      mounting: 'wall',
      ports: [
        {
          id: 'hot',
          name: 'topla voda (vstop)',
          systemId: 'dhw',
          position: { x: -72, y: 22, z: 40 },
          direction: '-x',
          size: '3/4" M',
          flow: 'in',
          connectionKey: 'dhw-cylinder-hot-outlet',
        },
        {
          id: 'cold',
          name: 'hladna voda (vstop)',
          systemId: 'cold',
          position: { x: 72, y: 22, z: 40 },
          direction: '+x',
          size: '3/4" M',
          flow: 'in',
        },
        {
          id: 'mix',
          name: 'mešana voda (izstop)',
          systemId: 'dhw',
          position: { x: 0, y: 22, z: 156 },
          direction: '+z',
          size: '3/4" M',
          flow: 'out',
          network: true,
        },
      ],
      model: {
        path: 'library/generic/Generic-Mesalni-ventil-Caleffi-521-3-4.glb',
        fileName: 'Generic-Mesalni-ventil-Caleffi-521-3-4.glb',
        rotation: 0,
        bounds: {
          min: { x: -72, y: 0, z: -46 },
          max: { x: 72, y: 157, z: 46 },
        },
      },
    },
  },
  {
    // Source: Caleffi 5261, tehnični list 01019/23 EN (3/4": C29, D38, E98.5, F122); razlaga črk nepotrjena
    manufacturer: GENERIC,
    simplified: true,
    type: {
      id: 'generic-varnostna-skupina-caleffi-5261-3-4',
      name: 'Varnostna skupina Caleffi 5261 3/4" (poenostavljen model, mere približne)',
      tagPrefix: 'SG',
      // size_mm_w_d_h of the port file.
      shape: { kind: 'box', width: 98, depth: 69, height: 122 },
      mounting: 'wall',
      ports: [
        {
          id: 'in',
          name: 'hladna voda iz omrežja',
          systemId: 'cold',
          position: { x: -49, y: 16, z: 61 },
          direction: '-x',
          size: '3/4" M',
          flow: 'in',
          connectionKey: 'cold-water-reduced',
        },
        {
          id: 'out',
          name: 'do hranilnika STV',
          systemId: 'cold',
          position: { x: 49, y: 16, z: 61 },
          direction: '+x',
          size: '3/4" F',
          flow: 'out',
          connectionKey: 'dhw-cylinder-cold-inlet',
        },
        {
          id: 'drain',
          name: 'odtok v lijak (1")',
          systemId: UNASSIGNED,
          position: { x: 0, y: 16, z: 0 },
          direction: '-z',
          size: '1" M',
          flow: 'out',
        },
      ],
      model: {
        path: 'library/generic/Generic-Varnostna-skupina-Caleffi-5261-3-4.glb',
        fileName: 'Generic-Varnostna-skupina-Caleffi-5261-3-4.glb',
        rotation: 0,
        bounds: {
          min: { x: -50, y: 0, z: -35 },
          max: { x: 50, y: 123, z: 35 },
        },
      },
    },
  },
  {
    // Source: Grundfos COMFORT 15-14 BXA PM GB 99164488, list izdelka (L1 140 mm, G 1); ostale mere ocena iz nenaznačenih vrednosti risbe
    manufacturer: GENERIC,
    simplified: true,
    type: {
      id: 'generic-cirkulacijska-crpalka-grundfos-comfort-15-14',
      name: 'Cirkulacijska črpalka Grundfos Comfort 15-14 (poenostavljen model, mere približne)',
      tagPrefix: 'CP',
      // size_mm_w_d_h of the port file.
      shape: { kind: 'box', width: 140, depth: 80, height: 121 },
      mounting: 'wall',
      ports: [
        {
          id: 'in',
          name: 'vstop',
          systemId: 'dhw',
          position: { x: -70, y: 0, z: 17 },
          direction: '-x',
          size: 'G 1',
          flow: 'in',
          network: true,
        },
        {
          id: 'out',
          name: 'izstop',
          systemId: 'dhw',
          position: { x: 70, y: 0, z: 17 },
          direction: '+x',
          size: 'G 1',
          flow: 'out',
          connectionKey: 'dhw-cylinder-circulation',
        },
      ],
      model: {
        path: 'library/generic/Generic-Cirkulacijska-crpalka-Grundfos-Comfort-15-14.glb',
        fileName: 'Generic-Cirkulacijska-crpalka-Grundfos-Comfort-15-14.glb',
        rotation: 0,
        bounds: {
          min: { x: -71, y: 0, z: -40 },
          max: { x: 71, y: 121, z: 40 },
        },
      },
    },
  },
]
