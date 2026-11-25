/**
 * Scores for claimed results: what a recipe's "score" means in each
 * environment, measured from the run itself with nothing but + - * / and
 * comparisons, so the same run gives the same score bit-for-bit on every
 * browser (the environments' own goals use `Math.atan2` / `Math.hypot`,
 * whose last bit can differ between browsers; see rollout.ts).
 *
 * Only the line track has a claim score so far: the lap time.
 * Pure: no DOM, no Three.js, no MuJoCo handle.
 */
import { BEND_RADIUS, HALF_STRAIGHT, OFF_TRACK, START } from "../envs/line";

export type LapState = "running" | "lap" | "off";

/** Watches the robot's (x, y) after every physics step and says when a lap is done (or it left the track). */
export interface LapWatcher {
  readonly state: LapState;
  /** Call after every physics step with the robot body's position. Returns the state. */
  update(x: number, y: number): LapState;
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
}

/** Environments that can carry a claimed score, and what it means there. */
export const CLAIM_SCORES: Readonly<Record<string, ScoreKind>> = {
  line: { watcher: lineLapWatcher, label: "Average lap time", unit: "s", better: "lower", seeds: Object.freeze([0, 1, 2, 3, 4, 5, 6, 7]) },
};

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
