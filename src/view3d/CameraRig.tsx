import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { Vector3 } from 'three'
import type { Focus3d } from '../core/focus3d'
import { boxesBounds, type Box3d } from '../core/sceneToBoxes'

/** The part of drei's OrbitControls used here. */
interface Controls {
  target: Vector3
  update: () => void
}

interface Props {
  boxes: readonly Box3d[]
  /** Incremented by the "reset view" button. */
  resetToken: number
  /** Selected element; the camera turns to it when `focusKey` changes. */
  focus: Focus3d | null
  focusKey: string | null
}

/** Duration of the move to a selected element (s). */
const FOCUS_SECONDS = 0.5
/** How much room is left around a focused element (multiple of its fitting distance). */
const FOCUS_MARGIN = 1.6

interface Flight {
  fromTarget: Vector3
  toTarget: Vector3
  fromCamera: Vector3
  toCamera: Vector3
  t: number
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

/**
 * Frames the camera on the scene: on mount, when the first walls appear and on reset. When an
 * element is selected (in 3D or in the plan) the camera flies to it: it keeps the viewing
 * direction, puts the element in the centre at a distance where it fits, and the orbit
 * controls then turn and zoom around it. It does not follow every edit, so the user's view
 * is kept while drawing.
 */
export function CameraRig({ boxes, resetToken, focus, focusKey }: Props) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as unknown as Controls | null
  const invalidate = useThree((s) => s.invalidate)
  const hasBoxes = boxes.length > 0
  const latestBoxes = useRef(boxes)
  const latestFocus = useRef(focus)
  const flight = useRef<Flight | null>(null)

  useEffect(() => {
    latestBoxes.current = boxes
    latestFocus.current = focus
  }, [boxes, focus])

  const fitDistance = (radius: number) => {
    const vFov = 'fov' in camera ? (camera.fov * Math.PI) / 180 : Math.PI / 4
    const aspect = 'aspect' in camera ? camera.aspect : 1
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect)
    return radius / Math.sin(Math.min(vFov, hFov) / 2)
  }

  useEffect(() => {
    if (!controls) return
    flight.current = null
    const bounds = boxesBounds(latestBoxes.current)
    const [cx, cy, cz] = bounds?.center ?? [0, 0, 0]
    // The bounding sphere is much larger than the room seen from this angle, so the room is
    // brought closer (0.8).
    const distance = fitDistance(Math.max(bounds?.radius ?? 3, 1)) * 0.8
    // Look from the front-right and above.
    const dir = new Vector3(0.55, 0.6, 0.58).normalize()
    camera.position.set(cx + dir.x * distance, cy + dir.y * distance, cz + dir.z * distance)
    controls.target.set(cx, cy, cz)
    controls.update()
    invalidate()
    // fitDistance only reads the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, controls, invalidate, hasBoxes, resetToken])

  useEffect(() => {
    const target = latestFocus.current
    if (!controls || !focusKey || !target) return
    const toTarget = new Vector3(...target.center)
    const direction = camera.position.clone().sub(controls.target)
    if (direction.lengthSq() < 1e-9) direction.set(0.55, 0.6, 0.58)
    direction.normalize()
    const distance = Math.max(fitDistance(target.radius) * FOCUS_MARGIN, 0.5)
    flight.current = {
      fromTarget: controls.target.clone(),
      toTarget,
      fromCamera: camera.position.clone(),
      toCamera: toTarget.clone().addScaledVector(direction, distance),
      t: 0,
    }
    invalidate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, controls, camera, invalidate])

  useFrame((_, delta) => {
    const f = flight.current
    if (!f || !controls) return
    f.t = Math.min(1, f.t + delta / FOCUS_SECONDS)
    const k = ease(f.t)
    controls.target.lerpVectors(f.fromTarget, f.toTarget, k)
    camera.position.lerpVectors(f.fromCamera, f.toCamera, k)
    controls.update()
    if (f.t >= 1) flight.current = null
    else invalidate()
  })

  return null
}
