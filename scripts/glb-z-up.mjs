// Turns a glTF binary exported with Z up (some BIM libraries) into the glTF convention, Y up:
//   node scripts/glb-z-up.mjs <in.glb> <out.glb>
// Only the JSON chunk changes: the scene's root nodes get a new parent rotated -90° about x
// (model z becomes y, model y becomes -z). Geometry, materials and Draco data stay as they are.
import { readFileSync, writeFileSync } from 'node:fs'

const [input, output] = process.argv.slice(2)
if (!input || !output) {
  console.error('Usage: node scripts/glb-z-up.mjs <in.glb> <out.glb>')
  process.exit(1)
}

const bytes = readFileSync(input)
if (bytes.toString('latin1', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2) {
  throw new Error(`${input}: not a glTF 2 binary`)
}
const jsonLength = bytes.readUInt32LE(12)
if (bytes.toString('latin1', 16, 20) !== 'JSON') throw new Error(`${input}: no JSON chunk`)
const json = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength))
const rest = bytes.subarray(20 + jsonLength) // the binary chunk, unchanged

const scene = json.scenes[json.scene ?? 0]
const s = Math.SQRT1_2
json.nodes.push({ name: 'z-up-to-y-up', rotation: [-s, 0, 0, s], children: scene.nodes })
scene.nodes = [json.nodes.length - 1]

// Chunks are 4-byte aligned; JSON is padded with spaces.
let text = Buffer.from(JSON.stringify(json), 'utf8')
text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)])
const header = Buffer.alloc(20)
header.write('glTF', 0, 'latin1')
header.writeUInt32LE(2, 4)
header.writeUInt32LE(20 + text.length + rest.length, 8)
header.writeUInt32LE(text.length, 12)
header.write('JSON', 16, 'latin1')
writeFileSync(output, Buffer.concat([header, text, rest]))
console.log(`${output}: Y up`)
