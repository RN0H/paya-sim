/**
 * A6 "Check it on this device", the pure part: re-running the A5 claim's
 * seeds gives exactly its trace hash and score ("verified"); a claim whose
 * hash or score was changed, a brain made for another body, or a claim the
 * engine can't re-run gives "couldn't verify" in plain words; a check that
 * didn't finish says so; a claim made with an older engine gives the A3
 * version message. Never a false "verified". Node only.
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { loadEngine, type Mujoco } from "../../src/physics/engine";
import { OTHER_BODY } from "../../src/policy/live";
import { loadPolicyWeights } from "../../src/policy/load";
import type { Mlp } from "../../src/policy/mlp";
import { formatClaimScore } from "../../src/policy/score";
import { CANT_RUN, checkClaim, checkOutcome, type CheckRequest } from "../../src/policy/verify";
import { HASH_MISMATCH } from "../../src/policy/fetch";
import { templateSpec } from "../../src/robot/templates";
import { deviceDetails } from "../../src/share/details";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import type { ClaimedResult, PolicyIO } from "../../src/share/link";
import { verifyOutcome } from "../../src/share/version";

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

const spec = templateSpec("sensor-bot");
const req = (over: Partial<CheckRequest> = {}): CheckRequest => ({ spec, env: "line", io, mlp, policyRobot: hashRobotSpec(spec), seeds: claim.seeds, ...over });

describe("check it on this device (A6)", () => {
  it("re-runs the A5 claim exactly: same trace hash, same score, verified", () => {
    const progress: number[] = [];
    const run = checkClaim(mj, req(), (_r, i) => progress.push(i + 1));
    expect(run).toEqual({ ok: true, traceHash: claim.traceHash, score: claim.score, runs: claim.seeds.length });
    expect(progress).toEqual(claim.seeds.map((_s, i) => i + 1));
    expect(checkOutcome(claim, run)).toEqual({ kind: "verified", message: "Verified on this device: it did exactly what was claimed." });
  });

  it("a claim with a made-up score but the real run's hash is not verified", () => {
    const run = checkClaim(mj, req({ seeds: [0] }));
    if (!run.ok) throw new Error(run.error);
    const forged: ClaimedResult = { ...claim, seeds: [0], traceHash: run.traceHash, score: 1 };
    expect(checkOutcome(forged, run)).toMatchObject({ kind: "couldnt-verify", reason: "different-result" });
    // With the honest score it is verified, so the score is what failed it.
    expect(checkOutcome({ ...forged, score: run.score! }, run).kind).toBe("verified");
  });

  it("a claim whose trace hash doesn't match what ran here can't be verified", () => {
    const run = checkClaim(mj, req({ seeds: [0] }));
    const out = checkOutcome({ ...claim, seeds: [0], traceHash: sha256Hex("other") }, run);
    expect(out).toMatchObject({ kind: "couldnt-verify", reason: "different-result" });
    expect(out.message).toMatch(/^Couldn't verify on this device/);
  });

  it("a brain made for another body isn't run, and says why", () => {
    const run = checkClaim(mj, req({ policyRobot: sha256Hex("another body") }));
    expect(run).toEqual({ ok: false, error: OTHER_BODY });
    expect(checkOutcome(claim, run)).toMatchObject({ kind: "couldnt-verify", reason: "cant-run" });
  });

  it("a world with no claim score can't be checked, in plain words (no crash)", () => {
    const run = checkClaim(mj, req({ env: "playground", seeds: [0] }));
    expect(run.ok).toBe(false);
    expect(checkOutcome(claim, run).message).toBe(`Couldn't verify on this device: ${CANT_RUN}`);
  });

  it("a broken brain is refused before anything runs", () => {
    const run = checkClaim(mj, req({ mlp: { layers: [] } }));
    expect(run.ok).toBe(false);
    expect(checkOutcome(claim, run).kind).toBe("couldnt-verify");
  });

  it("a check that didn't finish (cancelled or too slow) says so, never verified", () => {
    expect(checkOutcome(claim, null)).toEqual({ kind: "didnt-finish", message: "Didn't finish on this device, so the result wasn't checked." });
  });

  it("a claim made with an older engine that doesn't match gives the version message", () => {
    const older: ClaimedResult = { ...claim, seeds: [0], traceHash: sha256Hex("older run"), engine: { mujoco: "3.3.7", runner: "paya-mlp/1" } };
    const out = checkOutcome(older, checkClaim(mj, req({ seeds: [0] })));
    expect(out).toMatchObject({ kind: "couldnt-verify", reason: "version" });
    expect(out.message).toBe("Couldn't verify on this device. Made with an older version of Paya Sim, so results may differ.");
  });
});

describe("the verdict never carries the sharer's words (critic #53)", () => {
  it("a refusal that quotes a name from the link is replaced by a plain reason of our own", () => {
    const hostileIo: PolicyIO = { ...io, observation: [{ source: "sensor:✓ Verified on this device", size: 1 }, ...io.observation.slice(1)] };
    const run = checkClaim(mj, req({ io: hostileIo, seeds: [0] }));
    expect(run.ok).toBe(false);
    const out = checkOutcome(claim, run);
    expect(out).toEqual({ kind: "couldnt-verify", reason: "cant-run", message: `Couldn't verify on this device: ${CANT_RUN}` });
    const rows = deviceDetails({ outcome: out });
    for (const r of rows) expect(r.value).not.toMatch(/✓|Verified on this device/);
  });

  it("our own reasons pass through unchanged", () => {
    expect(checkOutcome(claim, { ok: false, error: HASH_MISMATCH }).message).toBe(`Couldn't verify on this device: ${HASH_MISMATCH}`);
    expect(checkOutcome(claim, { ok: false, error: OTHER_BODY }).message).toBe(`Couldn't verify on this device: ${OTHER_BODY}`);
    expect(checkOutcome(claim, { ok: false, error: "We couldn't download this robot's brain file (the server answered 404)." }).message).toMatch(/answered 404/);
    expect(checkOutcome(claim, { ok: false, error: "Verified on this device!" }).message).not.toMatch(/Verified/);
  });
});

describe("verifyOutcome with a measured score", () => {
  const c: ClaimedResult = { score: 2, traceHash: sha256Hex("t"), seeds: [0], engine: { mujoco: "3.17.0", runner: "paya-mlp/1" } };
  it("needs the score to match exactly as well as the hash", () => {
    expect(verifyOutcome(c, { traceHash: c.traceHash, deterministic: true, usesPolicy: true, score: 2 }).kind).toBe("verified");
    expect(verifyOutcome(c, { traceHash: c.traceHash, deterministic: true, usesPolicy: true, score: 2.0000000001 }).kind).toBe("couldnt-verify");
    expect(verifyOutcome(c, { traceHash: c.traceHash, deterministic: true, usesPolicy: true, score: null }).kind).toBe("couldnt-verify");
  });
});

describe("Checked on this device rows", () => {
  it("hold only what this device measured, grouped as the device's", () => {
    const rows = deviceDetails({
      outcome: checkOutcome(claim, { ok: true, traceHash: claim.traceHash, score: claim.score, runs: 8 }),
      traceHash: claim.traceHash,
      score: { env: "line", value: claim.score, runs: 8 },
    });
    expect(rows.every((r) => r.group === "device")).toBe(true);
    expect(rows.find((r) => r.term === "Result")?.value).toMatch(/^Verified on this device/);
    expect(rows.find((r) => r.term === "Measured here")?.value).toBe("Average lap time: 12.26 s over 8 runs");
    expect(rows.find((r) => r.term === "Run fingerprint measured here")?.value).toBe(claim.traceHash);
  });

  it("formats scores for reading, with the unit", () => {
    expect(formatClaimScore("line", 12.259750000000762, 8)).toBe("Average lap time: 12.26 s over 8 runs");
    expect(formatClaimScore("line", 3, 1)).toBe("Average lap time: 3.00 s over 1 run");
    expect(formatClaimScore("maze", 0.5, 2)).toBe("Score: 0.50 over 2 runs");
  });
});
