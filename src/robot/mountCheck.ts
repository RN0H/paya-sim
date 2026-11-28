/**
 * The ground check for fitted ingredients, on the built model (issue #54).
 *
 * `mountParts` already refuses a part whose shape reaches into the ground,
 * from the part's own numbers. But a mesh part collides as the simpler
 * shape MuJoCo fits around it (a box, cylinder or capsule), and that shape
 * can reach lower than the mesh itself. This check measures every shape
 * that collides, exactly as MuJoCo placed it, against the bottom of the
 * robot's wheels, so the robot is never spawned inside the floor.
 *
 * No DOM; runs in Node for tests.
 */
import type { Sim } from "../physics/engine";
import { depthBelowCentre, GROUND_CLEARANCE, groundWords } from "./mount";
import type { RobotSpec } from "./spec";

/** MuJoCo's geom type numbers, for the primitives `depthBelowCentre` knows. */
const PRIMITIVES: Record<number, string> = { 2: "sphere", 3: "capsule", 4: "ellipsoid", 5: "cylinder", 6: "box" };

/**
 * Plain reasons, one per fitted ingredient whose collision shape reaches
 * into the ground in the built model `sim` (fresh, at its start pose).
 * `nameOf(i)` is the name of the `i`th ingredient on `spec`.
 */
export function fittedGroundProblems(sim: Sim, spec: RobotSpec, nameOf: (index: number) => string): string[] {
  const mounts = spec.ingredients ?? [];
  if (!mounts.length) return [];
  const m = sim.model;
  const d = sim.data;
  const lowest = (g: number): number => {
    const type = PRIMITIVES[m.geom_type[g]!];
    if (!type) return Infinity; // meshes are checked vertex by vertex in mountParts
    const size = [m.geom_size[3 * g]!, m.geom_size[3 * g + 1]!, m.geom_size[3 * g + 2]!];
    // Row 3 of the geom's rotation: the up component of each of its own axes.
    const az: [number, number, number] = [d.geom_xmat[9 * g + 6]!, d.geom_xmat[9 * g + 7]!, d.geom_xmat[9 * g + 8]!];
    return d.geom_xpos[3 * g + 2]! - depthBelowCentre(type, size, az);
  };
  const wheels = new Set([sim.bodyId("wheel_left"), sim.bodyId("wheel_right")].filter((b) => b >= 0));
  const parts = mounts.map((_, i) => sim.bodyId(`ing${i}_part`));
  let ground = Infinity;
  const partLow = parts.map(() => Infinity);
  for (let g = 0; g < m.ngeom; g++) {
    if (m.geom_contype[g] === 0 && m.geom_conaffinity[g] === 0) continue; // drawn only, never touches anything
    let b = m.geom_bodyid[g]!;
    if (wheels.has(b)) {
      ground = Math.min(ground, lowest(g));
      continue;
    }
    while (b > 0 && !parts.includes(b)) b = m.body_parentid[b]!;
    const i = parts.indexOf(b);
    if (b > 0 && i >= 0) partLow[i] = Math.min(partLow[i]!, lowest(g));
  }
  if (!Number.isFinite(ground)) return [];
  const out: string[] = [];
  partLow.forEach((low, i) => {
    if (low < ground + GROUND_CLEARANCE) out.push(groundWords(nameOf(i), mounts[i]!.spot));
  });
  return out;
}
