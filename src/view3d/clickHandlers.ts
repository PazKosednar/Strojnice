import type { ThreeEvent } from '@react-three/fiber'

/** Pointer movement (px) up to which a press and release still count as a click. */
const CLICK_SLOP = 4

export interface ClickHandlers {
  onClick?: (e: ThreeEvent<MouseEvent>) => void
  onPointerOver?: (e: ThreeEvent<PointerEvent>) => void
  onPointerOut?: (e: ThreeEvent<PointerEvent>) => void
}

/**
 * Handlers for a clickable 3D element: a click (not the end of a drag that turned the view)
 * calls `onSelect` for the nearest element only; the cursor shows a hand over it.
 */
export function clickHandlers(onSelect: (() => void) | undefined): ClickHandlers {
  if (!onSelect) return {}
  return {
    onClick: (e) => {
      e.stopPropagation()
      if (e.delta <= CLICK_SLOP) onSelect()
    },
    onPointerOver: (e) => {
      e.stopPropagation()
      document.body.style.cursor = 'pointer'
    },
    onPointerOut: () => {
      document.body.style.cursor = ''
    },
  }
}
