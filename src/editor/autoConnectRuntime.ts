import { planRoom } from '../core/plan/planRoom'
import { applyJointResult } from '../routing/autoConnect'
import {
  createJointRoutingClient,
  type JointRoutingClient,
  type JointWorkerLike,
} from '../routing/jointRoutingClient'
import { useAutoConnectStore } from '../stores/autoConnectStore'
import { selectScene, useEditorStore } from '../stores/editorStore'
import { newId } from './newId'
import { sceneErrorMessage } from './sceneErrorMessages'

let client: JointRoutingClient | null = null
export function jointClient(): JointRoutingClient {
  client ??= createJointRoutingClient({
    createWorker: () =>
      new Worker(new URL('../routing/routeAll.worker.ts', import.meta.url), {
        type: 'module',
      }) as unknown as JointWorkerLike,
  })
  return client
}

/** Stops joint routing if it runs. */
export function cancelRouting() {
  client?.cancel()
}

/**
 * "Samodejno načrtuj": arranges the equipment, chooses every connection and the wall
 * terminals to the network, routes all pipes together and shows the result for accepting.
 */
export async function startRoomPlan() {
  const store = useAutoConnectStore.getState()
  const base = selectScene(useEditorStore.getState())
  const plan = planRoom(base, newId)
  if ('error' in plan) {
    store.open(base)
    store.setMessage(sceneErrorMessage(plan.error.error))
    return
  }
  store.openPlan(base, plan)
  if (plan.routeIds.length === 0) {
    store.showPreview(plan.scene, plan.newPipeIds)
    return
  }
  const outcome = await jointClient().run(plan.scene, plan.routeIds, store.setProgress)
  const now = useAutoConnectStore.getState()
  if (now.stage !== 'routing' || now.plan !== plan) return
  if (outcome.type === 'cancelled') {
    now.close()
    return
  }
  now.showPreview(applyJointResult(plan.scene, outcome.results, outcome.routes), plan.newPipeIds)
}
