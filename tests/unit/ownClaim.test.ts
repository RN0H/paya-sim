/**
 * A6 box 5: a home-made brain's claim ("Time its laps"). Timing the A5 brain
 * on the Sensor bot in Node gives exactly A5's checked-in claim (same seeds,
 * same score, same trace hash), so a link made with it is checked the same
 * way as A5's; failures, cancels and changes never make a claim.
 * Pure, Node only, no network.
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { loadEngine, type Mujoco } from "../../src/physics/engine";
import { loadPolicyWeights } from "../../src/policy/load";
import type { Mlp } from "../../src/policy/mlp";
import {
  CLAIM_DROPPED,
  canTimeIn,
  NOT_A_CLEAN_LAP,
  OWN_CLAIM_SEEDS,
  ownClaimForLink,
  ownClaimFrom,
  timingBody,
  TIMING_ONLY_LINE,
  TIMING_STOPPED,
  TIMING_TOO_SLOW,
} from "../../src/policy/ownClaim";
import { CANT_RUN, checkClaim, checkOutcome } from "../../src/policy/verify";
import { templateSpec } from "../../src/robot/templates";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import { decodeShare, encodeShare, SHARE_VERSION, type ClaimedResult, type PolicyIO, type ShareState } from "../../src/share/link";
import { currentEngine } from "../../src/share/version";

const DIR = "tests/fixtures/policies/line-follower";
const weights = new Uint8Array(readFileSync(`${DIR}/model.safetensors`));
const io = JSON.parse(readFileSync(`${DIR}/io.json`, "utf8")) as PolicyIO;
const a5Claim = JSON.parse(readFileSync(`${DIR}/claim.json`, "utf8")) as ClaimedResult;
const spec = templateSpec("sensor-bot");
const body = hashRobotSpec(spec);
const sha256 = sha256Hex(weights);
const on = { sha256, body, env: "line", seeds: OWN_CLAIM_SEEDS };

let mj: Mujoco;
let mlp: Mlp;
beforeAll(async () => {
  mj = await loadEngine();
  const r = loadPolicyWeights(weights, "safetensors", "model.safetensors");
  if (!r.ok) throw new Error(r.error);
  mlp = r.mlp;
});

describe("ownClaimFrom", () => {
  it("timing the A5 brain on the Sensor bot gives exactly A5's checked-in claim", () => {
    expect(OWN_CLAIM_SEEDS).toEqual(a5Claim.seeds);
    const run = checkClaim(mj, { spec, env: "line", io, mlp, policyRobot: body, seeds: [...OWN_CLAIM_SEEDS] });
    const timed = ownClaimFrom(run, on);
    expect(timed.ok).toBe(true);
    if (!timed.ok) return;
    expect(timed.value.claim).toEqual(a5Claim);
    expect(timed.value).toMatchObject({ sha256, body, env: "line" });
    expect(timed.message).toBe(
      "Average lap time: 12.26 s over 8 runs, measured on this device. Links you share include it, and whoever opens one can check it on their own device.",
    );
    // Whoever opens the link and checks it gets "verified".
    expect(checkOutcome(timed.value.claim, checkClaim(mj, { spec, env: "line", io, mlp, policyRobot: body, seeds: timed.value.claim.seeds })).kind).toBe("verified");
  }, 120_000);

  it("records this site's engine", () => {
    const timed = ownClaimFrom({ ok: true, traceHash: "a".repeat(64), score: 12.5, runs: 8 }, on);
    expect(timed.ok && timed.value.claim.engine).toEqual(currentEngine());
  });

  it("a run where some seed didn't finish a clean lap makes no claim", () => {
    expect(ownClaimFrom({ ok: true, traceHash: "a".repeat(64), score: null, runs: 8 }, on)).toEqual({ ok: false, message: NOT_A_CLEAN_LAP });
    // Fewer runs than seeds, or a non-finite score, are never a claim either.
    expect(ownClaimFrom({ ok: true, traceHash: "a".repeat(64), score: 12, runs: 7 }, on).ok).toBe(false);
    expect(ownClaimFrom({ ok: true, traceHash: "a".repeat(64), score: Number.NaN, runs: 8 }, on).ok).toBe(false);
  });

  it("a brain that leaves the track makes no claim (real rollout)", () => {
    // Zero every weight: the rover sits still and never laps.
    const still: Mlp = { ...mlp, layers: mlp.layers.map((l) => ({ ...l, weight: new Float64Array(l.weight.length), bias: new Float64Array(l.bias.length) })) };
    const run = checkClaim(mj, { spec, env: "line", io, mlp: still, policyRobot: body, seeds: [0] });
    expect(ownClaimFrom(run, { ...on, seeds: [0] })).toEqual({ ok: false, message: NOT_A_CLEAN_LAP });
  }, 120_000);

  it("cancelled or too slow: no claim, in plain words, and they're told apart", () => {
    expect(ownClaimFrom(null, on, true)).toEqual({ ok: false, message: TIMING_STOPPED });
    expect(ownClaimFrom(null, on)).toEqual({ ok: false, message: TIMING_TOO_SLOW });
  });

  it("a refusal never quotes the brain file's or link's own words", () => {
    const t = ownClaimFrom({ ok: false, error: 'Unknown sensor "<b>evil</b>"' }, on);
    expect(t).toEqual({ ok: false, message: `Couldn't time it on this device: ${CANT_RUN}` });
  });
});

describe("ownClaimForLink", () => {
  const claim = a5Claim;
  const own = { claim, sha256, body, env: "line" };
  it("only for the exact brain, body and world it was measured on", () => {
    expect(ownClaimForLink(own, { sha256, body, env: "line" })).toBe(claim);
    expect(ownClaimForLink(own, { sha256: "b".repeat(64), body, env: "line" })).toBeNull();
    expect(ownClaimForLink(own, { sha256, body: hashRobotSpec(templateSpec("scout")), env: "line" })).toBeNull();
    expect(ownClaimForLink(own, { sha256, body, env: "maze" })).toBeNull();
    expect(ownClaimForLink(null, { sha256, body, env: "line" })).toBeNull();
  });

  it("a link with a home-made claim round-trips", async () => {
    const state: ShareState = {
      v: SHARE_VERSION,
      robot: spec,
      env: "line",
      policy: { weights: { sha256, url: "https://example.com/b/model.safetensors", format: "safetensors" as const }, robot: body, io, license: "MIT", deterministic: true },
      result: claim,
    };
    const r = await decodeShare(await encodeShare(state));
    expect(r.ok && r.state.result).toEqual(claim);
  });
});

describe("timingBody", () => {
  it("is the body's hash, which covers mounted parts (#69), so a claim on the bare robot isn't carried with a part on", () => {
    expect(timingBody(spec)).toBe(body);
    const withPart = { ...spec, ingredients: [{ id: "a".repeat(64), spot: "top", point: 0 }] } as typeof spec;
    expect(timingBody(withPart)).toBe(hashRobotSpec(withPart));
    expect(timingBody(withPart)).not.toBe(body);
    expect(ownClaimForLink({ claim: a5Claim, sha256, body, env: "line" }, { sha256, body: timingBody(withPart), env: "line" })).toBeNull();
  });
});

describe("canTimeIn", () => {
  it("only worlds with a claim score", () => {
    expect(canTimeIn("line")).toBe(true);
    expect(canTimeIn("maze")).toBe(false);
    expect(canTimeIn(null)).toBe(false);
    expect(canTimeIn("__proto__")).toBe(false);
    expect(TIMING_ONLY_LINE).toMatch(/line track/);
    expect(CLAIM_DROPPED).toMatch(/Time it again/);
  });
});
