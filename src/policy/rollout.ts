/**
 * One full, headless run of a policy: a robot in an environment, started
 * from a seed's pose, driven by the policy for a fixed time (or until the
 * goal ends), with its trace hash. The same inputs give the same trace hash
 * in Node, Chromium and JavaScriptCore: physics is MuJoCo's WASM build (it
 * imports no JS Math functions) and the network is our fixed-order float64
 * forward pass with fixed activations.
 *
 * Two inputs still pass through JS `Math.*`: the scene's start orientation
 * and track geometry (compile.ts / envs), which are rounded to a few
 * decimals when written to MJCF, so a last-bit difference can't reach the
 * model; and goals (`Math.atan2` / `Math.hypot`), which can only change
 * *when* a run stops. So claims should use fixed-length runs (the default,
 * `stopWhenDone: false`) and score from the run itself.
 *
 * This is what a claimed result is measured with (A5) and what "Check it on
 * this device" re-runs (A6). Pure: no DOM, no Three.js.
 */
import { bodyScene, GoalTracker, simView, type Environment, type TrackedStatus } from "../envs";
import { Sim, type Mujoco } from "../physics/engine";
import { ROBOT_BODY, type Pose } from "../robot/compile";
import type { AnyRobotSpec } from "../robot/humanoidSpec";
import type { PreparedIngredient } from "../robot/ingredient";
import type { PolicyIO } from "../share/link";
import { brainWorkProblem } from "./cost";
import { PolicyDriver, TraceHasher } from "./driver";
import { bindPolicy, type SteerSource } from "./io";
import type { Mlp } from "./mlp";

/** Largest seed (seeds are whole numbers 0..2^32-1). */
export const MAX_SEED = 0xffffffff;

/** Seed 0 starts exactly at the environment's start pose. */
export const isSeed = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x >= 0 && x <= MAX_SEED;

/** mulberry32: integer-only, so the same seed gives the same numbers everywhere. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
}

/**
 * The start pose for a seed: seed 0 is the environment's own start; any
 * other seed nudges it by up to ±1 cm in x and y (0.1 mm steps) and ±0.05 rad
 * of heading (0.001 rad steps), so a policy is measured over slightly
 * different starts rather than one memorised one.
 */
export function seedPose(start: Pose, seed: number): Pose {
  if (!isSeed(seed)) throw new Error(`seedPose: ${seed} isn't a seed (a whole number 0..${MAX_SEED})`);
  if (seed === 0) return { ...start };
  const next = prng(seed);
  const dx = ((next() % 201) - 100) / 10000;
  const dy = ((next() % 201) - 100) / 10000;
  const dyaw = ((next() % 101) - 50) / 1000;
  return { x: start.x + dx, y: start.y + dy, yaw: start.yaw + dyaw };
}

export interface RolloutOptions {
  /** A rover, or a humanoid (A7). */
  spec: AnyRobotSpec;
  /** A rover's own parts (`spec.ingredients`), by id: gated ingredients only (see `bodyScene`). */
  parts?: (id: string) => PreparedIngredient | undefined;
  env: Environment;
  mlp: Mlp;
  io: PolicyIO;
  seed: number;
  /** Simulated seconds to run (default: the environment's time limit). */
  seconds?: number;
  /** Stop as soon as the goal succeeds or fails (default false: a fixed-length run, see above). */
  stopWhenDone?: boolean;
  /** Called with the sim after every step (tests, progress). */
  onStep?(sim: Sim): void;
  /**
   * Checked after every step (after `onStep`): true ends the run there. For
   * stop rules that are bit-identical everywhere (claims use the arithmetic
   * lap watcher in score.ts), unlike `stopWhenDone`.
   */
  stopWhen?(sim: Sim): boolean;
  /** Steering for brains that read a command (default: none, so zeros; claims pass the world's fixed command, `claimCommand()` in score.ts). */
  steer?: SteerSource;
}

export interface RolloutResult {
  traceHash: string;
  /** Physics steps run. */
  steps: number;
  /** Simulated seconds at the end. */
  time: number;
  goal: TrackedStatus;
  /** Silent MuJoCo resets (must be 0 for a valid run). */
  instabilities: number;
  /** Why the policy stopped early, or null. */
  error: string | null;
  /** The robot body's final position. */
  final: [number, number, number];
}

export type RolloutOutcome = { ok: true; result: RolloutResult } | { ok: false; errors: string[] };

/** Run a policy once. Never throws for a bad seed, contract or spec (returns the reasons). */
export function rollout(mj: Mujoco, opts: RolloutOptions): RolloutOutcome {
  if (!isSeed(opts.seed)) return { ok: false, errors: [`${String(opts.seed).slice(0, 20)} isn't a seed (a whole number from 0 to ${MAX_SEED}).`] };
  const env: Environment = { ...opts.env, start: seedPose(opts.env.start, opts.seed) };
  const built = bodyScene(env, opts.spec, opts.parts);
  if (!built.ok) return { ok: false, errors: built.errors };
  const sim = new Sim(mj, built.xml);
  try {
    // #158: a brain no phone could keep up with is refused before it runs.
    const tooMuch = brainWorkProblem(opts.mlp, opts.io.controlHz, sim.timestep);
    if (tooMuch) return { ok: false, errors: [tooMuch] };
    const bound = bindPolicy(sim, opts.io, opts.mlp, opts.steer);
    if (!bound.ok) return { ok: false, errors: bound.errors };
    const driver = new PolicyDriver(sim, opts.mlp, bound.binding, opts.io.controlHz);
    const trace = new TraceHasher(sim);
    const tracker = new GoalTracker(env);
    const view = simView(sim);
    const stopWhenDone = opts.stopWhenDone ?? false;
    const steps = Math.round((opts.seconds ?? env.timeLimit) / sim.timestep);
    let status = tracker.status;
    let n = 0;
    // The page loop checks the goal before each step, on the state the
    // previous step left; checking right after each step sees the same states.
    for (; n < steps; n++) {
      driver.beforeStep();
      sim.step();
      trace.record(sim);
      opts.onStep?.(sim);
      status = tracker.update(view);
      if (driver.state === "failed") {
        n++;
        break;
      }
      if (stopWhenDone && status.state !== "running") {
        n++;
        break;
      }
      if (opts.stopWhen?.(sim)) {
        n++;
        break;
      }
    }
    return {
      ok: true,
      result: {
        traceHash: trace.hex(),
        steps: n,
        time: sim.time,
        goal: { ...status },
        instabilities: sim.instabilityCount(),
        error: driver.error,
        final: view.body(ROBOT_BODY),
      },
    };
  } finally {
    sim.dispose();
  }
}
