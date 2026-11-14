import { describe, expect, it } from 'vitest'
import { DRACO_DECODER_PATH } from './draco'

const name = (path: string) => path.slice(path.lastIndexOf('/') + 1)
const read = (files: Record<string, string>) =>
  Object.fromEntries(Object.entries(files).map(([path, text]) => [name(path), text]))

// Raw text is enough to tell whether a copy differs from the installed one.
const SERVED = read(
  import.meta.glob<string>('../../public/draco/*', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
)
const INSTALLED = read(
  import.meta.glob<string>('../../node_modules/three/examples/jsm/libs/draco/gltf/*', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
)

describe('Draco decoder', () => {
  it('is served from the app', () => {
    expect(DRACO_DECODER_PATH).toBe('/draco/')
  })

  it('public/draco/ is a copy of three/examples/jsm/libs/draco/gltf/', () => {
    expect(Object.keys(SERVED).sort()).toEqual([
      'draco_decoder.js',
      'draco_decoder.wasm',
      'draco_wasm_wrapper.js',
    ])
    for (const [file, text] of Object.entries(SERVED)) {
      expect(text === INSTALLED[file], `${file}: copy it again from three`).toBe(true)
    }
  })
})
