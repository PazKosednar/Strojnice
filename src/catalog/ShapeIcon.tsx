import type { EquipmentType } from '../core/scene'

const W = 160
const H = 120
const COS = Math.cos(Math.PI / 6)
const SIN = Math.sin(Math.PI / 6)

/**
 * Isometric drawing of the type's shape in its true proportions, for types without a 3D
 * model (and while a model picture is being made).
 */
export function ShapeIcon({ type }: { type: EquipmentType }) {
  const { shape } = type
  const w = shape.kind === 'box' ? shape.width : shape.diameter
  const d = shape.kind === 'box' ? shape.depth : shape.diameter
  const h = shape.height
  // Isometric projection: x to the right-down, depth to the left-down... fitted into the box.
  const spanX = (w + d) * COS
  const spanY = (w + d) * SIN + h
  const s = Math.min((W - 24) / spanX, (H - 20) / spanY)
  const ox = W / 2 + ((d - w) * COS * s) / 2
  const oy = (H + spanY * s) / 2 - (w + d) * SIN * s
  const p = (x: number, y: number, z: number) =>
    `${(ox + (x - y) * COS * s).toFixed(1)},${(oy + (x + y) * SIN * s - z * s).toFixed(1)}`

  if (shape.kind === 'cylinder') {
    const r = (shape.diameter / 2) * s
    const cx = ox + ((w - d) / 2) * COS * s
    const cyBottom = oy + ((w + d) / 2) * SIN * s
    const cyTop = cyBottom - h * s
    const rx = r * COS * Math.SQRT2
    const ry = r * SIN * Math.SQRT2
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="shape-icon" role="img" aria-label="valj">
        <path
          d={`M${cx - rx},${cyTop} L${cx - rx},${cyBottom} A${rx},${ry} 0 0 0 ${cx + rx},${cyBottom} L${cx + rx},${cyTop} Z`}
          fill="var(--icon-side)"
          stroke="var(--icon-line)"
        />
        <ellipse
          cx={cx}
          cy={cyTop}
          rx={rx}
          ry={ry}
          fill="var(--icon-top)"
          stroke="var(--icon-line)"
        />
      </svg>
    )
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="shape-icon" role="img" aria-label="kvader">
      {/* top, front (y = 0 side), right (x = w side) */}
      <polygon
        points={[p(0, 0, h), p(w, 0, h), p(w, d, h), p(0, d, h)].join(' ')}
        fill="var(--icon-top)"
        stroke="var(--icon-line)"
      />
      <polygon
        points={[p(0, d, 0), p(w, d, 0), p(w, d, h), p(0, d, h)].join(' ')}
        fill="var(--icon-side)"
        stroke="var(--icon-line)"
      />
      <polygon
        points={[p(w, 0, 0), p(w, d, 0), p(w, d, h), p(w, 0, h)].join(' ')}
        fill="var(--icon-shade)"
        stroke="var(--icon-line)"
      />
    </svg>
  )
}
