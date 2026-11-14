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
  /** Search step along the walls when arranging equipment. */
  layoutStep: 50,
  /** Height of the middle of wall-mounted equipment placed automatically. */
  wallMountCenter: 1300,
  /** Other heights tried for wall items (relative to the planning height) when space is short. */
  wallHeightSteps: [400, -400, 800, -800] as readonly number[],
  /** Cost per mm a wall item hangs away from the planning height. */
  heightShiftWeight: 0.5,
  /** Free space kept between neighbouring items (pipes and hands). */
  itemGap: 100,
  /** Lowest bottom edge of wall-mounted equipment placed automatically. */
  wallMountMinElevation: 300,
  /** Free depth kept in front of and behind a window. */
  windowClearance: 300,
  /** Cost of a floor item not standing with its back to the wall (ports turned to the room). */
  turnPenalty: 400,
  /** Cost per mm from the nearest room corner (keeps the free floor in one piece). */
  cornerWeight: 0.2,
  /** Bonus per mm of distance from the nearest door (the entrance stays free). */
  doorWeight: 3,
}

export type PlanCosts = typeof PLAN_COSTS
