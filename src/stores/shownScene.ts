import { useMemo } from 'react'
import type { Scene } from '../core/scene'
import { useAutoConnectStore } from './autoConnectStore'
import { selectScene, useEditorStore } from './editorStore'

/**
 * The scene the 2D plan and the 3D view show: the project, or, while a room plan waits for
 * accepting, the planned room (arranged equipment, new terminals) without the proposed pipes,
 * which are drawn separately as a preview.
 */
export function useShownScene(): Scene {
  const scene = useEditorStore(selectScene)
  const planned = useAutoConnectStore((s) =>
    s.mode === 'plan' && s.stage === 'preview' ? s.preview : null,
  )
  const previewIds = useAutoConnectStore((s) => s.previewIds)
  return useMemo(
    () =>
      planned
        ? { ...planned, pipes: planned.pipes.filter((p) => !previewIds.includes(p.id)) }
        : scene,
    [planned, previewIds, scene],
  )
}
