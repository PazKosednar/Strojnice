import type { Point, Wall } from '../scene'

/**
 * True when the plan point lies inside a room bounded by the wall axes (even-odd rule on a
 * ray towards +x). Works for any closed outline, also when it is not convex.
 */
export function insideWalls(walls: readonly Wall[], p: Point): boolean {
  let inside = false
  for (const { start: a, end: b } of walls) {
    if (a.y > p.y === b.y > p.y) continue
    const x = a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y)
    if (x > p.x) inside = !inside
  }
  return inside
}
