// Prints the bounds (mm, model axes) of .glb files, for entries in the public catalogue:
//   node scripts/measure-model.mjs public/library/viessmann/Vitocal-250-A_IDU-A.glb
// Same measurement as the type form in the browser (src/catalog/measureModel.ts).
//
// Draco-compressed files (KHR_draco_mesh_compression) cannot be decoded here (the decoder
// needs a Web Worker). For them the bounds come from the min/max of the POSITION accessors
// (required by glTF) transformed by the node matrices; check them in the browser with
// "Prevzemi mere iz modela" in the type form.
import { readFileSync } from 'node:fs'
import { Box3, Matrix4, Quaternion, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

// GLTFLoader may touch these while parsing textures; geometry needs neither.
globalThis.self ??= globalThis
globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} })

const files = process.argv.slice(2)
if (files.length === 0) {
  console.error('Usage: node scripts/measure-model.mjs <file.glb> [...]')
  process.exit(1)
}

/** The JSON chunk of a glTF binary. */
function glbJson(bytes) {
  if (bytes.toString('latin1', 0, 4) !== 'glTF') throw new Error('Not a glTF binary')
  const length = bytes.readUInt32LE(12)
  return JSON.parse(bytes.toString('utf8', 20, 20 + length))
}

function nodeMatrix(node) {
  if (node.matrix) return new Matrix4().fromArray(node.matrix)
  return new Matrix4().compose(
    new Vector3(...(node.translation ?? [0, 0, 0])),
    new Quaternion(...(node.rotation ?? [0, 0, 0, 1])),
    new Vector3(...(node.scale ?? [1, 1, 1])),
  )
}

/** Bounds from the accessor min/max of every mesh primitive in the default scene (m). */
function accessorBounds(json) {
  const box = new Box3()
  const visit = (index, parent) => {
    const node = json.nodes[index]
    const world = parent.clone().multiply(nodeMatrix(node))
    for (const primitive of node.mesh === undefined ? [] : json.meshes[node.mesh].primitives) {
      const accessor = json.accessors[primitive.attributes.POSITION]
      if (!accessor.min || !accessor.max) throw new Error('POSITION accessor without min/max')
      box.union(
        new Box3(new Vector3(...accessor.min), new Vector3(...accessor.max)).applyMatrix4(world),
      )
    }
    for (const child of node.children ?? []) visit(child, world)
  }
  for (const root of json.scenes[json.scene ?? 0].nodes) visit(root, new Matrix4())
  return box
}

for (const file of files) {
  const bytes = readFileSync(file)
  const json = glbJson(bytes)
  const draco = (json.extensionsUsed ?? []).includes('KHR_draco_mesh_compression')
  let box
  if (draco) {
    box = accessorBounds(json)
  } else {
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    const gltf = await new GLTFLoader().parseAsync(buffer, '')
    box = new Box3().setFromObject(gltf.scene)
  }
  const mm = (v, round) => round(v * 1000) + 0
  const bounds = {
    min: {
      x: mm(box.min.x, Math.floor),
      y: mm(box.min.y, Math.floor),
      z: mm(box.min.z, Math.floor),
    },
    max: { x: mm(box.max.x, Math.ceil), y: mm(box.max.y, Math.ceil), z: mm(box.max.z, Math.ceil) },
  }
  const size = {
    width: bounds.max.x - bounds.min.x,
    depth: bounds.max.z - bounds.min.z,
    height: bounds.max.y - bounds.min.y,
  }
  console.log(file + (draco ? '  (Draco: bounds from accessor min/max)' : ''))
  console.log(`  bounds: ${JSON.stringify(bounds)}`)
  console.log(`  size (w × d × h, rotation 0): ${size.width} × ${size.depth} × ${size.height} mm`)
}
