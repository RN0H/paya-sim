/**
 * The follow camera's rule (pure: no Three.js, no DOM), so it can be tested
 * in Node.
 *
 * The camera leaves the robot alone while it is comfortably on screen, and
 * slides along the floor just enough to bring it back once it nears an edge.
 * The camera only moves when the robot does, so there's no gliding of its own
 * (fine with reduced motion), and a view the person or a scene chose stays
 * as it is while the robot is in its middle part. (The tour's side view slides
 * a little as the robot crosses it: the robot stays big and in view.)
 */

/** How far from the middle of the view (0 = centre, 1 = edge) the robot may go before the camera follows. */
export const FOLLOW_EDGE = 0.45;

/** How far along the floor (in view radii) the robot may get from the camera's target before it follows, even in the middle of the view (driving straight away). */
export const FOLLOW_FAR = 1.5;

/** How far (in view radii) the person must move the view before it counts as looking somewhere else (a pinch drifts a little). */
export const LOOK_AWAY = 0.25;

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
export function followShift(seen: ViewPoint, offset: readonly [number, number], edge = FOLLOW_EDGE, far = Infinity): [number, number] {
  const [ox, oy] = offset;
  if (!Number.isFinite(ox) || !Number.isFinite(oy)) return [0, 0];
  // Behind the camera, or so far off that the projection means nothing: centre on it.
  if (seen.behind || !Number.isFinite(seen.x) || !Number.isFinite(seen.y)) return [ox, oy];
  const k = Math.max(Math.abs(seen.x), Math.abs(seen.y)) / edge;
  const onScreen = k > 1 ? 1 - 1 / k : 0;
  // Driving straight away keeps the robot in the middle while it shrinks: follow once it's too far.
  const d = Math.hypot(ox, oy);
  const along = d > far ? 1 - far / d : 0;
  const f = Math.max(onScreen, along);
  return f > 0 ? [f * ox, f * oy] : [0, 0];
}

/**
 * Half the width of the view at the target's distance (metres): the scale for
 * FOLLOW_FAR and LOOK_AWAY. `fovY` in radians, `aspect` = width / height.
 */
export function viewRadius(distance: number, fovY: number, aspect: number): number {
  const half = Math.min(fovY / 2, Math.atan(Math.tan(fovY / 2) * aspect));
  return distance * Math.tan(half);
}
