import type { PublicProduct } from './product'

/*
 * Samsung. Simplified models (files/tools/samsung_models.py, files/3dmodels/samsung/).
 *
 * Source: Samsung service manual AR09TXFCAWKNEU (also AR12TXFCAWK/EU), 2-2 Product
 * Specifications, row AR12TXFCAWK/EU: indoor unit 820 x 299 x 215 mm (W x H x D), outdoor
 * unit 660 x 475 x 242 mm, liquid / gas valve 6.35 / 9.52 mm (outer diameters rounded to
 * whole mm as the scene requires). Connection positions are NOT in that document: they are
 * estimates (the type name says "mere približne"); service clearances are not entered.
 * The refrigerant lines leave the indoor unit at the back, straight into the wall behind it
 * (the usual installation: through the wall, then along its outside to the outdoor unit).
 * On both units the liquid line sits above the gas line, and the outdoor unit's valves are
 * at the back (towards the wall), so the two lines run together as one bundle.
 * Drain hose outer diameter 20 mm was given by the user (the documentation has none).
 *
 * Connection keys are the application's proposal for one split system, in the cooling
 * direction: liquid line outdoor unit (out) -> indoor unit (in), gas line indoor unit (out)
 * -> outdoor unit (in). The condensate drain always goes to the network (wall terminal).
 */
export const SAMSUNG: readonly PublicProduct[] = [
  {
    manufacturer: 'Samsung',
    simplified: true,
    type: {
      id: 'samsung-wind-free-comfort-ar12txfcawkneu',
      name: 'Wind-Free Comfort 3,5 kW notranja enota AR12TXFCAWKNEU (poenostavljen model, položaji priključkov približni)',
      tagPrefix: 'AC',
      shape: { kind: 'box', width: 820, depth: 215, height: 299 },
      mounting: 'wall',
      ports: [
        {
          id: 'liquid',
          name: 'kapljevinski vod (1/4")',
          systemId: 'refrigerant-liquid',
          position: { x: 330, y: 107, z: 105 },
          direction: '+y',
          size: '6,35 mm (1/4")',
          outerDiameter: 6,
          connectionKey: 'samsung-ar12txfcawk-liquid',
          flow: 'in',
        },
        {
          id: 'gas',
          name: 'plinski vod (3/8")',
          systemId: 'refrigerant-gas',
          position: { x: 330, y: 107, z: 45 },
          direction: '+y',
          size: '9,52 mm (3/8")',
          outerDiameter: 10,
          connectionKey: 'samsung-ar12txfcawk-gas',
          flow: 'out',
        },
        {
          id: 'drain',
          name: 'odvod kondenza',
          systemId: 'drain',
          position: { x: 380, y: 50, z: 0 },
          direction: '-z',
          size: 'cev kondenza 20 mm',
          outerDiameter: 20,
          flow: 'out',
          network: true,
        },
      ],
      model: {
        path: 'library/samsung/Samsung-Wind-Free-Comfort-AR12TXFCAWKNEU.glb',
        fileName: 'Samsung-Wind-Free-Comfort-AR12TXFCAWKNEU.glb',
        rotation: 0,
        bounds: { min: { x: -410, y: 0, z: -108 }, max: { x: 410, y: 299, z: 108 } },
      },
    },
  },
  {
    manufacturer: 'Samsung',
    simplified: true,
    type: {
      id: 'samsung-wind-free-comfort-ar12txfcawkxeu',
      name: 'Wind-Free Comfort 3,5 kW zunanja enota AR12TXFCAWKXEU (poenostavljen model, položaji priključkov približni)',
      tagPrefix: 'ACO',
      shape: { kind: 'box', width: 660, depth: 242, height: 475 },
      mounting: 'floor',
      outdoor: true,
      ports: [
        {
          id: 'liquid',
          name: 'kapljevinski ventil (1/4")',
          systemId: 'refrigerant-liquid',
          position: { x: 330, y: 61, z: 120 },
          direction: '+x',
          size: '6,35 mm (1/4")',
          outerDiameter: 6,
          connectionKey: 'samsung-ar12txfcawk-liquid',
          flow: 'out',
        },
        {
          id: 'gas',
          name: 'plinski ventil (3/8")',
          systemId: 'refrigerant-gas',
          position: { x: 330, y: 61, z: 60 },
          direction: '+x',
          size: '9,52 mm (3/8")',
          outerDiameter: 10,
          connectionKey: 'samsung-ar12txfcawk-gas',
          flow: 'in',
        },
      ],
      model: {
        path: 'library/samsung/Samsung-Wind-Free-Comfort-AR12TXFCAWKXEU.glb',
        fileName: 'Samsung-Wind-Free-Comfort-AR12TXFCAWKXEU.glb',
        rotation: 0,
        bounds: { min: { x: -331, y: 0, z: -121 }, max: { x: 331, y: 475, z: 121 } },
      },
    },
  },
]
