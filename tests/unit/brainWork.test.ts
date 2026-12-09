/**
 * #158: a brain is refused when the computing it needs per second of robot
 * time (its size × how often it really thinks) is more than a phone can
 * give, even when every single limit (file size, weights, layers) is fine.
 * Refused before it runs: when it's attached, when it's watched, and when
 * a claim is checked or measured, with fixed plain words. Real brains (the
 * A5 line follower, an mjlab-sized G1 walker) pass. Node only.
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { envScene, findEnv } from "../../src/envs";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import { attachBrain, readIoFile } from "../../src/policy/attach";
import { checkClaim, checkOutcome, watchReason } from "../../src/policy/verify";
import { ACTIVATION_WORK, brainWork, brainWorkProblem, MAX_BRAIN_WORK_PER_SECOND, PHONE_WORK_PER_SECOND, thoughtsPerSecond, TOO_MUCH_WORK, workPerThought } from "../../src/policy/cost";
import { CHECK_TIMEOUT_MS, POLICY_LIMITS } from "../../src/policy/limits";
import { startLivePolicy } from "../../src/policy/live";
import { loadPolicyWeights } from "../../src/policy/load";
import { parameterCount, type DenseLayer, type Mlp } from "../../src/policy/mlp";
import { rollout } from "../../src/policy/rollout";
import { writeSafetensors } from "../../src/policy/safetensors";
import { CLAIM_SCORES } from "../../src/policy/score";
import { TIMESTEP } from "../../src/robot/compile";
import { G1_TIMESTEP } from "../../src/robot/humanoid";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import type { ClaimedResult, PolicyIO, PolicyRef } from "../../src/share/link";

const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const a5Bytes = new Uint8Array(readFileSync(new URL("model.safetensors", DIR)));
const io = JSON.parse(readFileSync(new URL("io.json", DIR), "utf8")) as PolicyIO;
const a5Claim = JSON.parse(readFileSync(new URL("claim.json", DIR), "utf8")) as ClaimedResult;
const spec = templateSpec("sensor-bot");

/** A brain of zeros with these layer widths (tanh between, linear out). */
function zeroBrain(widths: number[]): Mlp {
  const layers: DenseLayer[] = [];
  for (let i = 0; i + 1 < widths.length; i++) {
    const inSize = widths[i]!;
    const outSize = widths[i + 1]!;
    layers.push({ inSize, outSize, weight: new Float64Array(inSize * outSize), bias: new Float64Array(outSize), activation: i + 2 < widths.length ? "tanh" : "linear" });
  }
  return { layers };
}

let mj: Mujoco;
let a5: Mlp;
beforeAll(async () => {
  mj = await loadEngine();
  const r = loadPolicyWeights(a5Bytes, "safetensors", "model.safetensors");
  if (!r.ok) throw new Error(r.error);
  a5 = r.mlp;
});

// The issue's repro: inside every single limit, but 500 thoughts a second on a rover.
const HEAVY = zeroBrain([4, 990, 990, 2]);
// A small brain that only becomes too costly because it thinks on every physics step.
const OFTEN = zeroBrain([4, 256, 256, 2]);
const fast: PolicyIO = { ...io, controlHz: 1000 };

describe("how much computing a brain needs", () => {
  it("counts multiply-adds per thought and the rate the driver really runs it at", () => {
    // Weights, plus each output's activation (tanh hidden, linear out).
    expect(workPerThought(zeroBrain([4, 16, 2]))).toBe(4 * 16 + 16 * ACTIVATION_WORK.tanh + 16 * 2 + 2 * ACTIVATION_WORK.linear);
    expect(workPerThought(a5)).toBeGreaterThan(parameterCount(a5));
    expect(thoughtsPerSecond(50, TIMESTEP)).toBeCloseTo(50, 9);
    // Above the physics rate, it thinks once per physics step: 500 times a second on a rover.
    expect(thoughtsPerSecond(1000, TIMESTEP)).toBeCloseTo(500, 9);
    expect(thoughtsPerSecond(1000, G1_TIMESTEP)).toBeCloseTo(200, 9);
  });

  it("refuses the issue's brain: inside every single limit, but no phone keeps up", () => {
    expect(parameterCount(HEAVY)).toBeLessThanOrEqual(POLICY_LIMITS.maxParameters);
    expect(brainWork(HEAVY, 1000, TIMESTEP)).toBeGreaterThan(400_000_000);
    expect(brainWorkProblem(HEAVY, 1000, TIMESTEP)).toBe(TOO_MUCH_WORK);
    // The same size on the humanoid at 1000 Hz (200 thoughts a second there).
    expect(brainWorkProblem(zeroBrain([99, 900, 900, 29]), 1000, G1_TIMESTEP)).toBe(TOO_MUCH_WORK);
    // A small brain is refused too, if it thinks on every physics step.
    expect(brainWorkProblem(OFTEN, 1000, TIMESTEP)).toBe(TOO_MUCH_WORK);
    expect(brainWorkProblem(OFTEN, 50, TIMESTEP)).toBeNull();
  });

  it("counts activations too: alternating narrow and very wide tanh layers can't hide behind few weights", () => {
    // 12 layers, widths up to 2048, ~37k weights: inside every single limit,
    // and under the budget if only weights counted, but its tanh outputs cost ~15× more.
    const spiky = zeroBrain([1, 2048, 1, 2048, 1, 2048, 1, 2048, 1, 2048, 1, 2048, 1]);
    expect(spiky.layers.length).toBeLessThanOrEqual(POLICY_LIMITS.maxLayers);
    expect(parameterCount(spiky) * thoughtsPerSecond(1000, TIMESTEP)).toBeLessThan(MAX_BRAIN_WORK_PER_SECOND);
    expect(brainWorkProblem(spiky, 1000, TIMESTEP)).toBe(TOO_MUCH_WORK);
  });

  it("passes real brains: the A5 line follower, an mjlab-sized G1 walker, and a big brain that thinks rarely", () => {
    expect(brainWorkProblem(a5, io.controlHz, TIMESTEP)).toBeNull();
    expect(brainWorkProblem(zeroBrain([99, 512, 256, 128, 29]), 50, G1_TIMESTEP)).toBeNull();
    expect(brainWorkProblem(zeroBrain([99, 256, 256, 29]), 50, G1_TIMESTEP)).toBeNull();
    expect(brainWorkProblem(HEAVY, 20, TIMESTEP)).toBeNull();
  });

  it("says why in fixed plain words, with nothing from the link or the file", () => {
    expect(TOO_MUCH_WORK).toBe("This brain needs more computing than a phone can give (it's too big for how often it thinks), so we won't run it.");
    expect(TOO_MUCH_WORK).not.toMatch(/MLP|policy|inference|FLOP|Hz/i);
  });

  it("keeps the longest possible check in every world well inside the check's time limit on a cheap phone", () => {
    const seconds = CHECK_TIMEOUT_MS / 1000;
    for (const [env, kind] of Object.entries(CLAIM_SCORES)) {
      const worst = (kind.seeds.length * findEnv(env).timeLimit * MAX_BRAIN_WORK_PER_SECOND) / PHONE_WORK_PER_SECOND;
      expect(worst, env).toBeLessThanOrEqual(seconds / 2);
    }
    // Watching: the brain takes at most a sixth of a cheap phone's core.
    expect(MAX_BRAIN_WORK_PER_SECOND / PHONE_WORK_PER_SECOND).toBeLessThanOrEqual(1 / 6);
  });
});

describe("refused before it runs, everywhere a brain runs", () => {
  it("a headless run (claims and checks) stops before the first step", () => {
    const r = rollout(mj, { spec, env: findEnv("line"), mlp: HEAVY, io: fast, seed: 0 });
    expect(r).toEqual({ ok: false, errors: [TOO_MUCH_WORK] });
    const ok = rollout(mj, { spec, env: findEnv("line"), mlp: a5, io, seed: 0, seconds: 0.1 });
    expect(ok.ok).toBe(true);
  });

  it("'Check it on this device' answers at once with the reason, never a timeout and never verified", () => {
    const t0 = performance.now();
    const run = checkClaim(mj, { spec, env: "line", io: fast, mlp: HEAVY, policyRobot: hashRobotSpec(spec), seeds: a5Claim.seeds });
    expect(performance.now() - t0).toBeLessThan(5_000);
    expect(run).toEqual({ ok: false, error: TOO_MUCH_WORK });
    const out = checkOutcome(a5Claim, run, "line");
    expect(out.kind).toBe("couldnt-verify");
    expect(out.message).toBe(`Couldn't verify on this device: ${TOO_MUCH_WORK}`);
  });

  it("watching it on the page is refused, with the same words", () => {
    const built = envScene(findEnv("line"), spec);
    if (!built.ok) throw new Error(built.errors.join(" "));
    const sim = new Sim(mj, built.xml);
    try {
      const policy: PolicyRef = {
        weights: { sha256: "0".repeat(64), url: "https://huggingface.co/x/y/resolve/0123456789abcdef0123456789abcdef01234567/m.safetensors", format: "safetensors" },
        robot: hashRobotSpec(spec),
        io: fast,
        license: "MIT",
        deterministic: true,
      };
      for (let i = 0; i < 10; i++) sim.step();
      const t = sim.time;
      expect(startLivePolicy(sim, spec, policy, HEAVY)).toEqual({ ok: false, errors: [TOO_MUCH_WORK] });
      // Refused before anything: the scene wasn't even reset.
      expect(sim.time).toBe(t);
      expect(watchReason(TOO_MUCH_WORK)).toBe(TOO_MUCH_WORK);
      expect(startLivePolicy(sim, spec, { ...policy, io }, a5).ok).toBe(true);
    } finally {
      sim.dispose();
    }
  });

  it("giving your robot such a brain is refused, so it never goes into a link", () => {
    const bytes = writeSafetensors(OFTEN);
    const ioFile = readIoFile(new TextEncoder().encode(JSON.stringify(fast)));
    if (!ioFile.ok) throw new Error(ioFile.error);
    const r = attachBrain({ bytes, format: "safetensors", mlp: OFTEN, ioFile: ioFile.value, url: null, fileName: "often.safetensors", spec });
    expect(r).toEqual({ ok: false, error: TOO_MUCH_WORK });
    const slow = readIoFile(new TextEncoder().encode(JSON.stringify(io)));
    if (!slow.ok) throw new Error(slow.error);
    expect(attachBrain({ bytes, format: "safetensors", mlp: OFTEN, ioFile: slow.value, url: null, fileName: "often.safetensors", spec }).ok).toBe(true);
    expect(sha256Hex(bytes)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("npm run policy-check", () => {
  it("refuses a candidate the page would refuse, says how much computing it needs, and doesn't try it", async () => {
    const { trialReport } = await import("../../scripts/policy-check-lib");
    const big = trialReport(mj, zeroBrain([99, 900, 900, 29]), 1);
    expect(big.upright).toBe(false);
    expect(big.lines.join("\n")).toContain(`Doesn't fit: ${TOO_MUCH_WORK}`);
    expect(big.lines.join("\n")).toMatch(/At 50 thoughts a second it needs [\d.]+ million calculations per second of robot time; the most we run is 25 million\./);
    expect(big.lines.join("\n")).not.toMatch(/Standing still|Walking forward/);
    const ok = trialReport(mj, zeroBrain([99, 64, 29]), 0.2);
    expect(ok.lines.join("\n")).not.toContain("Doesn't fit");
    expect(ok.lines.join("\n")).toMatch(/Standing still/);
  });
});
