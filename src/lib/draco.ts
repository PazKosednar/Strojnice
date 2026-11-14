/**
 * Folder of the Draco decoder (glTF builds from three/examples/jsm/libs/draco/gltf), served
 * by the app so models with KHR_draco_mesh_compression load without an external download.
 * The copies in public/draco/ must match the installed three.js (src/lib/draco.test.ts).
 */
export const DRACO_DECODER_PATH = `${import.meta.env.BASE_URL}draco/`
