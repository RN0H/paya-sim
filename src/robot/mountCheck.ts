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
import type { MountSpot, RobotSpec } from "./spec";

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

/**
 * How long the settle check always leaves the robot alone, in seconds of
 * simulated time. A part that moves the robot this soon is a kick (#133);
 * after it, the check keeps watching until the robot is still (#144).
 */
export const SETTLE_SECONDS = 0.5;
/**
 * The longest the settle check watches, in seconds of simulated time. A
 * normal robot is still within about 0.7 s, so this only costs time for a
 * part that keeps moving (a slow spring, a swinging flap): about 0.1 s on a
 * throttled phone.
 */
export const SETTLE_MAX_SECONDS = 5;
/** Every joint slower than this (m/s or rad/s) counts as still. */
const REST_SPEED = 1e-3;
/** For this long in a row, in seconds, before the check calls the robot still. */
const REST_HOLD = 0.05;
/** How far the robot may move on its own in that time when a part is put on, in metres (a bare rover moves about 2 mm). */
export const SETTLE_LIMIT = 0.02;
/**
 * The same limit for a recipe someone shared. Links made before the check
 * existed must keep opening (A3), so a heavy part that only makes the robot
 * lean a little is let through; a real kick (the issue's jack lifts it
 * 14 cm or more) is still refused.
 */
export const SETTLE_LIMIT_LINK = 0.1;
/** How far the robot may lean on its own before the words say it tips over, in degrees. */
const TIP_DEGREES = 3;

/** What the settle check saw. */
export type Settle =
  | { kind: "unstable" }
  | { kind: "jumps"; moved: number; joint: string | null }
  | { kind: "tips"; moved: number }
  | { kind: "moves"; moved: number }
  | { kind: "spring"; joint: string | null };

/** Plain words for a refused part. `name` is null when the robot has several parts and the check can't tell which one. */
export function kickWords(name: string | null, spot: MountSpot | null, seen: Settle): string {
  const cm = seen.kind === "unstable" || seen.kind === "spring" ? 0 : Math.max(1, Math.round(seen.moved * 100));
  if (name === null)
    return seen.kind === "unstable"
      ? "The robot's physics breaks as soon as it starts: one of its parts causes it. Try taking the parts off one at a time."
      : seen.kind === "spring"
        ? "The robot would move on its own after a few seconds: one of its parts has a wound-up spring that pushes it. Try taking the parts off one at a time."
        : `The robot would move on its own as soon as it starts (${cm} cm): one of its parts pushes it. Try taking the parts off one at a time.`;
  switch (seen.kind) {
    case "unstable":
      return `"${name}" breaks the robot's physics as soon as it starts. Check its joints, masses and stiffness, or pick another part.`;
    case "jumps":
      return `"${name}" would jump and kick the robot when it starts (it moved ${cm} cm): ${seen.joint ? `its joint "${seen.joint}"` : "one of its joints"} starts outside the range the file allows. Change the range to include 0, or pick another part.`;
    case "tips":
      return `"${name}" is too heavy there, so the robot tips over (it moved ${cm} cm). ${spot === "top" ? "Try another attachment point" : "Try it on top"}, or use a lighter part.`;
    case "moves":
      return `"${name}" makes the robot move on its own when it starts (${cm} cm). Try another spot or attachment point, a smaller or lighter part, or another world.`;
    case "spring":
      return `"${name}" has a wound-up spring: left alone, it would slowly push the robot over or off the ground. ${seen.joint ? `Its joint "${seen.joint}"` : "One of its joints"} doesn't start where its spring rests. Set the spring's rest position (springref) to 0, or pick another part.`;
  }
}

/** What one watch of the robot saw. */
interface Watched {
  moved: number;
  lean: number;
  broke: boolean;
  /** Simulated seconds watched when it stopped (refused, still, or the cap). */
  until: number;
}

/**
 * Leave the robot alone from its current state, with no input: at least
 * `SETTLE_SECONDS`, then until it's still, up to `SETTLE_MAX_SECONDS`.
 * Stops early once it has moved `limit` or the physics breaks.
 */
function watch(sim: Sim, id: number, limit: number): Watched {
  const d = sim.data;
  const m = sim.model;
  const at = (): [number, number, number] => [d.xpos[3 * id]!, d.xpos[3 * id + 1]!, d.xpos[3 * id + 2]!];
  const up = (): number => d.xmat[9 * id + 8]!; // how upright the robot is: 1 when level
  const p0 = at();
  const up0 = up();
  const t0 = sim.time;
  const first = Math.round(SETTLE_SECONDS / sim.timestep);
  const n = Math.round(SETTLE_MAX_SECONDS / sim.timestep);
  const hold = Math.max(1, Math.round(REST_HOLD / sim.timestep));
  let moved = 0;
  let lean = 0;
  let broke = false;
  let still = 0;
  for (let i = 1; i <= n; i++) {
    sim.step();
    const p = at();
    moved = Math.max(moved, Math.hypot(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]));
    lean = Math.max(lean, Math.acos(Math.min(1, up())) - Math.acos(Math.min(1, up0)));
    // MuJoCo's own reset is caught every step; a scan for NaNs every 25 steps keeps this cheap on phones.
    broke = sim.instabilityCount() > 0 || ((i % 25 === 0 || i === n || i === first) && sim.hasInvalidState());
    if (broke || moved >= limit) break;
    let fast = false;
    for (let k = 0; k < m.nv && !fast; k++) fast = Math.abs(d.qvel[k]!) >= REST_SPEED;
    still = fast ? 0 : still + 1;
    if (i >= first && still >= hold) break;
  }
  return { moved, lean, broke, until: sim.time - t0 };
}

/**
 * The settle check (issues #133 and #144): leave the built robot alone with
 * no input and report it if it moves `limit` or more, or the physics goes
 * unstable. This catches what the ground check can't see from the start
 * pose: a part whose joint starts outside its range and snaps into the
 * floor, a spring that pulls a part down, a part so heavy the robot tips,
 * and cases nobody has thought of yet.
 *
 * It judges where the robot ends up, not a fixed slice of time (#144): it
 * watches until the robot is still (up to `SETTLE_MAX_SECONDS`), and a
 * part whose spring is wound up (its rest position isn't where the joint
 * starts) is also watched from where that spring will take it, however
 * slowly it gets there (a heavy damping can stretch that to minutes).
 *
 * Only for wheeled robots with fitted ingredients: it assumes a robot left
 * alone stands still, which a body that needs a brain to stand (the
 * humanoid) doesn't. `sim` must be fresh; it is reset to its start
 * afterwards, bit for bit as if never stepped. Returns null if all is well.
 */
export function settle(sim: Sim, spec: RobotSpec, limit = SETTLE_LIMIT): { seen: Settle; part: number | null } | null {
  const mounts = spec.ingredients ?? [];
  if (!mounts.length) return null;
  const id = sim.bodyId(ROBOT_BODY);
  if (id < 0) return null;
  const m = sim.model;
  const d = sim.data;
  const parts = mounts.map((_, i) => sim.bodyId(`ing${i}_part`));
  const partOf = (j: number): number => {
    let b = m.jnt_bodyid[j]!;
    while (b > 0 && !parts.includes(b)) b = m.body_parentid[b]!;
    return b > 0 ? parts.indexOf(b) : -1;
  };
  // The first sliding or turning joint of each part that starts outside its limits (MuJoCo snaps it in on the first step).
  const jumping = new Map<number, string | null>();
  // Each part's sliding or turning joints with a wound-up spring, and where the spring will take them (#144).
  const wound = new Map<number, { adr: number; to: number; name: string | null }[]>();
  for (let j = 0; j < m.njnt; j++) {
    const type = m.jnt_type[j];
    if (type !== 2 && type !== 3) continue;
    const i = partOf(j);
    if (i < 0) continue;
    const adr = m.jnt_qposadr[j]!;
    const q = d.qpos[adr]!;
    const limited = !!m.jnt_limited[j];
    const lo = limited ? m.jnt_range[2 * j]! : -Infinity;
    const hi = limited ? m.jnt_range[2 * j + 1]! : Infinity;
    if ((q < lo || q > hi) && !jumping.has(i)) jumping.set(i, jointName(sim, j, `ing${i}_`));
    if (!(m.jnt_stiffness[j]! > 0)) continue;
    const to = Math.min(hi, Math.max(lo, m.qpos_spring[adr]!));
    if (to === q) continue;
    const list = wound.get(i) ?? [];
    list.push({ adr, to, name: jointName(sim, j, `ing${i}_`) });
    wound.set(i, list);
  }
  // Name the part only when there's one: with several, the robot can't tell which one pushes it.
  const part = mounts.length === 1 ? 0 : null;
  const springOf = (): Settle => ({ kind: "spring", joint: part === null ? null : (wound.get(part)?.[0]?.name ?? null) });
  let seen: Watched;
  try {
    seen = watch(sim, id, limit);
  } finally {
    sim.reset();
  }
  if (seen.broke || seen.moved >= limit) {
    if (seen.broke) return { seen: { kind: "unstable" }, part };
    if (part !== null && jumping.has(part)) return { seen: { kind: "jumps", moved: seen.moved, joint: jumping.get(part)! }, part };
    // Slower than a kick, with a wound-up spring on board: say so.
    if (seen.until > SETTLE_SECONDS && wound.size) return { seen: springOf(), part };
    if ((seen.lean * 180) / Math.PI > TIP_DEGREES) return { seen: { kind: "tips", moved: seen.moved }, part };
    return { seen: { kind: "moves", moved: seen.moved }, part };
  }
  if (!wound.size) return null;
  // Still at the start, but a spring is wound up: watch again from where the springs will take the parts.
  try {
    for (const list of wound.values()) for (const w of list) d.qpos[w.adr] = w.to;
    sim.mj.mj_forward(m, d);
    seen = watch(sim, id, limit);
  } finally {
    sim.reset();
  }
  return seen.broke || seen.moved >= limit ? { seen: springOf(), part } : null;
}

/** A joint's name as written in the part's file (without the robot's `ing<i>_` prefix), or null if it has none. */
function jointName(sim: Sim, j: number, prefix: string): string | null {
  const names = sim.model.names;
  const adr = sim.model.name_jntadr[j]!;
  let end = adr;
  while (end < names.length && names[end] !== 0) end++;
  const name = new TextDecoder().decode(Uint8Array.from(names.subarray(adr, end)));
  const own = name.startsWith(prefix) ? name.slice(prefix.length) : name;
  return own && /^[A-Za-z0-9_-]{1,40}$/.test(own) ? own : null;
}

/** The settle check's refusal in plain words, or [] if all is well. */
export function settleProblems(sim: Sim, spec: RobotSpec, nameOf: (index: number) => string, limit = SETTLE_LIMIT): string[] {
  const found = settle(sim, spec, limit);
  if (!found) return [];
  const spot = found.part === null ? null : spec.ingredients![found.part]!.spot;
  return [kickWords(found.part === null ? null : nameOf(found.part), spot, found.seen)];
}

/**
 * Every reason a robot with fitted ingredients can't be used, checked on
 * the built model `sim` (fresh): a part in the ground (#54), then a part
 * that moves the robot when it's left alone (#133). `limit` is
 * `SETTLE_LIMIT` when a part is put on, `SETTLE_LIMIT_LINK` for a shared
 * recipe. `sim` is left at its start.
 */
export function fittedProblems(sim: Sim, spec: RobotSpec, nameOf: (index: number) => string, limit = SETTLE_LIMIT): string[] {
  const grounded = fittedGroundProblems(sim, spec, nameOf);
  return grounded.length ? grounded : settleProblems(sim, spec, nameOf, limit);
}
