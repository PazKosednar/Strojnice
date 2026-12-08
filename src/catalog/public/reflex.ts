import type { PublicProduct } from './product'

/**
 * Reflex BIM Library (files/3dmodels/reflex-za-prenos.json). The manufacturer files are
 * Draco-compressed and Z up; public/library/reflex/ holds them turned Y up with
 * scripts/glb-z-up.mjs (geometry unchanged).
 *
 * Ports and anchors are read from the model geometry (project note katalog/reflex-modeli.md),
 * copied exactly as given. The note uses the manufacturer's Z-up axes: its model X is our
 * model x, its model Y is our model -z. Outer diameters are left empty (they depend on the
 * pipe material).
 */
export const REFLEX: PublicProduct[] = [
  {
    manufacturer: 'Reflex',
    type: {
      id: 'reflex-n-35-7208501',
      // Art. 7208501: raztezna posoda za ogrevanje, 4/1,5 bar, R 3/4, uporabni volumen 31,5 l.
      name: 'Reflex N 35 (7208501)',
      tagPrefix: 'EV',
      // Diameter from the product description (376 mm); height from the model.
      shape: { kind: 'cylinder', diameter: 376, height: 468 },
      // Reflex Langtext: "vertical from 35 litres" -> an upright vessel on the floor.
      mounting: 'floor',
      ports: [
        {
          id: 'A',
          name: 'A – ogrevalna voda',
          systemId: 'return',
          position: { x: 202, y: 0, z: 130 },
          direction: '+x',
          size: 'R 3/4"',
        },
      ],
      model: {
        path: 'library/reflex/Reflex-N-35.glb',
        fileName: 'Reflex-N-35.glb',
        rotation: 0,
        bounds: {
          min: { x: -145, y: -1, z: -142 },
          max: { x: 246, y: 467, z: 235 },
        },
        // Vessel axis (note: model X 43.9 / Y -46.4 mm), not the centre of the bounds.
        anchor: { x: 43.9, z: 46.4 },
      },
    },
  },
]
