/**
 * Words for the 3D view, for people who can't see it (#45).
 *
 * Screen readers get nothing from a WebGL canvas, so this turns where the
 * robot is into short plain sentences: a label for the view, a fuller
 * "Describe the scene" summary, and one sentence when the robot stops after
 * someone drives it ("Stopped. Moved 1.4 m forward."). Everything is
 * relative to where the robot started and the way it was facing, so no
 * compass or coordinates are needed.
 *
 * Pure logic: no DOM, no Three.js (unit-tested in Node).
 */

/** Where a robot is on the floor: position in metres, heading in radians (0 = +x, counter-clockwise is left). */
export interface FloorPose {
  x: number;
  y: number;
  yaw: number;
}

/** Heading (radians) of a body from its MuJoCo quaternion (w, x, y, z), about the up axis. */
export function yawOf(w: number, x: number, y: number, z: number): number {
  return Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
}

/** An angle in (-π, π]. */
function wrap(a: number): number {
  let r = a % (2 * Math.PI);
  if (r > Math.PI) r -= 2 * Math.PI;
  if (r <= -Math.PI) r += 2 * Math.PI;
  return r;
}

/** "37 cm" below a metre, "1.4 m" above (what a person can picture). */
export function distanceWords(d: number): string {
  const cm = Math.round(Math.abs(d) * 100);
  if (cm < 100) return `${cm} cm`;
  return `${(Math.round(Math.abs(d) * 10) / 10).toFixed(1)} m`;
}

/** Shorter moves than this count as "didn't move" (5 cm: a robot's middle drifts a little while it spins). */
const STILL_DISTANCE = 0.05;
/** Smaller turns than this count as "facing the same way" (10°). */
const STILL_TURN = (10 * Math.PI) / 180;

/** How `to` differs from `from`, in `from`'s own frame: metres ahead and to the left, and the turn (radians, + is left). */
export function relativeMove(from: FloorPose, to: FloorPose): { ahead: number; left: number; turn: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const c = Math.cos(from.yaw);
  const s = Math.sin(from.yaw);
  return { ahead: dx * c + dy * s, left: -dx * s + dy * c, turn: wrap(to.yaw - from.yaw) };
}

/** "forward", "back and to the left", "to the right"… for a move in the robot's own frame. */
function directionWords(ahead: number, left: number): string {
  const along = Math.abs(ahead);
  const side = Math.abs(left);
  const fb = ahead > 0 ? "forward" : "back";
  const lr = left > 0 ? "to the left" : "to the right";
  if (side < 0.4 * along) return fb;
  if (along < 0.4 * side) return lr;
  return `${fb} and ${lr}`;
}

/** "turned 90 degrees left" (to the nearest 5 degrees), or null for a small turn. */
function turnWords(turn: number): string | null {
  if (Math.abs(turn) < STILL_TURN) return null;
  const deg = Math.max(5, Math.round(Math.abs((turn * 180) / Math.PI) / 5) * 5);
  if (deg >= 180) return "turned around";
  return `turned ${deg} degrees ${turn > 0 ? "left" : "right"}`;
}

/**
 * What happened during one drive: "Stopped. Moved 1.4 m forward and turned 30 degrees left."
 * With `stillMoving` (it kept rolling after the driver let go): "Still moving. So far it moved …".
 */
export function describeMove(from: FloorPose, to: FloorPose, stillMoving = false): string {
  const m = relativeMove(from, to);
  const dist = Math.hypot(m.ahead, m.left);
  const turn = turnWords(m.turn);
  const lead = stillMoving ? "Still moving. So far it" : "Stopped. It";
  if (dist < STILL_DISTANCE) return turn ? `${lead} ${turn} on the spot.` : stillMoving ? "Still moving, near where it was." : "Stopped. It didn't move.";
  const moved = `${stillMoving ? "Still moving. So far it moved" : "Stopped. Moved"} ${distanceWords(dist)} ${directionWords(m.ahead, m.left)}`;
  return `${moved}${turn ? ` and ${turn}` : ""}.`;
}

/** Where the robot is now compared with where it started: "1.4 m ahead of where it started, turned 30 degrees left". */
export function whereWords(start: FloorPose, now: FloorPose): string {
  const m = relativeMove(start, now);
  const dist = Math.hypot(m.ahead, m.left);
  const turn = turnWords(m.turn);
  if (dist < STILL_DISTANCE) return turn ? `at its starting spot, ${turn}` : "at its starting spot, facing the way it started";
  const along = Math.abs(m.ahead);
  const side = Math.abs(m.left);
  let where: string;
  if (side < 0.4 * along) where = `${distanceWords(dist)} ${m.ahead > 0 ? "ahead of" : "behind"} where it started`;
  else if (along < 0.4 * side) where = `${distanceWords(dist)} to the ${m.left > 0 ? "left" : "right"} of where it started`;
  else where = `${distanceWords(dist)} from where it started, ${m.ahead > 0 ? "ahead" : "behind"} and to the ${m.left > 0 ? "left" : "right"}`;
  return `${where}, ${turn ?? "facing the way it started"}`;
}

export interface SceneFacts {
  /** What to call the robot ("Scout") or the scene ("Robot arm"). */
  name: string;
  /** Where the robot started and where it is now; null when the scene has no robot to drive. */
  start: FloorPose | null;
  now: FloorPose | null;
  /** The challenge the robot is in, if any: its name and its goal sentence. */
  challenge?: { name: string; goal: string } | null;
  /** How the robot is moved right now, one sentence ("Drive it with the arrow pad."), or null when nothing moves it. */
  howTo?: string | null;
}

/** The 3D view's label (kept short; screen readers read it when someone reaches the view). */
export function viewLabel(f: SceneFacts): string {
  if (!f.start || !f.now) return `3D view: ${f.name}`;
  return `3D view: ${f.name}, ${whereWords(f.start, f.now)}`;
}

/** The fuller summary "Describe the scene" speaks. */
export function describeScene(f: SceneFacts): string {
  const parts: string[] = [];
  if (!f.start || !f.now) parts.push(f.howTo ? `${f.name}.` : `${f.name}. There's no robot to drive in this scene.`);
  else parts.push(`${f.name} is ${whereWords(f.start, f.now)}.`);
  if (f.challenge) parts.push(`Challenge: ${f.challenge.name}. ${f.challenge.goal}`);
  if (f.howTo) parts.push(f.howTo);
  return parts.join(" ");
}

/** Robots slower than this (m/s, rad/s) count as stopped. */
const STOP_SPEED = 0.03;
const STOP_TURN_RATE = 0.1;
/** How long (sim seconds) the robot must stay still before "Stopped" is said. */
const STOP_HOLD = 0.3;
/** Say it anyway this long (sim seconds) after the driver let go, even if it's still rolling or wobbling. */
const STOP_GIVE_UP = 3;

/**
 * Watches one run of the sim and says once, after each drive, what the drive
 * did. Feed it the sim time, the robot's pose (null when there's no robot)
 * and whether someone is driving, every frame. It also remembers where the
 * robot started, for `whereWords`.
 */
export class MoveWatcher {
  /** Where the robot was when this run began (null until it's seen, or with no robot). */
  start: FloorPose | null = null;
  private last: { t: number; pose: FloorPose } | null = null;
  private driveFrom: FloorPose | null = null;
  private letGoAt: number | null = null;
  private stillSince: number | null = null;

  /** Forget everything (a new scene). */
  reset(): void {
    this.start = null;
    this.last = null;
    this.cancel();
  }

  private cancel(): void {
    this.driveFrom = null;
    this.letGoAt = null;
    this.stillSince = null;
  }

  /** Returns a sentence to announce when a drive has just ended, otherwise null. */
  update(t: number, pose: FloorPose | null, driving: boolean): string | null {
    if (!pose) {
      this.reset();
      return null;
    }
    // Time went back: the sim was reset (Reset, or MuJoCo's own reset). A new run.
    if (this.last && t < this.last.t) this.reset();
    if (!this.start) this.start = { ...pose };
    const prev = this.last;
    this.last = { t, pose: { ...pose } };
    if (driving) {
      // From where it was just before the drive began.
      if (!this.driveFrom) this.driveFrom = { ...(prev ? prev.pose : pose) };
      this.letGoAt = null;
      this.stillSince = null;
      return null;
    }
    if (!this.driveFrom) return null;
    if (this.letGoAt === null) this.letGoAt = t;
    const dt = prev ? t - prev.t : 0;
    if (dt <= 0) return null; // paused: wait
    const speed = Math.hypot(pose.x - prev!.pose.x, pose.y - prev!.pose.y) / dt;
    const turnRate = Math.abs(wrap(pose.yaw - prev!.pose.yaw)) / dt;
    if (speed < STOP_SPEED && turnRate < STOP_TURN_RATE) this.stillSince ??= t;
    else this.stillSince = null;
    const settled = this.stillSince !== null && t - this.stillSince >= STOP_HOLD;
    if (!settled && t - this.letGoAt < STOP_GIVE_UP) return null;
    const said = describeMove(this.driveFrom, pose, !settled);
    this.cancel();
    return said;
  }
}
