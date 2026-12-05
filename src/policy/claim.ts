/**
 * Measuring a claimed result: run a policy once per seed, the same way on
 * every device, and sum it up as the `ClaimedResult` a recipe carries.
 * A5's training script makes claims with this; A6's "Check it on this
 * device" re-runs exactly this and compares.
 *
 * The rules (part of the claim format, so changing them means bumping
 * `CLAIM_FORMAT`):
 * - each seed runs `rollout()` from `seedPose(start, seed)` until the
 *   environment's watcher (`CLAIM_SCORES`, score.ts, arithmetic only) says the lap is done or the robot
 *   left the track, or the environment's time limit;
 * - nobody steers: a brain that reads a steering command (`command`, io.ts)
 *   reads the world's fixed command (`claimCommand()`, score.ts) for the
 *   whole run, on every device: zeros on the line track, full speed ahead
 *   on the walkway;
 * - the claim's trace hash is SHA-256 of `paya/claim v1\n` followed by one
 *   line per seed, in the claim's order: `<seed> <trace hash>\n`;
 * - the score is the mean lap time in seconds (sum of the runs' final
 *   `time`, in seed order, divided by the number of seeds). It only exists
 *   when every seed finished a lap.
 *
 * Pure: no DOM, no Three.js.
 */
import { simView, type Environment } from "../envs";
import type { Mujoco } from "../physics/engine";
import { ROBOT_BODY } from "../robot/compile";
import type { AnyRobotSpec } from "../robot/humanoidSpec";
import type { PreparedIngredient } from "../robot/ingredient";
import { sha256Hex } from "../share/hash";
import type { ClaimedResult, PolicyIO } from "../share/link";
import { currentEngine } from "../share/version";
import type { Mlp } from "./mlp";
import { rollout } from "./rollout";
import { CLAIM_SCORES, claimCommand, type LapState } from "./score";

export const CLAIM_FORMAT = "paya/claim v1";

export interface SeedRun {
  seed: number;
  traceHash: string;
  steps: number;
  /** Simulated seconds when the run ended (the lap time when `lap` is "lap"). */
  time: number;
  lap: LapState;
  instabilities: number;
  /** Why the policy stopped early, or null. */
  error: string | null;
}

export interface ClaimRun {
  /** Every seed, in order. */
  runs: SeedRun[];
  traceHash: string;
  /** Mean lap time (or time to the finish), or null when some seed didn't finish cleanly. */
  score: number | null;
  /** The claim, when every seed finished a clean lap with zero instability. */
  claim: ClaimedResult | null;
}

export type ClaimOutcome = { ok: true; result: ClaimRun } | { ok: false; errors: string[] };

export interface ClaimOptions {
  spec: AnyRobotSpec;
  /** A rover's own parts, by id (see `RolloutOptions.parts`). */
  parts?: (id: string) => PreparedIngredient | undefined;
  env: Environment;
  mlp: Mlp;
  io: PolicyIO;
  seeds: readonly number[];
  /** Called after each seed's run (progress). */
  onSeed?(run: SeedRun, index: number): void;
}

/** The claim trace hash over per-seed trace hashes, in order. */
export function claimTraceHash(runs: readonly { seed: number; traceHash: string }[]): string {
  return sha256Hex(`${CLAIM_FORMAT}\n` + runs.map((r) => `${r.seed} ${r.traceHash}\n`).join(""));
}

/** Run a policy over the seeds and measure its claim. Never throws for bad inputs (returns the reasons). */
export function measureClaim(mj: Mujoco, opts: ClaimOptions): ClaimOutcome {
  const kind = Object.prototype.hasOwnProperty.call(CLAIM_SCORES, opts.env.id) ? CLAIM_SCORES[opts.env.id] : undefined;
  if (!kind) return { ok: false, errors: [`Scores can't be claimed in "${opts.env.name}" yet.`] };
  if (opts.seeds.length === 0) return { ok: false, errors: ["A claim needs at least one seed."] };
  const runs: SeedRun[] = [];
  const command = claimCommand(opts.env.id);
  const steer = () => command;
  for (const seed of opts.seeds) {
    const watcher = kind.watcher();
    let body: ReturnType<typeof simView> | null = null;
    const r = rollout(mj, {
      spec: opts.spec,
      parts: opts.parts,
      env: opts.env,
      mlp: opts.mlp,
      io: opts.io,
      seed,
      steer,
      stopWhen(sim) {
        body ??= simView(sim);
        const [x, y, z] = body.body(ROBOT_BODY);
        return watcher.update(x, y, z) !== "running";
      },
    });
    if (!r.ok) return r;
    const run: SeedRun = {
      seed,
      traceHash: r.result.traceHash,
      steps: r.result.steps,
      time: r.result.time,
      lap: watcher.state,
      instabilities: r.result.instabilities,
      error: r.result.error,
    };
    runs.push(run);
    opts.onSeed?.(run, runs.length - 1);
  }
  const traceHash = claimTraceHash(runs);
  const clean = runs.every((r) => r.lap === "lap" && r.instabilities === 0 && r.error === null);
  let score: number | null = null;
  if (clean) {
    let sum = 0;
    for (const r of runs) sum += r.time;
    score = sum / runs.length;
  }
  const claim: ClaimedResult | null = score === null ? null : { score, traceHash, seeds: [...opts.seeds], engine: currentEngine() };
  return { ok: true, result: { runs, traceHash, score, claim } };
}
