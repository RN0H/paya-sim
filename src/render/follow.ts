/**
 * The follow camera's rule (pure: no Three.js, no DOM), so it can be tested
 * in Node.
 *
 * The camera leaves the robot alone while it is comfortably on screen, and
 * slides along the floor just enough to bring it back once it nears an edge.
 * The camera only moves when the robot does, so there's no gliding of its own
 * (fine with reduced motion), and a view the person or a scene chose (the
 * whole track, the tour's side view) stays as it is until the robot would
 * leave it.
 */

/** How far from the middle of the view (0 = centre, 1 = edge) the robot may go before the camera follows. */
export const FOLLOW_EDGE = 0.45;

/**
 * Where the robot appears in the view: `x`, `y` in normalised device
 * coordinates (-1..1 across the view, 0 in the middle), and whether it is
 * behind the camera.
 */
export interface ViewPoint {
  x: number;
  y: number;
  behind: boolean;
}

/**
 * How far to slide the camera's target along the floor (MuJoCo x, y, metres)
 * so the robot stays in view. `offset` is the robot's position minus the
 * target's, along the floor. Zero while the robot is inside the comfortable
 * middle of the view.
 *
 * Shifting the target by a fraction of the offset scales where the robot
 * appears by about the same fraction (the camera looks at the target), so the
 * robot lands back near the edge of the middle area; called every frame, it
 * settles there exactly.
 */
export function followShift(seen: ViewPoint, offset: readonly [number, number], edge = FOLLOW_EDGE): [number, number] {
  const [ox, oy] = offset;
  if (!Number.isFinite(ox) || !Number.isFinite(oy)) return [0, 0];
  // Behind the camera, or so far off that the projection means nothing: centre on it.
  if (seen.behind || !Number.isFinite(seen.x) || !Number.isFinite(seen.y)) return [ox, oy];
  const k = Math.max(Math.abs(seen.x), Math.abs(seen.y)) / edge;
  if (k <= 1) return [0, 0];
  const f = 1 - 1 / k;
  return [f * ox, f * oy];
}
