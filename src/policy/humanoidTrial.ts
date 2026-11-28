/**
 * A7: try a walking brain on the G1 humanoid, headless. Used by
 * `npm run policy-check -- --humanoid g1 <file>` so the owner can tell in
 * one command whether a downloaded G1 walking policy keeps the body up and
 * walks, before it becomes a recipe; and by the humanoid's tests.
 *
 * The brain reads mjlab's velocity-task inputs (`G1_MJLAB_IO`) and drives
 * every joint's servo around the standing pose, 50 times a second, on the
 * walkway. Pure: no DOM, no Three.js.
 */
import { fallen, WALK_FINISH_X, WALK_START, WALKWAY } from "../envs/walk";
import { Sim, type Mujoco } from "../physics/engine";
import { ROBOT_BODY } from "../robot/compile";
import { compileHumanoid, G1_MJLAB_IO } from "../robot/humanoid";
import { hashSimState } from "../share/hash";
import { PolicyDriver } from "./driver";
import { bindPolicy, type Steering } from "./io";
import type { Mlp } from "./mlp";

export interface HumanoidTrial {
  /** Simulated seconds run (stops early if it falls or the brain fails). */
  seconds: number;
  /** Seconds before it fell, or null if it stayed up the whole time. */
  fellAt: number | null;
  /** How far the body moved forward (+x), in metres. */
  forward: number;
  /** How far it drifted sideways, in metres (signed, left positive). */
  sideways: number;
  /** Simulated time it crossed the walkway's finish line, or null. */
  finishedAt: number | null;
  /** Silent MuJoCo resets (must be 0). */
  instabilities: number;
  /** Why the brain was stopped, or null. */
  error: string | null;
}

export type HumanoidTrialOutcome = { ok: true; trial: HumanoidTrial } | { ok: false; errors: string[] };

/**
 * Run `mlp` on the G1 for `seconds`, steered by a fixed `command`
 * (forward and turn, -1 to 1, scaled by the contract's top speeds).
 */
export function trialOnHumanoid(mj: Mujoco, mlp: Mlp, command: Readonly<Steering>, seconds = 20): HumanoidTrialOutcome {
  const sim = new Sim(mj, compileHumanoid("g1", { pose: WALK_START, world: WALKWAY.world }));
  try {
    const bound = bindPolicy(sim, G1_MJLAB_IO, mlp, () => command);
    if (!bound.ok) return { ok: false, errors: bound.errors };
    const driver = new PolicyDriver(sim, mlp, bound.binding, G1_MJLAB_IO.controlHz);
    const root = sim.bodyId(ROBOT_BODY);
    const z = () => sim.data.xpos[3 * root + 2]!;
    const startZ = z();
    let fellAt: number | null = null;
    let finishedAt: number | null = null;
    const steps = Math.round(seconds / sim.timestep);
    for (let n = 0; n < steps; n++) {
      driver.beforeStep();
      sim.step();
      if (driver.state === "failed" || sim.instabilityCount() > 0) break;
      if (finishedAt === null && sim.data.xpos[3 * root]! >= WALK_FINISH_X) finishedAt = sim.time;
      if (fallen(z(), startZ)) {
        fellAt = sim.time;
        break;
      }
    }
    return {
      ok: true,
      trial: {
        seconds: sim.time,
        fellAt,
        forward: sim.data.xpos[3 * root]! - WALK_START.x,
        sideways: sim.data.xpos[3 * root + 1]! - WALK_START.y,
        finishedAt,
        instabilities: sim.instabilityCount(),
        error: driver.error,
      },
    };
  } finally {
    sim.dispose();
  }
}

export interface HumanoidReply {
  /** `hashSimState` after `seconds` of the G1 holding its standing pose with no brain. */
  standHash: string;
  instabilities: number;
  /** The inputs `G1_MJLAB_IO` gives a brain after 0.5 s standing, with a made-up previous output and steering. */
  observation: number[];
  /** `trialOnHumanoid` with `testBrain()`, told to walk forward. */
  trial: HumanoidTrial | null;
}

/**
 * A fixed 99→29 network with small, varied weights (integer arithmetic,
 * then one division), so a trial with it exercises every input and the
 * network's arithmetic, not just the physics.
 */
export function testBrain(): Mlp {
  const weight = Float64Array.from({ length: 99 * 29 }, (_, i) => (((i * 7919) % 201) - 100) / 20000);
  const bias = Float64Array.from({ length: 29 }, (_, i) => ((i % 7) - 3) / 100);
  return { layers: [{ inSize: 99, outSize: 29, weight, bias, activation: "tanh" }] };
}

/** A7: the G1 humanoid's physics, inputs and brain path, for comparing a browser with Node bit for bit (test hook `humanoidCheck`). */
export function humanoidCheck(mj: Mujoco, seconds: number): HumanoidReply {
  const sim = new Sim(mj, compileHumanoid("g1"));
  let standHash: string;
  let instabilities: number;
  let observation: number[];
  try {
    sim.advance(0.5);
    const bound = bindPolicy(sim, G1_MJLAB_IO, testBrain(), () => ({ forward: 0.5, turn: -1 }));
    if (!bound.ok) throw new Error(bound.errors.join(" "));
    const prev = Float64Array.from({ length: 29 }, (_, i) => (i - 14) / 10);
    observation = Array.from(bound.binding.observe(sim, prev));
    sim.advance(seconds - 0.5);
    standHash = hashSimState({ time: sim.time, qpos: sim.data.qpos, qvel: sim.data.qvel, ctrl: sim.data.ctrl });
    instabilities = sim.instabilityCount();
  } finally {
    sim.dispose();
  }
  const r = trialOnHumanoid(mj, testBrain(), { forward: 1, turn: 0 }, seconds);
  return { standHash, instabilities, observation, trial: r.ok ? r.trial : null };
}
