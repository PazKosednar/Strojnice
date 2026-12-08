/**
 * Tuning constants of automatic routing. Costs are in "millimetres of pipe": a value of
 * 300 means the router accepts up to 300 mm of extra length to avoid it.
 * These are starting values chosen for this app, not values from a standard.
 */
export const ROUTING_COSTS = {
  /** Extra cost of every bend (elbow). */
  bend: 300,
  /**
   * Distance-from-wall weight: each mm of pipe costs 1 + weight × min(distance to the
   * nearest wall face − wallLane, cap) / cap (nothing within the lane). Pipes therefore run
   * close against the walls; a run in front of equipment is worth a few extra bends.
   */
  wallLane: 60,
  wallDistanceWeight: 3,
  wallDistanceCap: 300,
  /**
   * Horizontal runs with the axis lower than this (mm) cost `floorRunFactor` more per mm, so
   * pipes leave the floor right after their connection and run along the walls instead.
   */
  floorRunHeight: 250,
  floorRunFactor: 6,
  /**
   * A straight leg between two elbows shorter than `shortLegDiameters` × the outer diameter
   * has no room for both elbows (two tight bends back to back need about one diameter each)
   * and costs `shortLegPenalty`. The penalty stays below three bends on purpose: a detour
   * around a short leg needs at least three more elbows, so a higher value would make the
   * router loop back over its own pipe instead of accepting a small offset between two
   * connections that are simply not in line.
   */
  shortLegDiameters: 2,
  shortLegPenalty: 600,
  /**
   * A downward port of wall-mounted equipment (a radiator, a wall unit) is fed from below:
   * above the port, within the equipment's plan outline grown by `belowEntryMargin` plus the
   * pipe spacing (mm), its pipe costs `belowEntryFactor` more per mm, so it does not go
   * around the equipment unless there is no other way (a full plant room).
   */
  belowEntryMargin: 300,
  belowEntryFactor: 20,
  /** Cost of entering a wall body (one wall penetration). */
  wallCrossing: 3000,
  /** Cost factor per mm of pipe inside a wall body (discourages running inside walls). */
  inWallFactor: 4,
  /** Cost factor per mm of pipe inside the clearance zone of other equipment. */
  clearanceFactor: 5,
  /** Cost per mm inside an 'avoid' zone is multiplied by this (more expensive). */
  avoidZoneFactor: 4,
  /**
   * Cost per mm inside a 'preferred' zone is multiplied by this (cheaper). Below 1, so the
   * A* estimate is scaled by it to stay a lower bound.
   */
  preferredZoneFactor: 0.5,
  /** Extra cost per mm and per soft project rule broken there (a penalty, not a ban). */
  softRuleFactor: 5,
  /** Extra cost of a wall penetration when a soft rule says not to cross walls. */
  softCrossingPenalty: 3000,
  /**
   * Cost per mm is multiplied by this where a pipe runs alongside its circuit partner (flow
   * next to return) at the spacing, so the pair stays together in one corridor.
   */
  parallelFactor: 0.6,
} as const

/** Limits that keep routing fast and bounded (see docs/zasnova.md, faza 3). */
export const ROUTING_LIMITS = {
  /** Free space added around the scene in plan (mm). */
  margin: 1000,
  /** Largest grid (nodes); bigger scenes are routed with a coarser grid. */
  maxNodes: 600_000,
  /** The grid is never coarsened beyond this step (mm). */
  maxGridStep: 200,
  /** Time budget for one pipe (ms). */
  timeBudgetMs: 2000,
  /** Maximum number of expanded search states for one pipe. */
  maxExpansions: 3_000_000,
  /** How often the clock is checked (expansions). */
  clockEvery: 4096,
  /** Joint routing: how many times blocking pipes may be ripped up and re-routed. */
  ripUpRounds: 3,
  /** Joint routing: time budget for all pipes together (ms). */
  batchBudgetMs: 30_000,
} as const

export type RoutingCosts = { -readonly [K in keyof typeof ROUTING_COSTS]: number }
export type RoutingLimits = { -readonly [K in keyof typeof ROUTING_LIMITS]: number }
