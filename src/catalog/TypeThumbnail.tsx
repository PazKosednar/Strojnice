import { useEffect, useRef, useState } from 'react'
import type { EquipmentType } from '../core/scene'
import { ShapeIcon } from './ShapeIcon'
import { modelThumbnail } from './thumbnail'

/**
 * Picture of a type: a render of its 3D model once the card is visible, otherwise (no model,
 * still rendering, no WebGL) an isometric drawing of its shape.
 */
export function TypeThumbnail({ type }: { type: EquipmentType }) {
  const ref = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<{ key: string; url: string } | null>(null)
  const model = type.model
  const key = model ? `${model.path}|${model.rotation}` : ''

  useEffect(() => {
    const element = ref.current
    if (!model || !element || typeof IntersectionObserver === 'undefined') return
    let cancelled = false
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      modelThumbnail(model)
        .then((url) => {
          if (!cancelled) setState({ key, url })
        })
        .catch(() => {
          // The shape drawing stays (the 3D view shows the same fallback).
        })
    })
    observer.observe(element)
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [model, key])

  const url = state?.key === key ? state.url : null
  return (
    <div ref={ref} className="type-thumb">
      {url ? <img src={url} alt="" draggable={false} /> : <ShapeIcon type={type} />}
    </div>
  )
}
