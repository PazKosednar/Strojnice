import { describe, expect, it } from 'vitest'
import { isPublicModelPath, parseEquipmentType } from './equipmentType'
import { modelDimensions, modelOffset } from './modelDimensions'
import { boxType } from './testFixtures'

// Bounds like the Vitocal indoor unit file: 450 wide, 931 high, 365 deep, centred.
const bounds = { min: { x: -225, y: 0, z: -183 }, max: { x: 225, y: 931, z: 182 } }

describe('modelDimensions', () => {
  it('reads width, depth and height from the bounds', () => {
    expect(modelDimensions(bounds, 0)).toEqual({ width: 450, depth: 365, height: 931 })
    expect(modelDimensions(bounds, 180)).toEqual({ width: 450, depth: 365, height: 931 })
  })

  it('swaps width and depth for a quarter turn', () => {
    expect(modelDimensions(bounds, 90)).toEqual({ width: 365, depth: 450, height: 931 })
  })
})

describe('modelOffset', () => {
  it('moves the bottom centre of the bounds to the origin', () => {
    expect(modelOffset({ min: { x: 100, y: 50, z: -40 }, max: { x: 300, y: 950, z: 60 } })).toEqual(
      {
        x: -200,
        y: -50,
        z: -10,
      },
    )
    expect(modelOffset(bounds)).toEqual({ x: 0, y: 0, z: 0.5 })
  })
})

describe('equipment type with a model', () => {
  const user = '11111111-2222-3333-4444-555555555555'
  const type = '66666666-7777-8888-9999-000000000000'
  const withModel = {
    ...boxType,
    model: { path: `${user}/${type}/Vitocal.glb`, fileName: 'Vitocal.glb', rotation: 90, bounds },
  }

  it('accepts a valid model reference', () => {
    expect(parseEquipmentType(JSON.parse(JSON.stringify(withModel)))).toEqual({
      ok: true,
      type: withModel,
    })
  })

  it('accepts a model of the public catalogue and tells it apart', () => {
    const path = 'library/viessmann/Vitocal-250-A_IDU-A.glb'
    expect(parseEquipmentType({ ...withModel, model: { ...withModel.model, path } })).toMatchObject(
      { ok: true },
    )
    expect(isPublicModelPath(path)).toBe(true)
    expect(isPublicModelPath(withModel.model.path)).toBe(false)
  })

  it('rejects public paths with folders, traversal or other characters', () => {
    for (const path of [
      'library/../secret.glb',
      'library/viessmann/sub/x.glb',
      'library/Viessmann/x.glb',
      'library/viessmann/x y.glb',
      '/library/viessmann/x.glb',
      'library/viessmann/x.gltf',
    ]) {
      expect(isPublicModelPath(path)).toBe(false)
      expect(
        parseEquipmentType({ ...withModel, model: { ...withModel.model, path } }),
      ).toMatchObject({ ok: false })
    }
  })

  it('rejects unsafe paths, odd rotations and empty bounds', () => {
    const bad = (model: object) =>
      parseEquipmentType({ ...withModel, model: { ...withModel.model, ...model } })
    expect(bad({ path: '../secret.glb' })).toMatchObject({ ok: false })
    expect(bad({ path: `${user}/${type}/sub/x.glb` })).toMatchObject({ ok: false })
    expect(bad({ path: `${user}/${type}/x.exe` })).toMatchObject({ ok: false })
    expect(bad({ rotation: 45 })).toEqual({
      ok: false,
      error: 'type.model.rotation: expected 0, 90, 180 or 270',
    })
    expect(bad({ bounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 1, z: 1 } } })).toEqual({
      ok: false,
      error: 'type.model.bounds: max must be greater than min',
    })
  })
})

describe('model anchor', () => {
  const user = '11111111-2222-3333-4444-555555555555'
  const type = '66666666-7777-8888-9999-000000000000'
  // Like Reflex N 35: wider on +x because of a connection, the vessel axis is not centred.
  const vessel = { min: { x: -145, y: -1, z: -142 }, max: { x: 246, y: 467, z: 235 } }
  const withModel = (anchor?: unknown) => ({
    ...boxType,
    model: {
      path: `${user}/${type}/N35.glb`,
      fileName: 'N35.glb',
      rotation: 0,
      bounds: vessel,
      ...(anchor === undefined ? {} : { anchor }),
    },
  })

  it('puts the anchor, not the centre of the bounds, at the origin', () => {
    expect(modelOffset(vessel, { x: 43.9, z: 46.4 })).toEqual({ x: -43.9, y: 1, z: -46.4 })
    expect(modelOffset(vessel)).toEqual({ x: -50.5, y: 1, z: -46.5 })
  })

  it('is optional, keeps decimals and must lie within the bounds', () => {
    const ok = withModel({ x: 43.9, z: 46.4 })
    expect(parseEquipmentType(JSON.parse(JSON.stringify(ok)))).toEqual({ ok: true, type: ok })
    expect(parseEquipmentType(withModel())).toMatchObject({ ok: true })
    expect(parseEquipmentType(withModel({ x: 300, z: 0 }))).toMatchObject({ ok: false })
    expect(parseEquipmentType(withModel({ x: '43.9', z: 0 }))).toMatchObject({ ok: false })
    expect(parseEquipmentType(withModel({ x: 0 }))).toMatchObject({ ok: false })
  })
})
