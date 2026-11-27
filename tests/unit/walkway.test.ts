/**
 * A7 part 2 (critic #75, second half): the walkway, a world with a walking
 * score. Its page goal (src/envs/walk.ts) and its claim watcher
 * (`walkWatcher`, src/policy/score.ts) apply the same rules (finish line,
 * lane, falling over), and the world owns the steering a claim runs with
 * (`claimCommand`), as it owns its starts. Node only.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { findEnv, GoalTracker, type EnvView } from "../../src/envs";
import { FALL_FRACTION, WALK_DISTANCE, WALK_FINISH_X, WALK_LANE_HALF, WALK_START, WALKWAY } from "../../src/envs/walk";
import { loadEngine, type Mujoco } from "../../src/physics/engine";
import { claimTraceHash, measureClaim } from "../../src/policy/claim";
import type { Mlp } from "../../src/policy/mlp";
import { canTimeIn } from "../../src/policy/ownClaim";
import { rollout } from "../../src/policy/rollout";
import { checkClaim, checkOutcome } from "../../src/policy/verify";
import { CLAIM_SCORES, claimCommand, formatClaimScore, isStandardClaim, unfinishedWords, walkWatcher } from "../../src/policy/score";
import { templateSpec } from "../../src/robot/templates";
import { deviceDetails } from "../../src/share/details";
import { hashRobotSpec } from "../../src/share/hash";
import type { PolicyIO } from "../../src/share/link";

let mj: Mujoco;
beforeAll(async () => {
  mj = await loadEngine();
});

const spec = templateSpec("scout");

/** A linear brain: `out[o] = bias[o] + sum_i w[o][i] * x[i]`. */
function linear(rows: number[][], bias: number[]): Mlp {
  const inSize = rows[0]!.length;
  return { layers: [{ inSize, outSize: rows.length, weight: Float64Array.from(rows.flat()), bias: Float64Array.from(bias), activation: "linear" }] };
}

/** A "walking" brain for the rover: the forward command drives both wheels, nothing else moves it. */
const COMMAND_IO: PolicyIO = {
  observation: [{ source: "command", size: 1 }],
  action: { actuators: ["left", "right"], scale: [1, 1] },
  controlHz: 50,
};
const COMMAND_MLP = linear([[10], [10]], [0, 0]);

/** A brain that ignores steering and spins on the spot (never reaches the finish). */
const SPIN_IO: PolicyIO = { observation: [{ source: "time", size: 1 }], action: { actuators: ["left", "right"], scale: [1, 1] }, controlHz: 50 };
const SPIN_MLP = linear([[0], [0]], [-6, 6]);

const SEEDS = [0, 1, 2, 3, 4, 5, 6, 7];

/** The command brain's walkway claim on Scout, over the standard starts. */
const GOLDEN_WALK_CLAIM = { traceHash: "b39734c02b0e49b0818e255b268abcceeb3a224f921569017ce70838c35a78c2", score: 5.728249999999591 };

describe("the walkway world", () => {
  it("is a world you can pick and open by link", () => {
    expect(findEnv("walk")).toBe(WALKWAY);
    expect(WALKWAY.goal).toMatch(/finish line/);
    expect(WALKWAY.goal).toMatch(/leaving the walkway/);
    expect(WALKWAY.goal).toContain(`${WALK_DISTANCE} m`);
    expect(WALK_FINISH_X).toBe(WALK_START.x + WALK_DISTANCE);
  });

  /** A view of a robot at (x, y, z) at time t. */
  const at = (time: number, x: number, y = 0, z = 0.8): EnvView => ({ time, body: () => [x, y, z] });

  it("the page goal: the finish line succeeds, falling or leaving the lane fails", () => {
    const run = (views: EnvView[]) => {
      const tr = new GoalTracker(WALKWAY);
      for (const v of views) tr.update(v);
      return tr.status;
    };
    expect(run([at(0, 0), at(1, 1), at(2, 2), at(3, WALK_FINISH_X)])).toMatchObject({ state: "success", message: "Over the finish line!" });
    expect(run([at(0, 0), at(1, 1), at(2, 2), at(3, WALK_FINISH_X - 0.001)]).state).toBe("running");
    // Hips at 0.8 m dropping below 0.4 m is a fall.
    expect(run([at(0, 0), at(1, 1), at(2, 1.1, 0, 0.8 * FALL_FRACTION - 0.01)])).toMatchObject({ state: "fail", message: expect.stringMatching(/fell over/) });
    expect(run([at(0, 0), at(1, 1), at(2, 1.1, 0, 0.8 * FALL_FRACTION + 0.01)]).state).toBe("running");
    expect(run([at(0, 0), at(1, 1), at(2, 1.2, WALK_LANE_HALF + 0.01)])).toMatchObject({ state: "fail", message: expect.stringMatching(/Off the walkway/) });
    expect(run([at(0, 0), at(1, 1), at(2, 1.2, -WALK_LANE_HALF - 0.01)]).state).toBe("fail");
    expect(run([at(0, 0), at(1, 1), at(2, 1.2, WALK_LANE_HALF)]).state).toBe("running");
  });

  it("the page goal measures a fall from the height at the first step, as the claim watcher does", () => {
    const tr = new GoalTracker(WALKWAY);
    // Standing at 0.8 m before it moves, then sagging as it sets off.
    tr.update(at(0.002, 0, 0, 0.8));
    tr.update(at(0.5, 0, 0, 0.6));
    expect(tr.update(at(1, 0.1, 0, 0.39))).toMatchObject({ state: "fail", message: expect.stringMatching(/fell over/) });
    const w = walkWatcher();
    w.update(0, 0, 0.8);
    w.update(0, 0, 0.6);
    expect(w.update(0.1, 0, 0.39)).toBe("off");
    // Reset starts over: the new attempt's first step sets the height again.
    expect(tr.update(at(0.002, 0, 0, 0.3)).state).toBe("running");
    expect(tr.update(at(1, 0.1, 0, 0.2)).state).toBe("running");
  });

  it("the claim watcher applies the same rules, with arithmetic only", () => {
    const w = walkWatcher();
    expect(w.update(0, 0, 0.8)).toBe("running");
    expect(w.update(2, 0.5, 0.5)).toBe("running");
    expect(w.update(WALK_FINISH_X, 0, 0.7)).toBe("lap");
    // Latched.
    expect(w.update(0, 5, 0)).toBe("lap");

    const fall = walkWatcher();
    fall.update(0, 0, 0.8);
    expect(fall.update(1, 0, 0.39)).toBe("off");
    expect(fall.update(WALK_FINISH_X, 0, 0.8)).toBe("off");

    const lane = walkWatcher();
    lane.update(0, 0, 0.1);
    expect(lane.update(1, -WALK_LANE_HALF - 1e-9, 0.1)).toBe("off");

    // No height (or not a number) can't show it's upright: never a finish.
    expect(walkWatcher().update(WALK_FINISH_X, 0)).toBe("off");
    expect(walkWatcher().update(WALK_FINISH_X, 0, NaN)).toBe("off");
  });

  it("has a claim score with its own standard starts and a fixed command", () => {
    const kind = CLAIM_SCORES.walk!;
    expect(kind.better).toBe("lower");
    expect(kind.seeds).toEqual(SEEDS);
    expect(Object.isFrozen(kind.seeds)).toBe(true);
    expect(isStandardClaim("walk", SEEDS)).toBe(true);
    expect(isStandardClaim("walk", [0, 0, 0, 0, 0, 0, 0, 0])).toBe(false);
    expect(claimCommand("walk")).toEqual({ forward: 1, turn: 0 });
    expect(Object.isFrozen(claimCommand("walk"))).toBe(true);
    // The line track, other worlds and odd ids: no steering.
    for (const env of ["line", "maze", "playground", null, undefined, "__proto__", "toString"]) expect(claimCommand(env)).toEqual({ forward: 0, turn: 0 });
    expect(formatClaimScore("walk", 4.2361, 8)).toBe("Average time to the finish line: 4.24 s over 8 runs");
    expect(unfinishedWords("walk")).toMatch(/finish line/);
    expect(unfinishedWords("line")).toBe("not every run finished a clean lap");
    expect(unfinishedWords("__proto__")).toBe("not every run finished");
  });

  it("home-made brains are still only timed on the line track", () => {
    expect(canTimeIn("walk")).toBe(false);
    expect(canTimeIn("line")).toBe(true);
  });
});

describe("claims on the walkway", () => {
  it("a brain that reads a command gets the world's command: it crosses the finish on every start", () => {
    const out = measureClaim(mj, { spec, env: WALKWAY, mlp: COMMAND_MLP, io: COMMAND_IO, seeds: SEEDS });
    if (!out.ok) throw new Error(out.errors.join(" "));
    const { runs, score, claim, traceHash } = out.result;
    expect(runs).toHaveLength(SEEDS.length);
    for (const r of runs) {
      expect(r.lap, `seed ${r.seed}`).toBe("lap");
      expect(r.instabilities).toBe(0);
      expect(r.error).toBeNull();
      expect(r.time).toBeLessThan(WALKWAY.timeLimit);
    }
    expect(score).not.toBeNull();
    expect(score!).toBeGreaterThan(0.5);
    expect(claim).toMatchObject({ score, traceHash, seeds: SEEDS });
    expect(traceHash).toBe(claimTraceHash(runs));

    // Golden: recorded when this was written (Node, MuJoCo 3.17.0). If it changes, the walkway's
    // claims changed: that needs a CLAIM_FORMAT bump, not a new golden value.
    expect(traceHash).toBe(GOLDEN_WALK_CLAIM.traceHash);
    expect(score).toBe(GOLDEN_WALK_CLAIM.score);
    // Bit-for-bit the same on a second measurement.
    const again = measureClaim(mj, { spec, env: WALKWAY, mlp: COMMAND_MLP, io: COMMAND_IO, seeds: SEEDS });
    expect(again.ok && again.result.traceHash).toBe(traceHash);
    expect(again.ok && again.result.score).toBe(score);
  });

  it("the claim's run is the run steered by the world's command (not an unsteered one)", () => {
    const out = measureClaim(mj, { spec, env: WALKWAY, mlp: COMMAND_MLP, io: COMMAND_IO, seeds: [0] });
    if (!out.ok) throw new Error(out.errors.join(" "));
    const steps = out.result.runs[0]!.steps;
    const seconds = steps * 0.002;
    const steered = rollout(mj, { spec, env: WALKWAY, mlp: COMMAND_MLP, io: COMMAND_IO, seed: 0, seconds, steer: () => ({ forward: 1, turn: 0 }) });
    const still = rollout(mj, { spec, env: WALKWAY, mlp: COMMAND_MLP, io: COMMAND_IO, seed: 0, seconds });
    if (!steered.ok || !still.ok) throw new Error("rollout failed");
    expect(steered.result.steps).toBe(steps);
    expect(steered.result.traceHash).toBe(out.result.runs[0]!.traceHash);
    expect(still.result.traceHash).not.toBe(steered.result.traceHash);
    // Unsteered, the command brain doesn't move.
    expect(Math.abs(still.result.final[0] - WALK_START.x)).toBeLessThan(0.01);
  });

  it("a brain that never reaches the finish makes no claim, and a check says why in the walkway's words", () => {
    const out = measureClaim(mj, { spec, env: WALKWAY, mlp: SPIN_MLP, io: SPIN_IO, seeds: [0] });
    if (!out.ok) throw new Error(out.errors.join(" "));
    expect(out.result.runs[0]!.lap).toBe("running");
    expect(out.result.score).toBeNull();
    expect(out.result.claim).toBeNull();
    const rows = deviceDetails({
      outcome: { kind: "couldnt-verify", reason: "different-result", message: "Couldn't verify on this device." },
      score: { env: "walk", value: null, runs: 1 },
    });
    expect(rows.find((r) => r.term === "Measured here")?.value).toMatch(/reached the finish line/);
  });

  it("'Check it on this device' verifies a walkway claim exactly, and catches a made-up score", () => {
    const made = measureClaim(mj, { spec, env: WALKWAY, mlp: COMMAND_MLP, io: COMMAND_IO, seeds: SEEDS });
    if (!made.ok || !made.result.claim) throw new Error("no claim");
    const claim = made.result.claim;
    const req = { spec, env: "walk", io: COMMAND_IO, mlp: COMMAND_MLP, policyRobot: hashRobotSpec(spec), seeds: [...claim.seeds] };
    const run = checkClaim(mj, req);
    expect(run).toMatchObject({ ok: true, traceHash: claim.traceHash, score: claim.score, runs: SEEDS.length });
    expect(checkOutcome(claim, run, "walk").kind).toBe("verified");
    expect(checkOutcome({ ...claim, score: claim.score - 0.5 }, run, "walk").kind).toBe("couldnt-verify");
    // Only some starts: never verified.
    expect(checkOutcome({ ...claim, seeds: [0, 1] }, run, "walk").kind).toBe("couldnt-verify");
  });
});
