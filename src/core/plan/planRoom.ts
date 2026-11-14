import { addChosenPipes } from '../connect/proposeConnections'
import type { FreeEnd } from '../connect/proposeConnections'
import type { IdFactory, PipeEnd, Scene } from '../scene'
import { fail, ok, type SceneResult } from '../sceneResult'
import { layoutEquipment } from './layoutEquipment'
import { PLAN_COSTS, type PlanCosts } from './planCosts'
import { planConnections } from './planConnections'

/** A complete proposal for the room, before routing. */
export interface RoomPlan {
  /** Arranged scene with the new wall terminals and the new pipes (without routes). */
  scene: Scene
  /** Pipes the plan adds (the user may leave some of them out). */
  newPipeIds: string[]
  /** Pipes to route: the new ones and automatic pipes at moved equipment. */
  routeIds: string[]
  /** Wall terminals the plan adds. */
  terminalIds: string[]
  moved: string[]
  notPlaced: string[]
  missingDiameter: PipeEnd[]
  noTerminal: FreeEnd[]
}

/**
 * Plans the room without asking: arranges the equipment (layoutEquipment), chooses every
 * connection and the wall terminals to the network (planConnections) and adds the pipes.
 * The routes are computed afterwards (in a worker); nothing changes in the project until
 * the user accepts.
 */
export function planRoom(
  scene: Scene,
  newId: IdFactory,
  costs: PlanCosts = PLAN_COSTS,
): RoomPlan | { error: SceneResult & { ok: false } } {
  const layout = layoutEquipment(scene, costs)
  const connections = planConnections(layout.scene, newId, costs)
  const added = addChosenPipes(connections.scene, connections.pairs, newId)
  if (!added.ok) return { error: added }
  const newPipeIds = added.ids ?? []
  const rerouted = layout.scene.pipes
    .filter((p) => p.mode === 'auto' && p.route.length === 0)
    .map((p) => p.id)
  return {
    scene: added.scene,
    newPipeIds,
    routeIds: [...rerouted, ...newPipeIds],
    terminalIds: connections.terminalIds,
    moved: layout.moved,
    notPlaced: layout.notPlaced,
    missingDiameter: connections.missingDiameter,
    noTerminal: connections.noTerminal,
  }
}

/**
 * The routed plan as it is accepted: new pipes the user left out are dropped, and so are the
 * new wall terminals no remaining pipe uses.
 */
export function acceptedPlan(
  routed: Scene,
  plan: Pick<RoomPlan, 'newPipeIds' | 'terminalIds'>,
  acceptedPipeIds: readonly string[],
): SceneResult {
  const accepted = new Set(acceptedPipeIds)
  if (acceptedPipeIds.some((id) => !plan.newPipeIds.includes(id))) return fail('notFound')
  const dropped = new Set(plan.newPipeIds.filter((id) => !accepted.has(id)))
  const pipes = routed.pipes.filter((p) => !dropped.has(p.id))
  const used = new Set(
    pipes
      .flatMap((p) => [p.from, p.to])
      .flatMap((e) => (e.kind === 'terminal' ? [e.terminalId] : [])),
  )
  const added = new Set(plan.terminalIds)
  const terminals = routed.terminals.filter((t) => !added.has(t.id) || used.has(t.id))
  return ok({ ...routed, pipes, terminals })
}
