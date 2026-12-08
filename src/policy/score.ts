/**
 * Scores for claimed results: what a recipe's "score" means in each
 * environment, measured from the run itself with nothing but + - * / and
 * comparisons, so the same run gives the same score bit-for-bit on every
 * browser (the environments' own goals use `Math.atan2` / `Math.hypot`,
 * whose last bit can differ between browsers; see rollout.ts).
 *
 * Two worlds have a claim score: the line track (the lap time) and the
 * walkway (the time to its finish line, A7).
 * Pure: no DOM, no Three.js, no MuJoCo handle.
 */
import { BEND_RADIUS, HALF_STRAIGHT, OFF_TRACK, START } from "../envs/line";
import { fallen, offWalkway, WALK_FINISH_X } from "../envs/walk";
import type { Steering } from "./io";

/**
 * Where a run is: still going, finished the world's course cleanly ("lap":
 * a lap of the line track, or the walkway's finish line), or out ("off":
 * left the track or lane, or fell over).
 */
export type LapState = "running" | "lap" | "off";

/** Watches the robot's position after every physics step and says when its run is done (or out). */
export interface LapWatcher {
  readonly state: LapState;
  /**
   * Call after every physics step with the robot body's position (z up).
   * Returns the state. The line track ignores `z`; the walkway needs it to
   * see a fall (and counts a missing one as a fall).
   */
  update(x: number, y: number, z?: number): LapState;
}

/** True when (x, y) is further than `OFF_TRACK` from the oval line (same rule as the goal, without `Math.hypot`). */
export function offLineTrack(x: number, y: number): boolean {
  const A = HALF_STRAIGHT;
  const R = BEND_RADIUS;
  if (x >= -A && x <= A) {
    const ay = y < 0 ? -y : y;
    const d = ay - R;
    return d > OFF_TRACK || -d > OFF_TRACK;
  }
  const dx = x > 0 ? x - A : x + A;
  const d2 = dx * dx + y * y;
  const outer = R + OFF_TRACK;
  const inner = R - OFF_TRACK;
  return d2 > outer * outer || d2 < inner * inner;
}

/**
 * One lap of the line track, anticlockwise (the way the robot starts
 * facing; the page's goal also accepts a clockwise lap, a claim doesn't):
 * from the start,
 * round the right bend (x > the straights' end), along the top (y > 0),
 * round the left bend (x < -the straights' end), back onto the bottom
 * (y < 0), and across the start line (x ≥ the start's x). Leaving the track
 * at any point ends it as "off". The finish is the start line, so a
 * claimed lap time can be a few hundredths of a second shorter than the
 * page's goal time (which counts the angle swept round the oval's centre
 * and starts its clock once the robot moves): label it as the claim's own.
 */
export function lineLapWatcher(): LapWatcher {
  let stage = 0;
  let state: LapState = "running";
  return {
    get state() {
      return state;
    },
    update(x, y) {
      if (state !== "running") return state;
      if (offLineTrack(x, y)) return (state = "off");
      if (stage === 0 && x > HALF_STRAIGHT && y < 0) stage = 1;
      else if (stage === 1 && y > 0) stage = 2;
      else if (stage === 2 && x < -HALF_STRAIGHT && y > 0) stage = 3;
      else if (stage === 3 && y < 0) stage = 4;
      else if (stage === 4 && x >= START.x && x < 0) state = "lap";
      return state;
    },
  };
}

/**
 * The walkway's course (A7): from the start to the finish line, staying in
 * the lane and on its feet. The same rules and the same starting height
 * (the first step's) as the page's goal (src/envs/walk.ts). Two
 * differences, as on the line track: the claim checks from the first step
 * and times from 0, while the page's goal starts its clock once the robot
 * moves (so a robot that falls without moving is out here, and simply
 * never starts on the page).
 */
export function walkWatcher(): LapWatcher {
  let state: LapState = "running";
  let startZ: number | null = null;
  return {
    get state() {
      return state;
    },
    update(x, y, z) {
      if (state !== "running") return state;
      if (z === undefined || !(z === z)) return (state = "off");
      startZ ??= z;
      if (fallen(z, startZ) || offWalkway(y)) return (state = "off");
      if (x >= WALK_FINISH_X) state = "lap";
      return state;
    },
  };
}

/** How an environment's claim score is measured and reads (A6's UI). */
export interface ScoreKind {
  /** A fresh watcher for one run: when it stops being "running", the run ends. */
  watcher(): LapWatcher;
  /** Plain words: "Average lap time". */
  label: string;
  unit: "s";
  better: "lower" | "higher";
  /**
   * The world's standard starts (seeds) a claim is measured over, in order.
   * They belong to the world, not the sharer: a claim over any other list
   * (one lucky start repeated, or only the starts that worked) can't be
   * verified (critic #95). Seed 0 is the start "Watch it drive itself" plays.
   */
  seeds: readonly number[];
  /**
   * The steering a brain that reads a command (`command`, io.ts) gets for
   * the whole of every claim run, and while it plays the shared run with
   * nobody steering. It belongs to the world, like its starts: a walking
   * brain told to stand still only stands, so the walkway says "full speed
   * ahead". Leaving it out means no steering (zeros), as on the line track.
   * Changing it changes every claim in that world: bump `CLAIM_FORMAT`.
   */
  command?: Readonly<Steering>;
  /** Why a check measured no score, in plain words ("not every run finished a clean lap"). */
  unfinished: string;
}

/** Environments that can carry a claimed score, and what it means there. */
export const CLAIM_SCORES: Readonly<Record<string, ScoreKind>> = {
  line: { watcher: lineLapWatcher, label: "Average lap time", unit: "s", better: "lower", seeds: Object.freeze([0, 1, 2, 3, 4, 5, 6, 7]), unfinished: "not every run finished a clean lap" },
  walk: {
    watcher: walkWatcher,
    label: "Average time to the finish line",
    unit: "s",
    better: "lower",
    seeds: Object.freeze([0, 1, 2, 3, 4, 5, 6, 7]),
    command: Object.freeze({ forward: 1, turn: 0 }),
    unfinished: "not every run reached the finish line without falling over or leaving the walkway",
  },
};

/** The steering a world's claims (and its shared run, left alone) use: zeros unless the world says otherwise. */
export function claimCommand(env: string | null | undefined): Readonly<Steering> {
  const kind = env && Object.prototype.hasOwnProperty.call(CLAIM_SCORES, env) ? CLAIM_SCORES[env] : undefined;
  return kind?.command ?? NO_STEERING;
}

const NO_STEERING: Readonly<Steering> = Object.freeze({ forward: 0, turn: 0 });

/** The world's standard claim seeds, or null when the world has no claim score. */
export function standardSeeds(env: string | null | undefined): readonly number[] | null {
  return env && Object.prototype.hasOwnProperty.call(CLAIM_SCORES, env) ? CLAIM_SCORES[env]!.seeds : null;
}

/** Whether a claim's seeds are exactly the world's standard ones, in order (no repeats, none left out). */
export function isStandardClaim(env: string | null | undefined, seeds: readonly number[]): boolean {
  const std = standardSeeds(env);
  return !!std && seeds.length === std.length && seeds.every((s, i) => s === std[i]);
}

/**
 * Why a claim can't be checked, decided from the link alone before anything
 * is fetched or run (critic #95, #104), or null when it can be:
 * - `no-score`: the world has no claim score (maze, sumo, the playground…),
 *   so no run could ever measure one;
 * - `not-standard`: not measured from the world's standard starts;
 * - `impossible-score`: a number no run can produce here (every claim score
 *   today is a time, so it must be above zero).
 */
export type ClaimProblem = "no-score" | "not-standard" | "impossible-score";

export function claimProblem(env: string | null | undefined, claim: { score: number; seeds: readonly number[] }): ClaimProblem | null {
  const kind = env && Object.prototype.hasOwnProperty.call(CLAIM_SCORES, env) ? CLAIM_SCORES[env] : undefined;
  if (!kind) return "no-score";
  if (!isStandardClaim(env, claim.seeds)) return "not-standard";
  if (!Number.isFinite(claim.score) || (kind.unit === "s" && !(claim.score > 0))) return "impossible-score";
  return null;
}

/**
 * A claim's score in plain words, rounded for reading ("Average lap time:
 * 12.26 s over 8 runs"). The exact value stays in Details. Unknown
 * environments get a neutral "Score" with 2 decimals.
 */
export function formatClaimScore(env: string | undefined, score: number, runs: number): string {
  const kind = env && Object.prototype.hasOwnProperty.call(CLAIM_SCORES, env) ? CLAIM_SCORES[env] : undefined;
  const value = Number.isFinite(score) ? score.toFixed(2) : String(score);
  const over = `over ${runs} ${runs === 1 ? "run" : "runs"}`;
  return kind ? `${kind.label}: ${value} ${kind.unit} ${over}` : `Score: ${value} ${over}`;
}

/**
 * The same score as a phrase for inside a sentence ("average lap time
 * 12.26 s over 8 runs"), for the check's verdict line (#64).
 */
export function claimScorePhrase(env: string | undefined, score: number, runs: number): string {
  const kind = env && Object.prototype.hasOwnProperty.call(CLAIM_SCORES, env) ? CLAIM_SCORES[env] : undefined;
  const value = Number.isFinite(score) ? score.toFixed(2) : String(score);
  const over = `over ${runs} ${runs === 1 ? "run" : "runs"}`;
  return kind ? `${kind.label.toLowerCase()} ${value} ${kind.unit} ${over}` : `a score of ${value} ${over}`;
}

/** Why a check measured no score in this world, in plain words. */
export function unfinishedWords(env: string | null | undefined): string {
  const kind = env && Object.prototype.hasOwnProperty.call(CLAIM_SCORES, env) ? CLAIM_SCORES[env] : undefined;
  return kind?.unfinished ?? "not every run finished";
}
