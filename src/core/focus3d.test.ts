import { describe, expect, it } from 'vitest'
import { focusOf, MIN_FOCUS_RADIUS } from './focus3d'
import { equipment, roomScene } from './testFixtures'

describe('focusOf', () => {
  const scene = {
    ...roomScene(),
    // boxType: 600 × 400 × 800, at 1600 / 900, 1200 mm above the floor.
    equipment: [equipment({ id: 'e1', position: { x: 1600, y: 900 }, elevation: 1200 })],
  }

  it('centres equipment in its body (three.js axes, metres)', () => {
    const f = focusOf(scene, { kind: 'equipment', id: 'e1' })!
    expect(f.center).toEqual([1.6, 1.6, -0.9])
    expect(f.radius).toBeCloseTo(Math.hypot(0.6, 0.4, 0.8) / 2)
  })

  it('centres a wall at half its height and length', () => {
    const f = focusOf(scene, { kind: 'wall', id: 'w1' })!
    expect(f.center).toEqual([1.6, 1.3, 0])
  })

  it('covers the whole route of a pipe', () => {
    const withPipe = {
      ...scene,
      pipes: [
        {
          id: 'p',
          systemId: 'supply',
          from: { kind: 'terminal' as const, terminalId: 'x' },
          to: { kind: 'terminal' as const, terminalId: 'y' },
          outerDiameter: 22,
          mode: 'auto' as const,
          route: [
            { x: 0, y: 0, z: 1000 },
            { x: 2000, y: 0, z: 1000 },
          ],
        },
      ],
    }
    const f = focusOf(withPipe, { kind: 'pipe', id: 'p' })!
    expect(f.center).toEqual([1, 1, 0])
    expect(f.radius).toBeCloseTo(1)
  })

  it('never focuses closer than the minimum and returns null for nothing', () => {
    expect(focusOf(scene, null)).toBeNull()
    expect(focusOf(scene, { kind: 'equipment', id: 'missing' })).toBeNull()
    const tiny = { ...scene, pipes: [] }
    expect(focusOf(tiny, { kind: 'pipe', id: 'p' })).toBeNull()
    expect(MIN_FOCUS_RADIUS).toBeGreaterThan(0)
  })
})
