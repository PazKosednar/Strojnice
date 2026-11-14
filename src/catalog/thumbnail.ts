import type { EquipmentModel } from '../core/scene'
import { DRACO_DECODER_PATH } from '../lib/draco'
import { modelObjectUrl } from '../lib/modelsApi'

/** Size of a thumbnail (px); the card scales it down. */
const WIDTH = 320
const HEIGHT = 240

const cache = new Map<string, Promise<string>>()
/** Thumbnails are rendered one after another with one shared renderer. */
let queue: Promise<unknown> = Promise.resolve()

type Renderer = Awaited<ReturnType<typeof createRenderer>>
let renderer: Promise<Renderer> | null = null

async function createRenderer() {
  const [THREE, { GLTFLoader }, { DRACOLoader }, { RoomEnvironment }] = await Promise.all([
    import('three'),
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/loaders/DRACOLoader.js'),
    import('three/examples/jsm/environments/RoomEnvironment.js'),
  ])
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  gl.setSize(WIDTH, HEIGHT, false)
  gl.toneMapping = THREE.ACESFilmicToneMapping
  gl.setClearColor(0x000000, 0)
  const pmrem = new THREE.PMREMGenerator(gl)
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  const loader = new GLTFLoader().setDRACOLoader(
    new DRACOLoader().setDecoderPath(DRACO_DECODER_PATH),
  )
  return { THREE, gl, canvas, environment, loader }
}

async function render(model: EquipmentModel): Promise<string> {
  renderer ??= createRenderer()
  const { THREE, gl, canvas, environment, loader } = await renderer
  const gltf = await loader.loadAsync(await modelObjectUrl(model.path))
  const scene = new THREE.Scene()
  scene.environment = environment
  scene.environmentIntensity = 0.6
  scene.add(new THREE.HemisphereLight('#ffffff', '#b9bcbf', 1.1))
  const key = new THREE.DirectionalLight('#ffffff', 1.4)
  key.position.set(4, 8, 6)
  scene.add(key)
  // Front of the equipment towards +z (as in the 3D view), seen from the front right, above.
  const group = new THREE.Group()
  group.rotation.y = (model.rotation * Math.PI) / 180
  group.add(gltf.scene)
  scene.add(group)
  const sphere = new THREE.Box3().setFromObject(group).getBoundingSphere(new THREE.Sphere())
  const camera = new THREE.PerspectiveCamera(30, WIDTH / HEIGHT, 0.001, 100)
  const distance = sphere.radius / Math.sin((15 * Math.PI) / 180)
  const direction = new THREE.Vector3(0.75, 0.55, 1).normalize()
  camera.position.copy(sphere.center).addScaledVector(direction, distance * 1.02)
  camera.lookAt(sphere.center)
  gl.render(scene, camera)
  const url = canvas.toDataURL('image/png')
  gltf.scene.traverse((object) => {
    const mesh = object as { geometry?: { dispose(): void } }
    mesh.geometry?.dispose()
  })
  return url
}

/** Data URL of a picture of the model (cached per file and turn). */
export function modelThumbnail(model: EquipmentModel): Promise<string> {
  const key = `${model.path}|${model.rotation}`
  let url = cache.get(key)
  if (!url) {
    url = queue.then(() => render(model))
    queue = url.catch(() => undefined)
    url.catch(() => cache.delete(key))
    cache.set(key, url)
  }
  return url
}
