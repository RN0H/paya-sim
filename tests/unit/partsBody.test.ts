/**
 * Critic #69: a robot's own parts are part of its body. The fingerprint a
 * brain binds to covers them, a run (live, timed or checked) builds the
 * robot with them on, and a robot with parts can be timed and checked like
 * any other, with the same honest outcomes. Robots without parts keep the
 * fingerprint they always had (tests/share golden hashes).
 * Pure, Node only, no network.
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { bodyScene, findEnv, PARTS_NOT_BUILT } from "../../src/envs";
import { loadEngine, type Mujoco } from "../../src/physics/engine";
import { measureClaim } from "../../src/policy/claim";
import { madeForThisBody } from "../../src/policy/fit";
import { loadPolicyWeights } from "../../src/policy/load";
import type { Mlp } from "../../src/policy/mlp";
import { OWN_CLAIM_SEEDS, ownClaimForLink, ownClaimFrom, timingBody } from "../../src/policy/ownClaim";
import { rollout } from "../../src/policy/rollout";
import { checkClaim, checkOutcome, ownReason } from "../../src/policy/verify";
import { validateIngredient, type PreparedIngredient } from "../../src/robot/ingredient";
import type { RobotSpec } from "../../src/robot/spec";
import { templateSpec } from "../../src/robot/templates";
import { hashBody, hashRobotSpec, sha256Hex } from "../../src/share/hash";
import type { ClaimedResult, PolicyIO, PolicyRef } from "../../src/share/link";

const DIR = "tests/fixtures/policies/line-follower";
const weights = new Uint8Array(readFileSync(`${DIR}/model.safetensors`));
const io = JSON.parse(readFileSync(`${DIR}/io.json`, "utf8")) as PolicyIO;
const a5Claim = JSON.parse(readFileSync(`${DIR}/claim.json`, "utf8")) as ClaimedResult;
const partFile = new Uint8Array(readFileSync("tests/fixtures/ingredients/bracket-mjcf.json"));
const meshFile = new Uint8Array(readFileSync("tests/fixtures/ingredients/wheel-stl.json"));
const partId = sha256Hex(partFile);
const meshId = sha256Hex(meshFile);

const bare = templateSpec("sensor-bot");
const withPart: RobotSpec = { ...bare, ingredients: [{ id: partId, spot: "back", point: 0 }] };

/**
 * Golden: the claim trace hash of the A5 brain driving the Sensor bot with
 * the L bracket on its back, over A5's seeds. It pins how parts are fitted
 * (src/robot/mount.ts) the way tests/share/world-fingerprints.json pins the
 * worlds: if fitting a part ever changes, claims on robots with parts would
 * stop reproducing, so this fails first and the change needs a new
 * `WORLD_GENERATION` (src/share/version.ts). Never regenerate it to make a
 * change pass.
 */
const GOLDEN_PART_CLAIM_TRACE = "be3aa71f23c79a2ab3b24a825ea67b5cbe566e2200375ba00cf598ef46204077";

let mj: Mujoco;
let mlp: Mlp;
let part: PreparedIngredient;
let mesh: PreparedIngredient;
beforeAll(async () => {
  mj = await loadEngine();
  const r = loadPolicyWeights(weights, "safetensors", "model.safetensors");
  if (!r.ok) throw new Error(r.error);
  mlp = r.mlp;
  const p = validateIngredient(mj, partFile);
  const m = validateIngredient(mj, meshFile);
  if (!p.ok || !m.ok) throw new Error("fixture ingredients should pass the gate");
  part = p.value.prepared;
  mesh = m.value.prepared;
});

const lookup = (id: string) => (id === partId ? part : id === meshId ? mesh : undefined);
const policyFor = (spec: RobotSpec): PolicyRef => ({
  weights: { sha256: sha256Hex(weights), url: "https://huggingface.co/paya/line/resolve/0123456789abcdef0123456789abcdef01234567/model.safetensors", format: "safetensors" },
  robot: hashRobotSpec(spec),
  io,
  license: "MIT",
  deterministic: true,
});

describe("the body fingerprint covers the robot's own parts", () => {
  it("a robot without parts keeps its fingerprint (an empty list is no parts)", () => {
    expect(hashRobotSpec({ ...bare, ingredients: [] })).toBe(hashRobotSpec(bare));
    expect(hashRobotSpec({ ...bare, ingredients: undefined })).toBe(hashRobotSpec(bare));
  });

  it("changes when a part is added, swapped, moved, turned to another point or reordered", () => {
    const h = hashRobotSpec(withPart);
    expect(h).not.toBe(hashRobotSpec(bare));
    expect(hashBody(withPart)).toBe(h);
    const variants: RobotSpec[] = [
      { ...bare, ingredients: [{ id: meshId, spot: "back", point: 0 }] },
      { ...bare, ingredients: [{ id: partId, spot: "front", point: 0 }] },
      { ...bare, ingredients: [{ id: partId, spot: "back", point: 1 }] },
      { ...bare, ingredients: [{ id: partId, spot: "back", point: 0 }, { id: meshId, spot: "top", point: 0 }] },
      { ...bare, ingredients: [{ id: meshId, spot: "top", point: 0 }, { id: partId, spot: "back", point: 0 }] },
    ];
    const hashes = new Set([h, hashRobotSpec(bare), ...variants.map(hashRobotSpec)]);
    expect(hashes.size).toBe(variants.length + 2);
  });

  it("the name still doesn't count", () => {
    expect(hashRobotSpec({ ...withPart, name: "Bracket bot" })).toBe(hashRobotSpec(withPart));
  });

  it("a brain made for the bare robot doesn't fit it with a part on, and the other way round", () => {
    expect(madeForThisBody(policyFor(bare), withPart)).toBe(false);
    expect(madeForThisBody(policyFor(withPart), bare)).toBe(false);
    expect(madeForThisBody(policyFor(withPart), withPart)).toBe(true);
  });

  it("a lap time measured with a part on is dropped when the part comes off", () => {
    const own = { claim: a5Claim, sha256: sha256Hex(weights), body: timingBody(withPart), env: "line" };
    expect(ownClaimForLink(own, { sha256: own.sha256, body: timingBody(withPart), env: "line" })).toBe(a5Claim);
    expect(ownClaimForLink(own, { sha256: own.sha256, body: timingBody(bare), env: "line" })).toBeNull();
  });
});

describe("runs build the robot with its parts on", () => {
  it("bodyScene fits the parts it's given, and says plainly when it can't", () => {
    const env = findEnv("line");
    const built = bodyScene(env, withPart, lookup);
    expect(built.ok).toBe(true);
    if (built.ok) expect(built.xml).toContain("ing0_part");
    expect(bodyScene(env, withPart)).toEqual({ ok: false, errors: [PARTS_NOT_BUILT] });
    expect(bodyScene(env, withPart, () => undefined)).toEqual({ ok: false, errors: [PARTS_NOT_BUILT] });
    // A bare robot doesn't need a lookup and ignores one.
    const plain = bodyScene(env, bare);
    expect(plain.ok && bodyScene(env, bare, lookup)).toEqual(plain);
  });

  it("the part is really there: the same seed drives differently with it on", () => {
    const run = (spec: RobotSpec) => rollout(mj, { spec, parts: lookup, env: findEnv("line"), mlp, io, seed: 0, seconds: 3 });
    const a = run(bare);
    const b = run(withPart);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(b.result.instabilities).toBe(0);
    expect(b.result.traceHash).not.toBe(a.result.traceHash);
  });
});

describe("a robot with parts can be timed and checked (A6 box 5 on A9 robots)", () => {
  it("timing gives a claim, the check reproduces it exactly, and it is verified", () => {
    const seeds = [...OWN_CLAIM_SEEDS];
    const body = timingBody(withPart);
    const timedRun = checkClaim(mj, { spec: withPart, parts: [[partId, part]], env: "line", io, mlp, policyRobot: body, seeds });
    const timed = ownClaimFrom(timedRun, { sha256: sha256Hex(weights), body, env: "line", seeds });
    expect(timed.ok).toBe(true);
    if (!timed.ok) return;
    const claim = timed.value.claim;
    expect(claim.traceHash).toBe(GOLDEN_PART_CLAIM_TRACE);
    // Not the bare robot's claim: the part changes the run.
    expect(claim.traceHash).not.toBe(a5Claim.traceHash);

    // Whoever opens the link re-runs it with the parts their page gated.
    const recheck = checkClaim(mj, { spec: withPart, parts: [[partId, part]], env: "line", io, mlp, policyRobot: body, seeds: claim.seeds });
    expect(checkOutcome(claim, recheck, "line")).toMatchObject({ kind: "verified" });

    // The headless runner agrees with the worker's entry point.
    const direct = measureClaim(mj, { spec: withPart, parts: lookup, env: findEnv("line"), mlp, io, seeds });
    expect(direct.ok && direct.result.traceHash).toBe(claim.traceHash);
  });

  it("without its parts the check says the parts couldn't be built, not that the brain is broken", () => {
    const run = checkClaim(mj, { spec: withPart, env: "line", io, mlp, policyRobot: hashRobotSpec(withPart), seeds: [0] });
    expect(run).toEqual({ ok: false, error: PARTS_NOT_BUILT });
    expect(ownReason(PARTS_NOT_BUILT)).toBe(PARTS_NOT_BUILT);
    expect(checkOutcome(a5Claim, run, "line")).toEqual({
      kind: "couldnt-verify",
      reason: "cant-run",
      message: "Couldn't verify on this device: this robot's own parts couldn't be built for the check.",
    });
  });

  it("the A5 claim on the bare body is never checked on a robot carrying a part (#69's repro)", () => {
    const run = checkClaim(mj, { spec: withPart, parts: [[partId, part]], env: "line", io, mlp, policyRobot: hashRobotSpec(bare), seeds: [...a5Claim.seeds] });
    expect(run.ok).toBe(false);
    expect(checkOutcome(a5Claim, run, "line")).toMatchObject({ kind: "couldnt-verify", reason: "cant-run" });
    expect(checkOutcome(a5Claim, run, "line").message).toMatch(/different body/);
  });
});
