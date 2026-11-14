import { addPipe } from '../pipeOps'
import { endDiameter, endLabel, endSystemId, pipeEndKey, resolveEnd } from '../pipeEnds'
import type { IdFactory, PipeEnd, Scene } from '../scene'
import { fail, ok, type SceneResult } from '../sceneResult'

/** Why two ends are proposed together. */
export type ProposalReason = 'key' | 'onlyCandidate' | 'ambiguous'

/**
 * A proposed pipe. For 'key' and 'onlyCandidate' `to` is set; for 'ambiguous' it is null
 * and `candidates` lists the possible partners for the user to choose from.
 */
export interface ConnectionProposal {
  /** Stable id: the key of `from`. */
  id: string
  from: PipeEnd
  to: PipeEnd | null
  reason: ProposalReason
  candidates: PipeEnd[]
  systemId: string
}

export interface FreeEnd {
  end: PipeEnd
  key: string
  /** Equipment id, or the terminal id (an end never pairs with its own owner). */
  owner: string
  label: string
  systemId: string
  diameter: number
  connectionKey?: string
  /** Flow at a port (out of / into its equipment); unknown at terminals. */
  flow?: 'out' | 'in'
  /** The port goes only to a wall terminal. */
  network?: boolean
}

/** A network port pairs only with a wall terminal. */
export function networkFits(a: FreeEnd, b: FreeEnd): boolean {
  return (!a.network || b.end.kind === 'terminal') && (!b.network || a.end.kind === 'terminal')
}

/** Two ends can carry one stream only out -> in; an unknown flow fits either. */
export function flowsFit(a: { flow?: 'out' | 'in' }, b: { flow?: 'out' | 'in' }): boolean {
  return a.flow === undefined || b.flow === undefined || a.flow !== b.flow
}

/** Ends without a pipe that can be connected (ports need an outer diameter). */
export function freeEnds(scene: Scene): FreeEnd[] {
  const used = new Set(scene.pipes.flatMap((p) => [pipeEndKey(p.from), pipeEndKey(p.to)]))
  const ends: PipeEnd[] = [
    ...scene.equipment.flatMap((e) =>
      e.type.ports.map((p): PipeEnd => ({ kind: 'port', equipmentId: e.id, portId: p.id })),
    ),
    ...scene.terminals.map((t): PipeEnd => ({ kind: 'terminal', terminalId: t.id })),
  ]
  const out: FreeEnd[] = []
  for (const end of ends) {
    const key = pipeEndKey(end)
    if (used.has(key)) continue
    const resolved = resolveEnd(scene, end)
    const diameter = resolved ? endDiameter(resolved) : undefined
    if (!resolved || diameter === undefined) continue
    out.push({
      end,
      key,
      owner: end.kind === 'port' ? end.equipmentId : end.terminalId,
      label: endLabel(resolved),
      systemId: endSystemId(resolved),
      diameter,
      ...(resolved.kind === 'port' && resolved.port.connectionKey
        ? { connectionKey: resolved.port.connectionKey }
        : {}),
      ...(resolved.kind === 'port' && resolved.port.flow ? { flow: resolved.port.flow } : {}),
      ...(resolved.kind === 'port' && resolved.port.network ? { network: true } : {}),
    })
  }
  // Deterministic order: by label (tags are exact identifiers), then by key.
  return out.sort((a, b) =>
    a.label === b.label ? (a.key < b.key ? -1 : 1) : a.label < b.label ? -1 : 1,
  )
}

/**
 * Which free ends belong together:
 * - 'key': same connection key, opposite flow, different equipment, same system (out -> in),
 * Ends with a known flow pair only out -> in.
 * - 'onlyCandidate': without a key, the two ends are each other's only free end of the same
 *   system and outer diameter on another item,
 * - 'ambiguous': any other end without a key that has free ends of the same system on another
 *   item (the same outer diameter first, then the others); the user chooses.
 * Proposals without a key list every alternative in `candidates`, so the user can change a
 * proposed partner.
 * Ends with a key pair only by their key. Nothing is connected here.
 */
export function proposeConnections(scene: Scene): ConnectionProposal[] {
  const ends = freeEnds(scene)
  const proposals: ConnectionProposal[] = []

  const keyed = ends.filter((e) => e.connectionKey !== undefined)
  /** Keyed ends that have a keyed partner; the others are matched like ends without a key. */
  const keyMatched = new Set<string>()
  for (const out of keyed.filter((e) => e.flow === 'out')) {
    const partners = keyed.filter(
      (e) =>
        e.flow === 'in' &&
        e.connectionKey === out.connectionKey &&
        e.owner !== out.owner &&
        e.systemId === out.systemId,
    )
    if (partners.length === 0) continue
    keyMatched.add(out.key)
    for (const p of partners) keyMatched.add(p.key)
    const ins = keyed.filter((e) => e.flow === 'in' && e.connectionKey === out.connectionKey)
    const outs = keyed.filter((e) => e.flow === 'out' && e.connectionKey === out.connectionKey)
    const unique = partners.length === 1 && ins.length === 1 && outs.length === 1
    proposals.push({
      id: out.key,
      from: out.end,
      to: unique ? partners[0]!.end : null,
      reason: unique ? 'key' : 'ambiguous',
      candidates: partners.map((p) => p.end),
      systemId: out.systemId,
    })
  }

  const plain = ends.filter((e) => !keyMatched.has(e.key))
  const sameSystem = (e: FreeEnd, o: FreeEnd) =>
    o.owner !== e.owner &&
    o.systemId === e.systemId &&
    o.key !== e.key &&
    flowsFit(e, o) &&
    networkFits(e, o)
  const sameDiameter = (e: FreeEnd) =>
    plain.filter((o) => sameSystem(e, o) && o.diameter === e.diameter)
  /** Every free end of the same system on another item, the same outer diameter first. */
  const choicesFor = (e: FreeEnd) =>
    plain
      .filter((o) => sameSystem(e, o))
      .sort((a, b) => Number(a.diameter !== e.diameter) - Number(b.diameter !== e.diameter))

  // 1. Each other's only candidate of the same system and outer diameter.
  const paired = new Set<string>()
  for (const e of plain) {
    if (paired.has(e.key)) continue
    const candidates = sameDiameter(e)
    const only = candidates.length === 1 ? candidates[0]! : null
    if (!only || paired.has(only.key) || sameDiameter(only).length !== 1) continue
    paired.add(e.key)
    paired.add(only.key)
    proposals.push({
      id: e.key,
      from: e.end,
      to: only.end,
      reason: 'onlyCandidate',
      // The proposed partner first; the others stay available to choose instead.
      candidates: [only, ...choicesFor(e).filter((c) => c.key !== only.key)].map((c) => c.end),
      systemId: e.systemId,
    })
  }

  // 2. The rest: the user chooses among the free ends of the same system, the same outer
  //    diameter first (a different one needs a reducer and shows up as a warning on the
  //    pipe). Ends paired above are offered too, so a proposed pair can be changed.
  const listed = new Set<string>(paired)
  for (const e of plain) {
    if (listed.has(e.key)) continue
    const candidates = choicesFor(e)
    // An end already offered to an earlier proposal gets its own only for other partners.
    if (candidates.every((c) => listed.has(c.key))) continue
    listed.add(e.key)
    proposals.push({
      id: e.key,
      from: e.end,
      to: null,
      reason: 'ambiguous',
      candidates: candidates.map((c) => c.end),
      systemId: e.systemId,
    })
  }
  return proposals
}

/** A pair the user confirmed. */
export interface ChosenPair {
  from: PipeEnd
  to: PipeEnd
}

/**
 * Adds automatic pipes (without a route) for the confirmed pairs, in the given order.
 * Rejects the whole set when an end is used twice or a pair cannot be connected.
 */
export function addChosenPipes(
  scene: Scene,
  pairs: readonly ChosenPair[],
  newId: IdFactory,
): SceneResult & { ids?: string[] } {
  const seen = new Set<string>()
  for (const { from, to } of pairs) {
    for (const key of [pipeEndKey(from), pipeEndKey(to)]) {
      if (seen.has(key)) return fail('pipeEndInUse')
      seen.add(key)
    }
  }
  let next = scene
  const ids: string[] = []
  for (const pair of pairs) {
    const id = newId()
    const result = addPipe(next, { id, ...pair })
    if (!result.ok) return result
    next = result.scene
    ids.push(id)
  }
  return { ...ok(next), ids }
}
