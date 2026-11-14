import type { EquipmentModel } from '../core/scene'
import { DRACO_DECODER_PATH } from '../lib/draco'

/**
 * Reads a glTF binary in the browser and returns its extents in millimetres (model axes,
 * rounded outwards). three.js is loaded only when a file is chosen.
 */
export async function measureGlb(file: File): Promise<EquipmentModel['bounds']> {
  const [{ GLTFLoader }, { DRACOLoader }, { Box3 }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/loaders/DRACOLoader.js'),
    import('three'),
  ])
  const buffer = await file.arrayBuffer()
  const draco = new DRACOLoader().setDecoderPath(DRACO_DECODER_PATH)
  let box: InstanceType<typeof Box3>
  try {
    const gltf = await new GLTFLoader().setDRACOLoader(draco).parseAsync(buffer, '')
    box = new Box3().setFromObject(gltf.scene)
  } finally {
    draco.dispose()
  }
  if (box.isEmpty()) throw new Error('Model nima geometrije.')
  const mm = (v: number, round: (x: number) => number) => round(v * 1000) + 0
  return {
    min: {
      x: mm(box.min.x, Math.floor),
      y: mm(box.min.y, Math.floor),
      z: mm(box.min.z, Math.floor),
    },
    max: { x: mm(box.max.x, Math.ceil), y: mm(box.max.y, Math.ceil), z: mm(box.max.z, Math.ceil) },
  }
}
