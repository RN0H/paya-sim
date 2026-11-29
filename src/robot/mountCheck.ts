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
import { ROBOT_BODY } from "./compile";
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

/** How long the settle check leaves the robot alone, in seconds of simulated time. */
export const SETTLE_SECONDS = 0.5;
/** How far the robot may move on its own in that time, in metres (a bare rover moves about 2 mm). */
export const SETTLE_LIMIT = 0.02;

/** The words for a part that kicks the robot. `jumps` says one of its joints starts outside its allowed range. */
export function kickWords(name: string | null, moved: number, jumps: boolean): string {
  const cm = Math.max(1, Math.round(moved * 100));
  if (name === null) return `The robot would move on its own as soon as it starts (${cm} cm): one of its parts kicks it. Try taking the parts off one at a time.`;
  if (jumps)
    return `"${name}" would kick the robot as soon as it starts (it moved ${cm} cm on its own): one of its joints starts outside the range the file allows, so it jumps. Change that joint's range in the file so it includes 0, or pick another part.`;
  return `"${name}" would kick the robot as soon as it starts (it moved ${cm} cm on its own). Try another spot or attachment point, or a lighter part.`;
}

/**
 * The settle check (issue #133): leave the built robot alone for
 * `SETTLE_SECONDS` with no input and refuse it, in plain words, if it moves
 * more than `SETTLE_LIMIT` or the physics goes unstable. This catches what
 * the ground check can't see from the start pose: a part whose joint starts
 * outside its range and snaps into the floor, a spring that pulls a part
 * down, and cases nobody has thought of yet.
 *
 * Only robots with fitted ingredients are checked. `sim` must be fresh; it
 * is reset to its start afterwards, bit for bit as if never stepped.
 */
export function settleProblems(sim: Sim, spec: RobotSpec, nameOf: (index: number) => string): string[] {
  const mounts = spec.ingredients ?? [];
  if (!mounts.length) return [];
  const id = sim.bodyId(ROBOT_BODY);
  if (id < 0) return [];
  const m = sim.model;
  const d = sim.data;
  // Which parts have a sliding or turning joint that starts outside its limits (MuJoCo snaps it in on the first step).
  const parts = mounts.map((_, i) => sim.bodyId(`ing${i}_part`));
  const jumps = new Set<number>();
  for (let j = 0; j < m.njnt; j++) {
    const type = m.jnt_type[j];
    if ((type !== 2 && type !== 3) || !m.jnt_limited[j]) continue;
    const q = d.qpos[m.jnt_qposadr[j]!]!;
    if (q >= m.jnt_range[2 * j]! && q <= m.jnt_range[2 * j + 1]!) continue;
    let b = m.jnt_bodyid[j]!;
    while (b > 0 && !parts.includes(b)) b = m.body_parentid[b]!;
    if (b > 0) jumps.add(parts.indexOf(b));
  }
  const at = (): [number, number, number] => [d.xpos[3 * id]!, d.xpos[3 * id + 1]!, d.xpos[3 * id + 2]!];
  const p0 = at();
  let moved = 0;
  let broke = false;
  try {
    const n = Math.round(SETTLE_SECONDS / sim.timestep);
    for (let i = 0; i < n && !broke; i++) {
      sim.step();
      const p = at();
      moved = Math.max(moved, Math.hypot(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]));
      broke = sim.instabilityCount() > 0 || sim.hasInvalidState();
    }
  } finally {
    sim.reset();
  }
  if (!broke && moved < SETTLE_LIMIT) return [];
  if (broke) moved = Math.max(moved, SETTLE_LIMIT);
  // Name the part when there's one suspect: the only part, or the only one whose joint jumps.
  const suspect = mounts.length === 1 ? 0 : jumps.size === 1 ? [...jumps][0]! : -1;
  return [kickWords(suspect >= 0 ? nameOf(suspect) : null, moved, suspect >= 0 && jumps.has(suspect))];
}
