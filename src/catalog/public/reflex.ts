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
  {
    manufacturer: 'Reflex',
    type: {
      id: 'reflex-refix-dd-25-7380400',
      // Art. 7380400: pretočna raztezna posoda za pitno vodo, 10/4 bar, G 3/4, 18,7 l.
      name: 'Reflex Refix DD 25 (7380400)',
      tagPrefix: 'EV',
      // Diameter from the product description (280 mm); height from the model.
      shape: { kind: 'cylinder', diameter: 280, height: 531 },
      mounting: 'wall',
      ports: [
        {
          id: 'A',
          name: 'A – hladna pitna voda (pretočno)',
          systemId: 'cold',
          position: { x: 0, y: 0, z: 0 },
          direction: '-z',
          size: 'G 3/4"',
        },
      ],
      model: {
        path: 'library/reflex/Reflex-Refix-DD-25.glb',
        fileName: 'Reflex-Refix-DD-25.glb',
        rotation: 0,
        bounds: {
          min: { x: -97, y: -1, z: -94 },
          max: { x: 184, y: 530, z: 188 },
        },
        // Vessel axis (note: model X 43.9 / Y -46.4 mm), not the centre of the bounds.
        anchor: { x: 43.9, z: 46.4 },
      },
    },
  },
  {
    manufacturer: 'Reflex',
    type: {
      id: 'reflex-fillset-compact-twist-6811805',
      // Art. 6811805: polnilna skupina iz vodovodnega omrežja.
      name: 'Reflex Fillset Compact Twist (6811805)',
      tagPrefix: 'FS',
      // Dimensions from the model (the description gives none).
      shape: { kind: 'box', width: 175, depth: 118, height: 156 },
      mounting: 'wall',
      // Which of A and B is the inlet is not confirmed (systems as given by the user).
      ports: [
        {
          id: 'A',
          name: 'A – priključek (vstop/izstop nepotrjen)',
          systemId: 'cold',
          position: { x: -87, y: 43, z: 111 },
          direction: '-x',
          size: 'R 1/2"',
        },
        {
          id: 'B',
          name: 'B – priključek (vstop/izstop nepotrjen)',
          systemId: 'supply',
          position: { x: 87, y: 43, z: 111 },
          direction: '+x',
          size: 'R 1/2"',
        },
      ],
      model: {
        path: 'library/reflex/Reflex-Fillset-Compact-Twist.glb',
        fileName: 'Reflex-Fillset-Compact-Twist.glb',
        rotation: 0,
        bounds: {
          min: { x: 43, y: -111, z: 30 },
          max: { x: 218, y: 45, z: 148 },
        },
        // Centre of the bounds as measured in the note (model X 130.6 / Y -89.4 mm).
        anchor: { x: 130.6, z: 89.4 },
      },
    },
  },
]
