/**
 * Weights of automatic planning (pairing, wall terminals, layout). They are settings of the
 * application chosen to give sensible plans, not standards or manufacturer values; all
 * lengths in mm.
 */
export const PLAN_COSTS = {
  /** A pair of different outer diameters (needs a reducer) costs like this much pipe. */
  diameterMismatch: 3000,
  /** Bonus per pipe after the first between the same two items (flow and return together). */
  circuitBonus: 1500,
  /** Search step along a wall for wall terminals. */
  terminalStep: 50,
  /** Bonus for a terminal on the wall the port points to. */
  facingWallBonus: 300,
  /** Lowest axis height of a wall terminal above the floor (plus the pipe radius). */
  terminalMinHeight: 150,
}

export type PlanCosts = typeof PLAN_COSTS
