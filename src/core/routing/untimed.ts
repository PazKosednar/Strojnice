// Routing without the wall clock, for tests: the time budgets never run out, only the
// deterministic expansion limits apply, so results do not depend on the machine's load.
import { routeAll, type RouteAllOptions } from './routeAll'
import { routePipe, type RouteOptions } from './routePipe'
import type { Pipe, Scene } from '../scene'

const stopped = () => 0

export function untimedRoutePipe(scene: Scene, pipe: Pipe, options: RouteOptions = {}) {
  return routePipe(scene, pipe, { now: stopped, ...options })
}

export function untimedRouteAll(
  scene: Scene,
  pipeIds: readonly string[],
  options: RouteAllOptions = {},
) {
  return routeAll(scene, pipeIds, { now: stopped, ...options })
}
