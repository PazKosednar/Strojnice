import {
  flowsFit,
  freeEnds,
  networkFits,
  type ChosenPair,
  type FreeEnd,
} from '../connect/proposeConnections'
import { endGeometry, resolveEnd } from '../pipeEnds'
import type { PipeEnd, Point3, Scene } from '../scene'
import { PLAN_COSTS, type PlanCosts } from './planCosts'

export interface ConnectionChoice {
  /** Chosen pairs, oriented out -> in where the flow is known. */
  pairs: ChosenPair[]
  /** Free ends left without a partner on another item (candidates for a wall terminal). */
  unpaired: FreeEnd[]
}

const ownerOf = (end: PipeEnd) => (end.kind === 'port' ? end.equipmentId : end.terminalId)
const linkKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)

/**
 * Group of alternative nozzles: ports of one item with the same system and flow whose ids
 * differ only after the last dash (e.g. H_VWE-1078 / H_VWE-978, the same connection at two
 * heights). Only one port of a group is connected. Null for ports outside such a group.
 */
export function alternativeGroup(
  owner: string,
  end: PipeEnd,
  systemId: string,
  flow: string | undefined,
): string | null {
  if (end.kind !== 'port') return null
  const dash = end.portId.lastIndexOf('-')
  if (dash <= 0) return null
  return `${owner}|${end.portId.slice(0, dash)}|${systemId}|${flow ?? ''}`
}

const groupOfFree = (e: FreeEnd) => alternativeGroup(e.owner, e.end, e.systemId, e.flow)

/** Alternative groups that already have a pipe. */
function usedGroups(scene: Scene): Set<string> {
  const used = new Set<string>()
  for (const pipe of scene.pipes) {
    for (const end of [pipe.from, pipe.to]) {
      const resolved = resolveEnd(scene, end)
      if (resolved?.kind !== 'port') continue
      const group = alternativeGroup(ownerOf(end), end, resolved.port.systemId, resolved.port.flow)
      if (group) used.add(group)
    }
  }
  return used
}

function pointOf(scene: Scene, e: FreeEnd): Point3 | null {
  const resolved = resolveEnd(scene, e.end)
  return resolved ? (endGeometry(scene, resolved)?.point ?? null) : null
}

const manhattan = (a: Point3, b: Point3) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z)

/** Keyed ends that have a keyed partner (out -> in, other item, same system). */
function keyMatchedEnds(ends: readonly FreeEnd[]): Set<string> {
  const matched = new Set<string>()
  for (const a of ends) {
    if (a.connectionKey === undefined) continue
    for (const b of ends) {
      if (
        b.connectionKey === a.connectionKey &&
        b.owner !== a.owner &&
        b.systemId === a.systemId &&
        a.flow !== undefined &&
        b.flow !== undefined &&
        a.flow !== b.flow
      ) {
        matched.add(a.key)
        matched.add(b.key)
      }
    }
  }
  return matched
}

/** The cheapest edge; of equals the first (deterministic order). */
function cheapest(edges: readonly Edge[], costOf: (e: Edge) => number): Edge {
  let best = edges[0]!
  for (const edge of edges) if (costOf(edge) < costOf(best)) best = edge
  return best
}

interface Edge {
  a: FreeEnd
  b: FreeEnd
  /** Pipe length estimate plus penalties, without the circuit bonus. */
  base: number
  key: boolean
}

/**
 * Pairs between two items that would be made together, cheapest first (each end once, one
 * nozzle of an alternative group), and the cheapest number of them to take: the average
 * cost per pipe, where every pipe after the first (or every pipe, when the items are already
 * joined) earns the circuit bonus.
 */
function bestCircuit(
  edges: readonly Edge[],
  joined: boolean,
  bonus: number,
): { pairs: Edge[]; average: number } {
  const used = new Set<string>()
  const pairs: Edge[] = []
  for (const edge of [...edges].sort((x, y) => x.base - y.base)) {
    const ga = groupOfFree(edge.a)
    const gb = groupOfFree(edge.b)
    if ([edge.a.key, edge.b.key, ga, gb].some((k) => k !== null && used.has(k))) continue
    for (const k of [edge.a.key, edge.b.key, ga, gb]) if (k !== null) used.add(k)
    pairs.push(edge)
  }
  let best = { pairs: pairs.slice(0, 1), average: Infinity }
  let sum = 0
  pairs.forEach((edge, i) => {
    sum += edge.base
    const average = (sum - bonus * (i + (joined ? 1 : 0))) / (i + 1)
    if (average < best.average) best = { pairs: pairs.slice(0, i + 1), average }
  })
  return best
}

/**
 * Chooses a partner for every free end without asking. Connection keys first. Then whole
 * circuits: for every two items the pairs between them are evaluated together (flow and
 * return of one circuit belong to the same two items) and the circuit with the lowest
 * average cost per pipe is taken first. The cost of a pair is the straight (Manhattan)
 * distance between the connection points plus a penalty for different outer diameters
 * (reducer). Only the same system on different items, out -> in (an unknown flow fits
 * either); never two wall terminals; of alternative nozzles only one. Deterministic.
 */
export function chooseConnections(scene: Scene, costs: PlanCosts = PLAN_COSTS): ConnectionChoice {
  const ends = freeEnds(scene)
  const points = new Map(ends.map((e) => [e.key, pointOf(scene, e)]))
  const keyMatched = keyMatchedEnds(ends)

  const edges: Edge[] = []
  ends.forEach((a, i) => {
    for (const b of ends.slice(i + 1)) {
      if (a.owner === b.owner || a.systemId !== b.systemId) continue
      if (a.end.kind === 'terminal' && b.end.kind === 'terminal') continue
      if (!flowsFit(a, b) || !networkFits(a, b)) continue
      const keyedA = keyMatched.has(a.key)
      const keyedB = keyMatched.has(b.key)
      const key = keyedA && keyedB && a.connectionKey === b.connectionKey
      if ((keyedA || keyedB) && !key) continue
      const pa = points.get(a.key)
      const pb = points.get(b.key)
      if (!pa || !pb) continue
      const base = manhattan(pa, pb) + (a.diameter !== b.diameter ? costs.diameterMismatch : 0)
      edges.push({ a, b, base, key })
    }
  })

  const linked = new Set(scene.pipes.map((p) => linkKey(ownerOf(p.from), ownerOf(p.to))))
  const groups = usedGroups(scene)
  const taken = new Set<string>()
  const blocked = (e: FreeEnd) => {
    const group = groupOfFree(e)
    return taken.has(e.key) || (group !== null && groups.has(group))
  }

  const pairs: ConnectionChoice['pairs'] = []
  const commit = ({ a, b }: Edge) => {
    for (const e of [a, b]) {
      taken.add(e.key)
      const group = groupOfFree(e)
      if (group) groups.add(group)
    }
    linked.add(linkKey(a.owner, b.owner))
    const aFirst =
      a.flow === 'out' || b.flow === 'in' || (a.flow === undefined && b.flow === undefined)
    pairs.push(aFirst ? { from: a.end, to: b.end } : { from: b.end, to: a.end })
  }

  for (;;) {
    const open = edges.filter((e) => !blocked(e.a) && !blocked(e.b))
    if (open.length === 0) break
    const keyed = open.filter((e) => e.key)
    if (keyed.length > 0) {
      commit(cheapest(keyed, (e) => e.base))
      continue
    }
    const circuits = new Map<string, Edge[]>()
    for (const edge of open) {
      const k = linkKey(edge.a.owner, edge.b.owner)
      circuits.set(k, [...(circuits.get(k) ?? []), edge])
    }
    let chosen: { pairs: Edge[]; average: number } | null = null
    for (const [k, circuit] of circuits) {
      const option = bestCircuit(circuit, linked.has(k), costs.circuitBonus)
      if (!chosen || option.average < chosen.average) chosen = option
    }
    for (const edge of chosen!.pairs) commit(edge)
  }

  return { pairs, unpaired: ends.filter((e) => !blocked(e)) }
}
