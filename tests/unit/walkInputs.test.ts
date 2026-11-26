/**
 * A7 part 1 (critic #75): the brain inputs walking policies need.
 * - `command`: a steering command from the drive pad (forward, sideways,
 *   turning), scaled by the contract's `command.max`; zeros when nobody
 *   steers, which is always the case in claims and checks.
 * - `phase:<period>`: a gait clock, [sin 2πφ, cos 2πφ], from fixed
 *   arithmetic (`fsincos2pi`) so every browser reads the same bits.
 * - the link format's optional `io.command.max`.
 * Node only.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { envScene, simView } from "../../src/envs";
import { LINE_TRACK } from "../../src/envs/line";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import { measureClaim } from "../../src/policy/claim";
import { fsincos2pi } from "../../src/policy/fmath";
import { bindPolicy, OBSERVATION_SOURCES, readsCommand, type Steering } from "../../src/policy/io";
import { startLivePolicy } from "../../src/policy/live";
import type { Mlp } from "../../src/policy/mlp";
import { rollout } from "../../src/policy/rollout";
import { lineLapWatcher } from "../../src/policy/score";
import { ROBOT_BODY } from "../../src/robot/compile";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { parsePolicyIO, type PolicyIO, type PolicyRef } from "../../src/share/link";

let mj: Mujoco;
const sims: Sim[] = [];
beforeAll(async () => {
  mj = await loadEngine();
});
afterEach(() => {
  while (sims.length) sims.pop()!.dispose();
});

const spec = templateSpec("sensor-bot");

function lineSim(): Sim {
  const built = envScene(LINE_TRACK, spec);
  if (!built.ok) throw new Error(built.errors.join(" "));
  const sim = new Sim(mj, built.xml);
  sims.push(sim);
  return sim;
}

/** A linear brain: `out[o] = bias[o] + sum_i w[o][i] * x[i]`. */
function linear(rows: number[][], bias: number[]): Mlp {
  const inSize = rows[0]!.length;
  return { layers: [{ inSize, outSize: rows.length, weight: Float64Array.from(rows.flat()), bias: Float64Array.from(bias), activation: "linear" }] };
}

/** A walking-style contract on the rover: steering command (3) + gait clock (2) → both wheels. */
const WALK_IO: PolicyIO = {
  observation: [
    { source: "command", size: 3 },
    { source: "phase:0.8", size: 2 },
  ],
  action: { actuators: ["left", "right"], scale: [1, 1] },
  controlHz: 50,
  command: { max: [0.5, 0.25, 1.5] },
};
// Forward drives both wheels, turning (left positive) speeds the right wheel up; the clock wiggles a little.
const WALK_MLP = linear(
  [
    [8, 0, -3, 0.5, 0],
    [8, 0, 3, -0.5, 0],
  ],
  [0, 0],
);

describe("fixed gait clock (fsincos2pi)", () => {
  it("matches Math.sin / Math.cos to 1e-15 over dense samples", () => {
    let worst = 0;
    for (let k = 0; k <= 200_000; k++) {
      const f = k / 200_000 - 0.5 + k * 3e-9;
      const [s, c] = fsincos2pi(f);
      worst = Math.max(worst, Math.abs(s - Math.sin(2 * Math.PI * f)), Math.abs(c - Math.cos(2 * Math.PI * f)));
    }
    expect(worst).toBeLessThan(1e-15);
  });

  it("gives exact values at quarter turns (and +0, never -0) and only reads the fractional part", () => {
    expect(fsincos2pi(0)).toEqual([0, 1]);
    expect(fsincos2pi(0.25)).toEqual([1, 0]);
    expect(fsincos2pi(0.5)).toEqual([0, -1]);
    expect(fsincos2pi(0.75)).toEqual([-1, 0]);
    expect(fsincos2pi(3)).toEqual([0, 1]);
    for (const v of [...fsincos2pi(0.5), ...fsincos2pi(0.75), ...fsincos2pi(-0.5)]) expect(Object.is(v, -0)).toBe(false);
    expect(fsincos2pi(1.375)).toEqual(fsincos2pi(0.375));
    expect(fsincos2pi(-0.125)).toEqual(fsincos2pi(0.875));
    expect(fsincos2pi(NaN).every(Number.isNaN)).toBe(true);
    expect(fsincos2pi(Infinity).every(Number.isNaN)).toBe(true);
  });

  it("its exact bits are locked (changing them changes actions: bump POLICY_RUNNER with any change)", () => {
    const buf = new DataView(new ArrayBuffer(16 * 4096));
    for (let k = 0; k < 4096; k++) {
      const [s, c] = fsincos2pi(k / 4096 + k * 1.234567e-7);
      buf.setFloat64(16 * k, s, true);
      buf.setFloat64(16 * k + 8, c, true);
    }
    expect(sha256Hex(new Uint8Array(buf.buffer))).toBe(GOLDEN_SINCOS);
  });
});

describe("the brain contract's steering command (io.command)", () => {
  it("links carry command top speeds, checked like the rest of the contract", () => {
    const ok = parsePolicyIO(JSON.parse(JSON.stringify(WALK_IO)));
    expect(ok?.command).toEqual({ max: [0.5, 0.25, 1.5] });
    const { command: _drop, ...plain } = WALK_IO;
    expect(parsePolicyIO(plain)?.command).toBeUndefined();
    for (const command of [{ max: [] }, { max: [1, 1, 1, 1] }, { max: [0] }, { max: [-1] }, { max: [11] }, { max: ["1"] }, { max: [NaN] }, { max: 1 }, [1], "fast"]) {
      expect(parsePolicyIO({ ...WALK_IO, command }), JSON.stringify(command)).toBeNull();
    }
  });

  it("both new sources are listed in the 'we provide' message", () => {
    expect(OBSERVATION_SOURCES).toContain("command");
    expect(OBSERVATION_SOURCES).toContain("phase:<seconds>");
  });
});

describe("binding the steering command and gait clock", () => {
  it("reads the pad scaled by command.max (sideways always 0), clamped to full stick", () => {
    const sim = lineSim();
    let steer: Steering = { forward: 1, turn: -0.5 };
    const bound = bindPolicy(sim, WALK_IO, WALK_MLP, () => steer);
    if (!bound.ok) throw new Error(bound.errors.join(" "));
    const prev = new Float64Array(2);
    expect(Array.from(bound.binding.observe(sim, prev).slice(0, 3))).toEqual([0.5, 0, -0.75]);
    steer = { forward: 7, turn: -Infinity };
    expect(Array.from(bound.binding.observe(sim, prev).slice(0, 3))).toEqual([0.5, 0, -1.5]);
    steer = { forward: NaN, turn: 0.2 };
    expect(Array.from(bound.binding.observe(sim, prev).slice(0, 3))).toEqual([0, 0, 0.2 * 1.5]);
  });

  it("reads zeros (+0, never -0) without steering, or with a still pad", () => {
    const sim = lineSim();
    for (const steer of [undefined, null, () => ({ forward: -0, turn: -0 })]) {
      const bound = bindPolicy(sim, WALK_IO, WALK_MLP, steer);
      if (!bound.ok) throw new Error(bound.errors.join(" "));
      const x = bound.binding.observe(sim, new Float64Array(2));
      for (let i = 0; i < 3; i++) expect(Object.is(x[i], 0), `input ${i}`).toBe(true);
    }
  });

  it("reads only the first `size` axes, at 1 per axis when the contract gives no top speeds", () => {
    const sim = lineSim();
    const io: PolicyIO = { observation: [{ source: "command", size: 1 }], action: { actuators: ["left", "right"], scale: [1, 1] }, controlHz: 50 };
    const bound = bindPolicy(sim, io, linear([[1], [1]], [0, 0]), () => ({ forward: 0.4, turn: 1 }));
    if (!bound.ok) throw new Error(bound.errors.join(" "));
    expect(Array.from(bound.binding.observe(sim, new Float64Array(2)))).toEqual([0.4]);
  });

  it("the gait clock reads [sin, cos] of simulated time over the period", () => {
    const sim = lineSim();
    sim.advance(0.3);
    const bound = bindPolicy(sim, WALK_IO, WALK_MLP);
    if (!bound.ok) throw new Error(bound.errors.join(" "));
    const x = bound.binding.observe(sim, new Float64Array(2));
    expect(Array.from(x.slice(3))).toEqual(fsincos2pi(sim.data.time / 0.8));
    expect(x[3]).toBeCloseTo(Math.sin((2 * Math.PI * sim.data.time) / 0.8), 14);
  });

  it("refuses contracts it can't honour, in plain words", () => {
    const sim = lineSim();
    const io = (observation: PolicyIO["observation"], extra: Partial<PolicyIO> = {}): PolicyIO => ({ observation, action: { actuators: ["left", "right"], scale: [1, 1] }, controlHz: 50, ...extra });
    const mlpFor = (n: number) => linear([new Array<number>(n).fill(0), new Array<number>(n).fill(0)], [0, 0]);
    const cases: [PolicyIO, RegExp][] = [
      [io([{ source: "command", size: 4 }]), /1 to 3 numbers/],
      [io([{ source: "command", size: 3 }], { command: { max: [1, 1] } }), /top speed for 2/],
      [io([{ source: "time", size: 1 }], { command: { max: [1] } }), /doesn't read a steering command/],
      [io([{ source: "phase:0.8", size: 1 }]), /2 numbers/],
      [io([{ source: "phase:0", size: 2 }]), /period in seconds/],
      [io([{ source: "phase:0.01", size: 2 }]), /period in seconds/],
      [io([{ source: "phase:61", size: 2 }]), /period in seconds/],
      [io([{ source: "phase:1e1", size: 2 }]), /period in seconds/],
      [io([{ source: "phase:", size: 2 }]), /period in seconds/],
      [io([{ source: "phase:-1", size: 2 }]), /period in seconds/],
    ];
    for (const [c, why] of cases) {
      const r = bindPolicy(sim, c, mlpFor(c.observation.reduce((n, o) => n + o.size, 0)));
      expect(r.ok, JSON.stringify(c.observation)).toBe(false);
      if (!r.ok) expect(r.errors.join(" ")).toMatch(why);
    }
    expect(bindPolicy(sim, io([{ source: "phase:60", size: 2 }]), mlpFor(2)).ok).toBe(true);
    expect(bindPolicy(sim, io([{ source: "phase:0.05", size: 2 }]), mlpFor(2)).ok).toBe(true);
  });
});

describe("steering in runs, claims and the live page", () => {
  const SECONDS = 3;

  it("a still pad drives exactly like no steering; steering changes the run", () => {
    const run = (steer?: () => Steering) => {
      const r = rollout(mj, { spec, env: LINE_TRACK, mlp: WALK_MLP, io: WALK_IO, seed: 0, seconds: SECONDS, steer });
      if (!r.ok) throw new Error(r.errors.join(" "));
      expect(r.result.instabilities).toBe(0);
      return r.result;
    };
    const none = run();
    expect(run(() => ({ forward: 0, turn: -0 })).traceHash).toBe(none.traceHash);
    const steered = run(() => ({ forward: 1, turn: 0 }));
    expect(steered.traceHash).not.toBe(none.traceHash);
    // Forward on the pad moves the rover further from where it started than the clock's wiggle alone.
    const moved = (r: typeof none) => Math.abs(r.final[0] - LINE_TRACK.start.x) + Math.abs(r.final[1] - LINE_TRACK.start.y);
    expect(moved(steered)).toBeGreaterThan(moved(none) + 0.1);
  });

  it("claims never steer: a claim's run is the unsteered run", () => {
    const claim = measureClaim(mj, { spec, env: LINE_TRACK, mlp: WALK_MLP, io: WALK_IO, seeds: [0] });
    if (!claim.ok) throw new Error(claim.errors.join(" "));
    const watcher = lineLapWatcher();
    let view: ReturnType<typeof simView> | null = null;
    const r = rollout(mj, {
      spec,
      env: LINE_TRACK,
      mlp: WALK_MLP,
      io: WALK_IO,
      seed: 0,
      steer: () => ({ forward: 0, turn: 0 }),
      stopWhen(sim) {
        view ??= simView(sim);
        const [x, y] = view.body(ROBOT_BODY);
        return watcher.update(x, y) !== "running";
      },
    });
    if (!r.ok) throw new Error(r.errors.join(" "));
    expect(claim.result.runs[0]!.traceHash).toBe(r.result.traceHash);
  });

  it("the live page knows which brains the pad steers, and steers them", () => {
    const ref = (io: PolicyIO): PolicyRef => ({
      weights: { sha256: "0".repeat(64), url: "https://example.org/model.safetensors", format: "safetensors" },
      robot: hashRobotSpec(spec),
      io,
      license: "MIT",
      deterministic: true,
    });
    expect(readsCommand(WALK_IO)).toBe(true);
    const sim = lineSim();
    const pad: Steering = { forward: 1, turn: 0 };
    const started = startLivePolicy(sim, spec, ref(WALK_IO), WALK_MLP, 10, () => pad);
    if (!started.ok) throw new Error(started.errors.join(" "));
    expect(started.run.steerable).toBe(true);
    started.run.beforeStep();
    // 8 * 0.5 (forward at full stick) + 0.5 * sin(0) = 4 on the left wheel.
    expect(sim.data.ctrl[sim.actuatorId("left")]).toBe(4);

    const io: PolicyIO = { observation: [{ source: "time", size: 1 }], action: { actuators: ["left", "right"], scale: [1, 1] }, controlHz: 50 };
    expect(readsCommand(io)).toBe(false);
    const plain = startLivePolicy(lineSim(), spec, ref(io), linear([[0], [0]], [0, 0]), 10, () => pad);
    if (!plain.ok) throw new Error(plain.errors.join(" "));
    expect(plain.run.steerable).toBe(false);
  });
});

/** SHA-256 of fsincos2pi over 4096 fixed fractions (little-endian float64 pairs), recorded when it was written. */
const GOLDEN_SINCOS = "019f9fe34182a2a46d45fd027a0309124d835a17b03fdc1fcb686a2776308a92";
