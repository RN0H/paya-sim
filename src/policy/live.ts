/**
 * A policy driving the robot in the page's live sim: the same control tick
 * as programs (src/app/loop.ts calls `beforeStep()` before every physics
 * step), started from the scene's start (seed 0's pose), so what plays is
 * the shared run itself. Playing it checks nothing: "Check it on this
 * device" (A6) re-runs the claim separately.
 *
 * It also hashes the first `traceSteps` steps it drives (the same trace
 * hash as `rollout()`), so tests can prove the page runs a policy exactly
 * as the headless runner does. Pure: no DOM, no Three.js.
 */
import type { Sim } from "../physics/engine";
import type { AnyRobotSpec } from "../robot/humanoidSpec";
import type { PolicyRef } from "../share/link";
import { brainWorkProblem } from "./cost";
import { PolicyDriver, TraceHasher } from "./driver";
import { madeForThisBody } from "./fit";
import { bindPolicy, readsCommand, type PolicyBinding, type SteerSource } from "./io";
import type { Mlp } from "./mlp";

export const OTHER_BODY = "This robot's brain was made for a different body, so we won't run it on this one. Open the original link to watch it.";

/** Physics steps the live run hashes by default (10 s at the usual 2 ms step). */
export const LIVE_TRACE_STEPS = 5000;

export class LivePolicy {
  readonly driver: PolicyDriver;
  private readonly trace: TraceHasher;
  private recorded = 0;
  private stepped = false;

  constructor(
    private readonly sim: Sim,
    mlp: Mlp,
    private readonly binding: PolicyBinding,
    controlHz: number,
    private readonly traceSteps = LIVE_TRACE_STEPS,
    /** True when the brain reads a steering command, so the drive pad steers it. */
    readonly steerable = false,
  ) {
    this.driver = new PolicyDriver(sim, mlp, binding, controlHz);
    this.trace = new TraceHasher(sim);
  }

  /** The sim this run drives (a scene change means a new run). */
  get target(): Sim {
    return this.sim;
  }

  /** Call before every physics step of the live loop. Never holds physics. */
  beforeStep(): boolean {
    // The state the previous step left: what rollout() records after each step.
    if (this.stepped && this.recorded < this.traceSteps) {
      this.trace.record(this.sim);
      this.recorded++;
    }
    this.stepped = true;
    return this.driver.beforeStep();
  }

  /** Stop driving: the motors the brain drove go to 0 (the robot coasts to a stop). */
  release(): void {
    this.binding.release(this.sim);
  }

  /** The trace hash of the first `steps` steps, once that many have run (null before). */
  traceHash(): { steps: number; hash: string | null } {
    return { steps: this.recorded, hash: this.recorded >= this.traceSteps ? this.trace.hex() : null };
  }
}

export type LiveStart = { ok: true; run: LivePolicy } | { ok: false; errors: string[] };

/**
 * Start a policy on the robot in `sim` (which must be the scene built from
 * `spec`). Resets the sim first, so the run starts from the beginning.
 * Refuses a policy made for another body. `steer` (the drive pad) steers a
 * brain that reads a steering command; once steered, the run is no longer
 * the shared run itself, so its trace hash can differ from the claim's.
 */
export function startLivePolicy(sim: Sim, spec: AnyRobotSpec, policy: PolicyRef, mlp: Mlp, traceSteps = LIVE_TRACE_STEPS, steer?: SteerSource): LiveStart {
  if (!madeForThisBody(policy, spec)) return { ok: false, errors: [OTHER_BODY] };
  // #158: a brain no phone could keep up with is refused before it drives.
  const tooMuch = brainWorkProblem(mlp, policy.io.controlHz, sim.timestep);
  if (tooMuch) return { ok: false, errors: [tooMuch] };
  const bound = bindPolicy(sim, policy.io, mlp, steer);
  if (!bound.ok) return { ok: false, errors: bound.errors };
  sim.reset();
  return { ok: true, run: new LivePolicy(sim, mlp, bound.binding, policy.io.controlHz, traceSteps, readsCommand(policy.io)) };
}
