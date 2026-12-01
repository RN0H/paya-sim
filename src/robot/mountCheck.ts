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
const PRIMITIVES: Record<number, string> = {
  2: "sphere",
  3: "capsule",
  4: "ellipsoid",
  5: "cylinder",
  6: "box",
};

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

/** How long the settle check leaves the robot alone at its real speed, in seconds of simulated time (#133). */
export const SETTLE_SECONDS = 0.5;
/**
 * The longest the second, fast-forwarded watch lasts, in seconds of
 * simulated time (#144). With the parts' joints sped up, a normal robot is
 * still within about a second; only a part that keeps swinging uses it all.
 */
export const SETTLE_MAX_SECONDS = 3;
/** Every joint slower than this (m/s or rad/s) counts as still... */
const REST_SPEED = 1e-3;
/** ...and not speeding up faster than this (m/s² or rad/s²), so an arm balanced upright, about to fall, isn't "still". */
const REST_ACCEL = 0.05;
/** For this long in a row, in seconds, before the check calls the robot still. */
const REST_HOLD = 0.05;
/**
 * In the fast-forwarded watch, a part's joint loses speed to its damping
 * no slower than this (seconds), unless its spring needs more to settle
 * without bouncing.
 */
const FAST_DAMPING_TIME = 0.1;
/**
 * Only a joint damped more than this many times that much is sped up: a
 * normally damped part keeps its own damping, so it moves exactly as it
 * really would (less damping could make a harmless part bounce).
 */
const SLOW_FACTOR = 3;
/**
 * Armature (extra inertia from a gearbox) is real: a heavy one makes a
 * falling part land harder, so it's kept as it is. Only an armature more
 * than this many times the part's own inertia, which no hobby part has and
 * which can stretch a fall to minutes, is cut to that much in the
 * fast-forward.
 */
const ARMATURE_FACTOR = 10;
/** How far the robot may move on its own when a part is put on, in metres (a bare rover moves about 2 mm). */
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
/** Sped up, a part that leans the robot this far on the way (degrees) has tipped it, even if it rocks back. */
const FLIP_DEGREES = 45;

/** What the settle check saw. */
export type Settle =
  | { kind: "unstable" }
  | { kind: "jumps"; moved: number; joint: string | null }
  | { kind: "tips"; moved: number }
  | { kind: "moves"; moved: number }
  /** Only after a while (#144): a wound-up spring does it (naming its joint), or else a slow, heavy or stiff joint. */
  | { kind: "spring"; joint: string | null }
  | { kind: "slow" };

/** Plain words for a refused part. `name` is null when the robot has several parts and the check can't tell which one. */
export function kickWords(name: string | null, spot: MountSpot | null, seen: Settle): string {
  const cm = seen.kind === "unstable" || seen.kind === "spring" || seen.kind === "slow" ? 0 : Math.max(1, Math.round(seen.moved * 100));
  if (name === null)
    return seen.kind === "unstable"
      ? "The robot's physics breaks as soon as it starts: one of its parts causes it. Try taking the parts off one at a time."
      : seen.kind === "spring" || seen.kind === "slow"
        ? "The robot would move on its own if it's left alone for a while: one of its parts slowly pushes it. Try taking the parts off one at a time."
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
      return `"${name}" has a wound-up spring: left alone for a while, it would push the robot over or off the ground. ${seen.joint ? `Its joint "${seen.joint}"` : "One of its joints"} doesn't start where its spring rests. Set the spring's rest position (springref) to 0, or pick another part.`;
    case "slow":
      return `"${name}" slowly moves the robot: left alone for a while, the part sags or swings until the robot tips or slides. Try another spot or attachment point, or a lighter part.`;
  }
}

/** What one watch of the robot saw. */
interface Watched {
  /** The furthest the robot moved, or (judged by the end) how far it is from where it started when the watch stopped. */
  moved: number;
  lean: number;
  broke: boolean;
  /** The furthest the robot moved on the way. */
  peak: number;
  /** Whether every joint was still when the watch stopped (false: it ran out of time). */
  still: boolean;
  /** Whether the joints in `settling` (the wound-up springs' own) were still when the watch stopped. */
  settled: boolean;
}

/**
 * Leave the robot alone from its current state, with no input, for
 * `steps` steps, or (when `untilStill`) until every joint is still.
 * Stops early once the physics breaks, or (unless judged `byEnd`) once it
 * has moved `limit`. Judged `byEnd`, `moved` is where the robot ends up,
 * so a jolt on the way that settles back doesn't count. `settling` are
 * the degrees of freedom whose own stillness is reported as `settled`.
 */
function watch(sim: Sim, id: number, limit: number, steps: number, untilStill: boolean, byEnd = false, settling: number[] = []): Watched {
  const d = sim.data;
  const m = sim.model;
  const at = (): [number, number, number] => [d.xpos[3 * id]!, d.xpos[3 * id + 1]!, d.xpos[3 * id + 2]!];
  const up = (): number => d.xmat[9 * id + 8]!; // how upright the robot is: 1 when level
  const p0 = at();
  const up0 = up();
  const first = Math.round(SETTLE_SECONDS / sim.timestep);
  const hold = Math.max(1, Math.round(REST_HOLD / sim.timestep));
  let moved = 0;
  let lean = 0;
  let broke = false;
  let still = 0;
  let last = 0;
  for (let i = 1; i <= steps; i++) {
    sim.step();
    const p = at();
    last = Math.hypot(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]);
    moved = Math.max(moved, last);
    lean = Math.max(lean, Math.acos(Math.min(1, up())) - Math.acos(Math.min(1, up0)));
    // MuJoCo's own reset is caught every step; a scan for NaNs every 25 steps keeps this cheap on phones.
    broke = sim.instabilityCount() > 0 || ((i % 25 === 0 || i === steps) && sim.hasInvalidState());
    if (broke || (!byEnd && moved >= limit)) break;
    if (!untilStill) continue;
    let fast = false;
    for (let k = 0; k < m.nv && !fast; k++) fast = Math.abs(d.qvel[k]!) >= REST_SPEED || Math.abs(d.qacc[k]!) >= REST_ACCEL;
    still = fast ? 0 : still + 1;
    if (i >= first && still >= hold) break;
  }
  const slow = (k: number): boolean => Math.abs(d.qvel[k]!) < REST_SPEED && Math.abs(d.qacc[k]!) < REST_ACCEL;
  return {
    moved: byEnd ? last : moved,
    peak: moved,
    lean,
    broke,
    still: still >= hold,
    settled: settling.every(slow),
  };
}

/**
 * The settle check (issues #133 and #144): leave the built robot alone with
 * no input and report it if it moves `limit` or more, or the physics goes
 * unstable. This catches what the ground check can't see from the start
 * pose: a part whose joint starts outside its range and snaps into the
 * floor, a spring that pulls a part down, a part so heavy the robot tips,
 * and cases nobody has thought of yet.
 *
 * It judges where the robot ends up, not a slice of time (#144). First it
 * watches `SETTLE_SECONDS` at real speed (a kick). Then it watches again,
 * fast-forwarded, until the robot is still (up to `SETTLE_MAX_SECONDS`):
 * a part's joint that is damped far more than it needs gets just the
 * damping that lets it reach where it's going within about a second without
 * bouncing (less if that breaks the physics), and an armature (extra
 * inertia) far beyond any hobby part's is cut down. So a heavy damping
 * can't hide a wound-up spring or a slowly sagging arm, however long it
 * would take. Sped up, a part jolts the robot harder than it really would,
 * so it's judged by where the robot ends up, or a lean that tipped it on
 * the way. A wound-up spring that still hasn't settled is refused.
 *
 * Only for wheeled robots with fitted ingredients: it assumes a robot left
 * alone stands still, which a body that needs a brain to stand (the
 * humanoid) doesn't. `sim` must be fresh; it is reset to its start
 * afterwards, bit for bit as if never stepped (the model's damping and
 * armature are put back exactly). Returns null if all is well.
 */
export function settle(sim: Sim, spec: RobotSpec, limit = SETTLE_LIMIT): { seen: Settle; part: number | null } | null {
  const mounts = spec.ingredients ?? [];
  if (!mounts.length) return null;
  const id = sim.bodyId(ROBOT_BODY);
  if (id < 0) return null;
  const m = sim.model;
  const d = sim.data;
  const parts = mounts.map((_, i) => sim.bodyId(`ing${i}_part`));
  const partOfBody = (body: number): number => {
    let b = body;
    while (b > 0 && !parts.includes(b)) b = m.body_parentid[b]!;
    return b > 0 ? parts.indexOf(b) : -1;
  };
  // The first sliding or turning joint of each part that starts outside its limits (MuJoCo snaps it in on the first step).
  const jumping = new Map<number, string | null>();
  // Sliding or turning joints with a wound-up spring (its rest position isn't where the joint starts).
  const wound: { j: number; part: number }[] = [];
  for (let j = 0; j < m.njnt; j++) {
    const type = m.jnt_type[j];
    if (type !== 2 && type !== 3) continue;
    const i = partOfBody(m.jnt_bodyid[j]!);
    if (i < 0) continue;
    const adr = m.jnt_qposadr[j]!;
    const q = d.qpos[adr]!;
    if (m.jnt_limited[j] && (q < m.jnt_range[2 * j]! || q > m.jnt_range[2 * j + 1]!) && !jumping.has(i))
      jumping.set(i, jointName(sim, j, `ing${i}_`));
    if (m.jnt_stiffness[j]! > 0 && m.qpos_spring[adr]! !== q) wound.push({ j, part: i });
  }
  // Name the part only when there's one: with several, the robot can't tell which one pushes it.
  const part = mounts.length === 1 ? 0 : null;
  const steps = (seconds: number) => Math.round(seconds / sim.timestep);

  let seen: Watched;
  try {
    seen = watch(sim, id, limit, steps(SETTLE_SECONDS), false);
  } finally {
    sim.reset();
  }
  if (seen.broke) return { seen: { kind: "unstable" }, part };
  if (seen.moved >= limit) {
    if (part !== null && jumping.has(part))
      return {
        seen: { kind: "jumps", moved: seen.moved, joint: jumping.get(part)! },
        part,
      };
    if ((seen.lean * 180) / Math.PI > TIP_DEGREES) return { seen: { kind: "tips", moved: seen.moved }, part };
    return { seen: { kind: "moves", moved: seen.moved }, part };
  }

  // Fast-forward: the parts' degrees of freedom, with their own damping and armature kept to put back.
  const dofs: { k: number; damping: number; armature: number }[] = [];
  for (let k = 0; k < m.nv; k++)
    if (partOfBody(m.dof_bodyid[k]!) >= 0)
      dofs.push({
        k,
        damping: m.dof_damping[k]!,
        armature: m.dof_armature[k]!,
      });
  const stiffnessOf = new Map<number, number>();
  for (let j = 0; j < m.njnt; j++) if (m.jnt_type[j] === 2 || m.jnt_type[j] === 3) stiffnessOf.set(m.jnt_dofadr[j]!, m.jnt_stiffness[j]!);
  /** Speed up joints damped far more than they need, to `scale` times "enough". Returns false if nothing changed. */
  const fast = (scale: number): boolean => {
    let changed = false;
    for (const f of dofs) {
      // MuJoCo's estimate of the inertia at the start pose, with and without the file's armature.
      const own = Math.max(1e-12, 1 / Math.max(1e-12, m.dof_invweight0[f.k]!) - f.armature);
      const armature = Math.min(f.armature, ARMATURE_FACTOR * own);
      if (armature < f.armature) {
        m.dof_armature[f.k] = armature;
        changed = true;
      }
      const inertia = own + armature;
      const k = stiffnessOf.get(f.k) ?? 0;
      const enough = scale * Math.max(inertia / FAST_DAMPING_TIME, 2 * Math.sqrt(k * inertia));
      if (f.damping > SLOW_FACTOR * enough) {
        m.dof_damping[f.k] = enough;
        changed = true;
      }
    }
    return changed;
  };
  const restore = (): void => {
    for (const f of dofs) {
      m.dof_damping[f.k] = f.damping;
      m.dof_armature[f.k] = f.armature;
    }
  };
  const ffSteps = steps(SETTLE_MAX_SECONDS);
  /**
   * Watch fast-forwarded, judged by where the robot ends up. If speeding a
   * joint up that much breaks the physics (a stiff spring on a tiny mass),
   * speed it up ten times less (up to a million times), then at its own
   * damping and armature. `scale` says how far it got: 1 when fully
   * fast-forwarded, Infinity at its own settings; `held` is false if any
   * speed-up broke.
   */
  const woundDofs = wound.map((w) => m.jnt_dofadr[w.j]!);
  const fastWatch = (): Watched & { scale: number; held: boolean } => {
    let held = true;
    for (let scale = 1; scale <= 1e6; scale *= 10) {
      let w: Watched | null = null;
      try {
        if (fast(scale)) w = watch(sim, id, limit, ffSteps, true, true, woundDofs);
      } finally {
        restore();
        sim.reset();
      }
      if (!w) break; // nothing to speed up at this scale: watch at its own settings
      if (!w.broke) return { ...w, scale, held };
      held = false;
    }
    let w: Watched;
    try {
      w = watch(sim, id, limit, ffSteps, true, true, woundDofs);
    } finally {
      sim.reset();
    }
    return { ...w, scale: Infinity, held };
  };
  const ff = fastWatch();
  seen = ff;
  const scale = ff.scale;
  if (seen.broke) return { seen: { kind: "unstable" }, part };
  // A wound-up spring that was sped up (or couldn't be) and whose own joint still isn't still when time runs out can't be
  // judged, so it isn't trusted (a near-massless part on a stiff, heavily damped spring creeps for minutes, then flips
  // the robot). A spring that just keeps bouncing at its own damping is judged as it is.
  const creeping = !seen.settled && (Number.isFinite(scale) || !ff.held) && wound.length > 0;
  /**
   * At the part's own damping (nothing sped up), any movement counts, as in the kick watch. Sped up, a part
   * jolts the robot harder than it really would, so only where the robot ends up counts, or a lean that
   * tipped it on the way (a spring wound a full turn sweeps the robot over and lets it rock back).
   */
  const harms = (w: Watched, at: number): boolean =>
    !Number.isFinite(at) ? w.peak >= limit : w.moved >= limit || (w.lean * 180) / Math.PI >= FLIP_DEGREES;
  /** The spring words, naming the wound joint (of the one part) whose spring stores the most energy (½·stiffness·wind²). */
  const springOf = (): Settle => {
    const energy = (w: { j: number }): number => {
      const adr = m.jnt_qposadr[w.j]!;
      return 0.5 * m.jnt_stiffness[w.j]! * (m.qpos_spring[adr]! - d.qpos[adr]!) ** 2;
    };
    let best = -1;
    wound.forEach((w, n) => {
      if (w.part === part && (best < 0 || energy(w) > energy(wound[best]!))) best = n;
    });
    const joint = best >= 0 ? jointName(sim, wound[best]!.j, `ing${wound[best]!.part}_`) : null;
    return { kind: "spring", joint };
  };
  if (!harms(seen, scale) && !creeping) return null;
  if (!wound.length) return { seen: { kind: "slow" }, part };
  if (!harms(seen, scale)) return { seen: springOf(), part }; // refused only because a wound-up spring hasn't settled
  // Is it the springs? Watch once more, fast-forwarded, with them unwound: if the robot still moves, they aren't to blame.
  const stiff = wound.map((w) => m.jnt_stiffness[w.j]!);
  let unwound: Watched;
  try {
    if (Number.isFinite(scale)) fast(scale);
    wound.forEach((w) => (m.jnt_stiffness[w.j] = 0));
    unwound = watch(sim, id, limit, ffSteps, true, true);
  } finally {
    wound.forEach((w, n) => (m.jnt_stiffness[w.j] = stiff[n]!));
    restore();
    sim.reset();
  }
  if (harms(unwound, scale) || unwound.broke) return { seen: { kind: "slow" }, part };
  return { seen: springOf(), part };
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
