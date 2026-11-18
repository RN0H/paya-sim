/**
 * A5: the first trained policy, the Sensor bot following the line track.
 * The checked-in weights (tests/fixtures/policies/line-follower/) finish a
 * lap for every claimed seed with zero instability, and reproduce their
 * claimed score and trace hash exactly; the script's `--check` mode agrees;
 * the arithmetic-only lap watcher matches the track's own rules; training
 * is reproducible from a seed. Node only.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { distanceToTrack, LINE_TRACK, OFF_TRACK, trackPoints } from "../../src/envs/line";
import { PLAYGROUND } from "../../src/envs/playground";
import { loadEngine, type Mujoco } from "../../src/physics/engine";
import { claimTraceHash, CLAIM_FORMAT, measureClaim } from "../../src/policy/claim";
import { loadPolicyWeights } from "../../src/policy/load";
import type { Mlp } from "../../src/policy/mlp";
import { rollout } from "../../src/policy/rollout";
import { readSafetensors } from "../../src/policy/safetensors";
import { CLAIM_SCORES, lineLapWatcher, offLineTrack } from "../../src/policy/score";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { decodeShare, encodeShare, type ClaimedResult, type PolicyIO, type ShareState } from "../../src/share/link";
import { currentEngine } from "../../src/share/version";
import { DEFAULT_CONFIG, IO, policyRef, train, writeWeights } from "../../scripts/line-policy-lib";

const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weights = new Uint8Array(readFileSync(new URL("model.safetensors", DIR)));
const io = JSON.parse(readFileSync(new URL("io.json", DIR), "utf8")) as PolicyIO;
const claim = JSON.parse(readFileSync(new URL("claim.json", DIR), "utf8")) as ClaimedResult;

let mj: Mujoco;
let mlp: Mlp;
beforeAll(async () => {
  mj = await loadEngine();
  const loaded = loadPolicyWeights(weights, "safetensors", "model.safetensors");
  if (!loaded.ok) throw new Error(loaded.error);
  mlp = loaded.mlp;
});

describe("lap watcher (arithmetic only)", () => {
  /** Walk the oval's points (anticlockwise from near the start), finely interpolated. */
  function walk(points: [number, number][], loops = 1): [number, number][] {
    const start = points.findIndex(([x, y]) => x >= -0.4 && y < 0);
    const out: [number, number][] = [];
    for (let k = 0; k < points.length * loops + 1; k++) {
      const a = points[(start + k) % points.length]!;
      const b = points[(start + k + 1) % points.length]!;
      for (let t = 0; t < 10; t++) out.push([a[0] + ((b[0] - a[0]) * t) / 10, a[1] + ((b[1] - a[1]) * t) / 10]);
    }
    return out;
  }

  it("counts one anticlockwise lap along the line", () => {
    const w = lineLapWatcher();
    const path = walk(trackPoints());
    let lapAt = -1;
    path.forEach(([x, y], i) => {
      if (w.update(x, y) === "lap" && lapAt < 0) lapAt = i;
    });
    expect(w.state).toBe("lap");
    // Not before the robot has gone (nearly) all the way round.
    expect(lapAt).toBeGreaterThan(path.length * 0.9);
  });

  it("doesn't count a clockwise lap, or a robot that turns back", () => {
    const cw = lineLapWatcher();
    for (const [x, y] of walk(trackPoints()).reverse()) cw.update(x, y);
    expect(cw.state).toBe("running");
    const back = lineLapWatcher();
    const path = walk(trackPoints());
    const half = path.slice(0, path.length / 2);
    for (const [x, y] of [...half, ...half.reverse()]) back.update(x, y);
    expect(back.state).toBe("running");
  });

  it("ends as off as soon as the robot leaves the track, and stays ended", () => {
    const w = lineLapWatcher();
    expect(w.update(-0.4, -0.6)).toBe("running");
    expect(w.update(-0.4, -0.95)).toBe("off");
    expect(w.update(-0.4, -0.6)).toBe("off");
  });

  it("uses the same off-track rule as the line track's goal", () => {
    let checked = 0;
    for (let i = -160; i <= 160; i++) {
      for (let j = -110; j <= 110; j++) {
        const x = i / 100 + 0.0037;
        const y = j / 100 + 0.0041;
        const d = distanceToTrack(x, y);
        if (Math.abs(d - OFF_TRACK) < 1e-9) continue;
        expect(offLineTrack(x, y), `${x}, ${y}`).toBe(d > OFF_TRACK);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(70000);
  });

  it("has no transcendental Math.* (bit-identical everywhere)", () => {
    for (const name of ["score.ts", "claim.ts"]) {
      const src = readFileSync(new URL(`../../src/policy/${name}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(src, name).not.toMatch(/Math\.\w+/);
    }
  });
});

describe("claims", () => {
  it("hashes the per-seed trace hashes in order", () => {
    const runs = [
      { seed: 0, traceHash: "a".repeat(64) },
      { seed: 7, traceHash: "b".repeat(64) },
    ];
    expect(claimTraceHash(runs)).toBe(sha256Hex(`${CLAIM_FORMAT}\n0 ${"a".repeat(64)}\n7 ${"b".repeat(64)}\n`));
    expect(claimTraceHash([...runs].reverse())).not.toBe(claimTraceHash(runs));
  });

  it("only claims scores where the environment defines one", () => {
    const out = measureClaim(mj, { spec: templateSpec("sensor-bot"), env: PLAYGROUND, mlp, io, seeds: [0] });
    expect(out.ok).toBe(false);
    const none = measureClaim(mj, { spec: templateSpec("sensor-bot"), env: LINE_TRACK, mlp, io, seeds: [] });
    expect(none.ok).toBe(false);
    expect(CLAIM_SCORES.line).toMatchObject({ unit: "s", better: "lower" });
  });

  it("makes no claim for a policy that doesn't finish", () => {
    // Every weight zero: tanh(0) = 0, so both wheels turn at the offset speed and the robot drives straight off the track.
    const straight: Mlp = { layers: mlp.layers.map((l) => ({ ...l, weight: new Float64Array(l.weight.length), bias: new Float64Array(l.bias.length) })) };
    const out = measureClaim(mj, { spec: templateSpec("sensor-bot"), env: LINE_TRACK, mlp: straight, io, seeds: [0] });
    if (!out.ok) throw new Error(out.errors.join(" "));
    expect(out.result.runs[0]!.lap).toBe("off");
    expect(out.result.score).toBeNull();
    expect(out.result.claim).toBeNull();
  });
});

describe("the line-following policy (checked in)", () => {
  it("is the file its contract and claim describe", () => {
    expect(io).toEqual(IO);
    const read = readSafetensors(weights);
    expect(read.ok).toBe(true);
    expect(claim.engine).toEqual(currentEngine());
    expect(claim.seeds.length).toBeGreaterThanOrEqual(8);
    // Small enough to check in and to download on a phone.
    expect(weights.length).toBeLessThan(4096);
    const meta = JSON.parse(new TextDecoder().decode(weights.subarray(8, 8 + new DataView(weights.buffer, weights.byteOffset).getUint32(0, true)))) as { __metadata__: Record<string, string> };
    expect(meta.__metadata__["paya.robot"]).toBe(hashRobotSpec(templateSpec("sensor-bot")));
    expect(meta.__metadata__["paya.license"]).toBe("MIT");
  });

  it("finishes a lap on every claimed seed with zero instability, and reproduces its claim exactly", () => {
    const out = measureClaim(mj, { spec: templateSpec("sensor-bot"), env: LINE_TRACK, mlp, io, seeds: claim.seeds });
    if (!out.ok) throw new Error(out.errors.join(" "));
    for (const run of out.result.runs) {
      expect(run.lap, `seed ${run.seed}`).toBe("lap");
      expect(run.instabilities, `seed ${run.seed}`).toBe(0);
      expect(run.error).toBeNull();
    }
    expect(out.result.traceHash).toBe(claim.traceHash);
    expect(out.result.score).toBe(claim.score);
    expect(out.result.claim).toEqual(claim);
  });

  it("also completes the line track's own goal (the one the page shows) on every claimed seed", () => {
    for (const seed of claim.seeds) {
      const r = rollout(mj, { spec: templateSpec("sensor-bot"), env: LINE_TRACK, mlp, io, seed, stopWhenDone: true });
      if (!r.ok) throw new Error(r.errors.join(" "));
      expect(r.result.goal.state, `seed ${seed}`).toBe("success");
      expect(r.result.instabilities).toBe(0);
    }
  });

  it("fits in a v2 share link with its claim", async () => {
    const state: ShareState = {
      v: 2,
      robot: templateSpec("sensor-bot"),
      env: "line",
      policy: policyRef(weights, "https://huggingface.co/someone/paya-line-follower/resolve/0123456789abcdef0123456789abcdef01234567/model.safetensors"),
      result: claim,
    };
    const payload = await encodeShare(state);
    expect(payload.length).toBeLessThan(2000);
    const back = await decodeShare(payload);
    if (!back.ok) throw new Error(back.error);
    expect(back.state.result).toEqual(claim);
    expect(back.state.policy?.weights.sha256).toBe(sha256Hex(weights));
  });

  it("the script's --check mode reproduces the claimed score exactly", () => {
    const root = fileURLToPath(new URL("../../", import.meta.url));
    const out = execFileSync(process.execPath, ["scripts/train-line-policy.mjs", "--check"], { cwd: root, encoding: "utf8", timeout: 120_000 });
    expect(out).toContain("check: the claim reproduces exactly");
    expect(out).toContain(`measured: score ${claim.score}  trace ${claim.traceHash}`);
  }, 150_000);
});

describe("training", () => {
  it("is reproducible from a seed (same seed, same file)", async () => {
    const tiny = { ...DEFAULT_CONFIG, generations: 2, pairs: 2, rolloutsPerCandidate: 1, seconds: 1, finalists: 2, validationSeeds: 1 };
    const a = writeWeights((await train(tiny)).mlp, tiny);
    const b = writeWeights((await train(tiny)).mlp, tiny);
    expect(sha256Hex(a)).toBe(sha256Hex(b));
    const c = writeWeights((await train({ ...tiny, seed: tiny.seed + 1 })).mlp, { ...tiny, seed: tiny.seed + 1 });
    expect(sha256Hex(c)).not.toBe(sha256Hex(a));
  }, 120_000);
});
