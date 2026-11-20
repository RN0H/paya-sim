/**
 * The reaching arm's brain: turn a point in space into joint angles (inverse
 * kinematics), and drive the "reach" scene's arm towards it.
 *
 * The user aims with two things: a *spot* (a point just off the surface
 * they're pointing at: the floor, a block) and a *lift* (how far above that
 * spot). The target is the spot raised by the lift, pulled in to the nearest
 * point the arm can actually reach.
 *
 * Pure logic plus a thin binding to a Sim: no Three.js, no DOM, so it runs in
 * Node tests. Input lives in ./reachInput.ts, the cues in
 * src/render/reachCues.ts and the Lift control in src/ui/liftControl.ts.
 *
 * Joint conventions (MuJoCo): the base turns about +z; shoulder and elbow
 * hinge about the link's +y, so a positive angle tips the link's +x end
 * downwards. All angles zero = arm straight out along +x.
 */
import type { Sim } from "../physics/engine";
import { REACH_ARM } from "../scenes/reach";

export type Vec3 = [number, number, number];

export interface ArmGeometry {
  shoulder: readonly [number, number, number];
  upper: number;
  fore: number;
  hover: number;
  maxLift: number;
  minRadius: number;
  maxStretch: number;
}

export interface ReachPose {
  yaw: number;
  shoulder: number;
  elbow: number;
}

const TAU = 2 * Math.PI;
/** A target moved less than this (m) by clamping still counts as reachable (no flicker at the edge). */
const CLAMP_SLACK = 0.002;

/** Farthest the hand's centre can be from the shoulder. */
export function maxReach(arm: ArmGeometry = REACH_ARM): number {
  return arm.maxStretch * (arm.upper + arm.fore);
}

/** The lowest the hand's centre goes (just off the floor). */
export function minHeight(arm: ArmGeometry = REACH_ARM): number {
  return arm.hover;
}

export interface Clamped {
  point: Vec3;
  /** True if `point` had to be moved to be reachable (raising it off the floor doesn't count). */
  clamped: boolean;
}

/**
 * The nearest point to `p` the hand can actually reach: above the floor,
 * clear of the base, and within the arm's stretch. `towards` is used when `p`
 * is right on the base's axis (no direction to go in): an angle about z.
 */
export function clampTarget(p: readonly [number, number, number], arm: ArmGeometry = REACH_ARM, towards = 0): Clamped {
  const [sx, sy, sz] = arm.shoulder;
  let r = Math.hypot(p[0] - sx, p[1] - sy);
  const angle = r > 1e-9 ? Math.atan2(p[1] - sy, p[0] - sx) : towards;
  // Lifting a point to just off the floor isn't "out of reach": that's where the hand goes anyway.
  const z = Math.max(p[2], minHeight(arm));
  let dz = z - sz;
  r = Math.max(r, arm.minRadius);
  const reach = maxReach(arm);
  const s = Math.hypot(r, dz);
  if (s > reach) {
    // Pull straight in towards the shoulder. That only ever raises a low
    // point, so it stays above the floor; it can bring a high one too close
    // to the base, so push that back out along the reach sphere.
    r *= reach / s;
    dz *= reach / s;
    if (r < arm.minRadius) {
      r = arm.minRadius;
      dz = Math.sign(dz) * Math.sqrt(reach * reach - r * r);
    }
  }
  const point: Vec3 = [sx + r * Math.cos(angle), sy + r * Math.sin(angle), sz + dz];
  const moved = Math.hypot(point[0] - p[0], point[1] - p[1], point[2] - z);
  return { point, clamped: moved > CLAMP_SLACK };
}

/**
 * Joint angles that put the hand at `target` (elbow up). `target` should be
 * reachable (see `clampTarget`); an unreachable one gets the closest stretch.
 * `prevYaw` keeps the base from spinning the long way round: the result is
 * the base angle nearest to it (the base turns freely, so it may be any
 * number of turns from zero).
 */
export function solveReach(target: readonly [number, number, number], arm: ArmGeometry = REACH_ARM, prevYaw = 0): ReachPose {
  const dx = target[0] - arm.shoulder[0];
  const dy = target[1] - arm.shoulder[1];
  const r = Math.hypot(dx, dy);
  let yaw = r > 1e-9 ? Math.atan2(dy, dx) : prevYaw;
  yaw += TAU * Math.round((prevYaw - yaw) / TAU);

  // The rest is a 2-link arm in the vertical plane through the target:
  // r outwards, d downwards from the shoulder.
  const d = arm.shoulder[2] - target[2];
  const { upper: l1, fore: l2 } = arm;
  const s2 = r * r + d * d;
  const cos = Math.min(1, Math.max(-1, (s2 - l1 * l1 - l2 * l2) / (2 * l1 * l2)));
  const elbow = Math.acos(cos); // >= 0: forearm bends down, so the elbow is up
  const shoulder = Math.atan2(d, r) - Math.atan2(l2 * Math.sin(elbow), l1 + l2 * Math.cos(elbow));
  return { yaw, shoulder, elbow };
}

/** Where the hand ends up for a pose (forward kinematics, for tests and checks). */
export function handPosition(pose: ReachPose, arm: ArmGeometry = REACH_ARM): Vec3 {
  const r = arm.upper * Math.cos(pose.shoulder) + arm.fore * Math.cos(pose.shoulder + pose.elbow);
  const d = arm.upper * Math.sin(pose.shoulder) + arm.fore * Math.sin(pose.shoulder + pose.elbow);
  return [arm.shoulder[0] + r * Math.cos(pose.yaw), arm.shoulder[1] + r * Math.sin(pose.yaw), arm.shoulder[2] - d];
}

/** The spot just off the floor where the hand starts (matches the target's pose in the XML). */
export const REACH_HOME: Vec3 = [0.45, 0, REACH_ARM.hover];

/**
 * The reach scene's arm in a running sim: holds the spot and lift, and
 * writes the target marker and joint commands each step.
 */
export class ReachArm {
  private spot: Vec3 = [...REACH_HOME];
  private liftM = 0;
  private aim: Clamped;
  private yaw = 0;

  private constructor(
    private readonly ids: { yaw: number; shoulder: number; elbow: number; mocap: number },
    /** Bodies that are part of the arm or its marker: never something to point at. */
    private readonly own: ReadonlySet<number>,
    private readonly arm: ArmGeometry,
  ) {
    this.aim = this.resolve();
  }

  /** Bind to a sim that has the reach scene's actuators and target, or null if it doesn't. */
  static find(sim: Sim, arm: ArmGeometry = REACH_ARM): ReachArm | null {
    const yaw = sim.actuatorId("yaw");
    const shoulder = sim.actuatorId("shoulder");
    const elbow = sim.actuatorId("elbow");
    const target = sim.bodyId("target");
    const base = sim.bodyId("base");
    if (yaw < 0 || shoulder < 0 || elbow < 0 || target < 0 || base < 0) return null;
    const mocap = sim.model.body_mocapid[target] as number;
    if (mocap < 0) return null;
    const root = sim.model.body_rootid[base] as number;
    const own = new Set<number>([target]);
    for (let b = 0; b < sim.model.nbody; b++) if (sim.model.body_rootid[b] === root) own.add(b);
    return new ReachArm({ yaw, shoulder, elbow, mocap }, own, arm);
  }

  /** The point the hand is heading for (already pulled in to what it can reach). */
  get point(): Vec3 {
    return [...this.aim.point];
  }

  /** True when the user is aiming somewhere the hand can't get to (it goes as near as it can). */
  get outOfReach(): boolean {
    return this.aim.clamped;
  }

  /** How far above the spot the hand is lifted (m). */
  get lift(): number {
    return this.liftM;
  }

  /** Is this body part of the arm (or its marker)? Pointing at those does nothing. */
  ownsBody(body: number): boolean {
    return this.own.has(body);
  }

  /**
   * Aim at a point on a surface. `normal` is the surface's outward unit
   * normal (default: straight up, the floor): the hand stays `hover` off it.
   */
  pointAt(p: readonly [number, number, number], normal: readonly [number, number, number] = [0, 0, 1]): void {
    const h = this.arm.hover;
    this.spot = [p[0] + normal[0] * h, p[1] + normal[1] * h, p[2] + normal[2] * h];
    this.aim = this.resolve();
  }

  /** Move the spot sideways by (dx, dy) metres, keeping its height. */
  nudge(dx: number, dy: number): void {
    this.spot = [this.spot[0] + dx, this.spot[1] + dy, this.spot[2]];
    this.aim = this.resolve();
  }

  /** Set the lift (m), kept within 0 to `maxLift`. */
  setLift(m: number): void {
    this.liftM = Math.min(Math.max(Number.isFinite(m) ? m : 0, 0), this.arm.maxLift);
    this.aim = this.resolve();
  }

  /** Back to the starting spot, not lifted (the sim itself is reset by the caller). */
  reset(): void {
    this.spot = [...REACH_HOME];
    this.liftM = 0;
    this.yaw = 0;
    this.aim = this.resolve();
  }

  /** Move the marker and command the joints. Call before every physics step. */
  apply(sim: Sim): void {
    const target = this.aim.point;
    const pose = solveReach(target, this.arm, this.yaw);
    this.yaw = pose.yaw;
    const { data } = sim;
    const m = 3 * this.ids.mocap;
    data.mocap_pos[m] = target[0];
    data.mocap_pos[m + 1] = target[1];
    data.mocap_pos[m + 2] = target[2];
    data.ctrl[this.ids.yaw] = pose.yaw;
    data.ctrl[this.ids.shoulder] = pose.shoulder;
    data.ctrl[this.ids.elbow] = pose.elbow;
  }

  private resolve(): Clamped {
    const [x, y, z] = this.spot;
    const prev = this.aim?.point;
    const towards = prev ? Math.atan2(prev[1] - this.arm.shoulder[1], prev[0] - this.arm.shoulder[0]) : 0;
    return clampTarget([x, y, z + this.liftM], this.arm, towards);
  }
}
