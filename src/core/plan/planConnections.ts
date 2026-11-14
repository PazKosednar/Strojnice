import type { ChosenPair, FreeEnd } from '../connect/proposeConnections'
import { pipeEndKey } from '../pipeEnds'
import type { IdFactory, PipeEnd, Scene } from '../scene'
import { chooseConnections } from './chooseConnections'
import { addNetworkTerminals } from './networkTerminals'
import { PLAN_COSTS, type PlanCosts } from './planCosts'

export interface ConnectionPlan {
  /** The scene with the new wall terminals (no pipes added yet). */
  scene: Scene
  /** Pairs between items first, then ports to their new terminals. */
  pairs: ChosenPair[]
  /** Ids of the wall terminals added for the network. */
  terminalIds: string[]
  /** Free ports without an outer diameter: they cannot be connected until it is entered. */
  missingDiameter: PipeEnd[]
  /** Free ports for which no wall place was found. */
  noTerminal: FreeEnd[]
}

/** Free ports (no pipe) that have no outer diameter yet. */
function portsWithoutDiameter(scene: Scene): PipeEnd[] {
  const used = new Set(scene.pipes.flatMap((p) => [pipeEndKey(p.from), pipeEndKey(p.to)]))
  return scene.equipment.flatMap((e) =>
    e.type.ports
      .filter((p) => p.outerDiameter === undefined)
      .map((p): PipeEnd => ({ kind: 'port', equipmentId: e.id, portId: p.id }))
      .filter((end) => !used.has(pipeEndKey(end))),
  )
}

/**
 * Plans every connection without asking: pairs the free ends (chooseConnections) and gives
 * each port left over a wall terminal to the network (addNetworkTerminals). Nothing is
 * connected yet: the caller adds the pipes, routes them and shows them for accepting.
 */
export function planConnections(
  scene: Scene,
  newId: IdFactory,
  costs: PlanCosts = PLAN_COSTS,
): ConnectionPlan {
  const choice = chooseConnections(scene, costs)
  const network = addNetworkTerminals(scene, choice.unpaired, newId, costs)
  const before = new Set(scene.terminals.map((t) => t.id))
  return {
    scene: network.scene,
    pairs: [...choice.pairs, ...network.pairs],
    terminalIds: network.scene.terminals.filter((t) => !before.has(t.id)).map((t) => t.id),
    missingDiameter: portsWithoutDiameter(scene),
    noTerminal: network.failed,
  }
}
