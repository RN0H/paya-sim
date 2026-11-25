/**
 * Critic #95: a claim's seeds belong to the world, not the sharer. A link
 * that repeats one lucky start ([7×8]) or lists only the starts that worked
 * ([6, 7]) reproduces exactly on any device, so without this rule it would
 * read as "Verified on this device". Only the world's standard starts, in
 * order, can verify.
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { loadEngine, type Mujoco } from "../../src/physics/engine";
import { loadPolicyWeights } from "../../src/policy/load";
import type { Mlp } from "../../src/policy/mlp";
import { OWN_CLAIM_SEEDS } from "../../src/policy/ownClaim";
import { CLAIM_SCORES, isStandardClaim, standardSeeds } from "../../src/policy/score";
import { checkClaim, checkOutcome, NOT_STANDARD, seedsLookHonest, unstandardClaim, type CheckRequest } from "../../src/policy/verify";
import { templateSpec } from "../../src/robot/templates";
import { shareDetails } from "../../src/share/details";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import type { ClaimedResult, PolicyIO, ShareState } from "../../src/share/link";
import { currentEngine } from "../../src/share/version";

const DIR = new URL("../fixtures/policies/line-follower/", import.meta.url);
const weights = new Uint8Array(readFileSync(new URL("model.safetensors", DIR)));
const io = JSON.parse(readFileSync(new URL("io.json", DIR), "utf8")) as PolicyIO;
const a5 = JSON.parse(readFileSync(new URL("claim.json", DIR), "utf8")) as ClaimedResult;

const STANDARD = [0, 1, 2, 3, 4, 5, 6, 7];
const LUCKY = [7, 7, 7, 7, 7, 7, 7, 7];
const CHERRY = [6, 7];
const NOT_STANDARD_MSG = `Couldn't verify on this device: ${NOT_STANDARD}`;
const claimOver = (seeds: number[], over: Partial<ClaimedResult> = {}): ClaimedResult => ({ score: 12.26, traceHash: sha256Hex("t"), seeds, engine: currentEngine(), ...over });

describe("the world's standard starts (critic #95)", () => {
  it("the line track's standard starts are 0..7, the ones A5 and 'Time its laps' measure over", () => {
    expect(standardSeeds("line")).toEqual(STANDARD);
    expect(CLAIM_SCORES.line!.seeds).toEqual(STANDARD);
    expect(OWN_CLAIM_SEEDS).toEqual(STANDARD);
    expect(a5.seeds).toEqual(STANDARD);
    expect(Object.isFrozen(CLAIM_SCORES.line!.seeds)).toBe(true);
  });

  it("only the exact standard list, in order, counts", () => {
    expect(isStandardClaim("line", STANDARD)).toBe(true);
    expect(isStandardClaim("line", LUCKY)).toBe(false);
    expect(isStandardClaim("line", CHERRY)).toBe(false);
    expect(isStandardClaim("line", [0])).toBe(false);
    expect(isStandardClaim("line", [1, 0, 2, 3, 4, 5, 6, 7])).toBe(false);
    expect(isStandardClaim("line", [...STANDARD, 8])).toBe(false);
    expect(isStandardClaim("line", [0, 1, 2, 3, 4, 5, 6, 6])).toBe(false);
    expect(isStandardClaim("playground", STANDARD)).toBe(false);
    expect(isStandardClaim(undefined, STANDARD)).toBe(false);
    expect(isStandardClaim("__proto__", STANDARD)).toBe(false);
    expect(standardSeeds("toString")).toBeNull();
  });

  it("a repeated or cherry-picked claim is refused before anything runs, in plain words", () => {
    for (const seeds of [LUCKY, CHERRY, [0]]) {
      expect(unstandardClaim("line", claimOver(seeds))).toEqual({ kind: "couldnt-verify", reason: "not-standard", message: NOT_STANDARD_MSG });
    }
    expect(unstandardClaim("line", claimOver(STANDARD))).toBeNull();
    // A world without a claim score is refused by the run itself (no opinion here).
    expect(unstandardClaim("playground", claimOver(LUCKY))).toBeNull();
    expect(NOT_STANDARD_MSG).not.toMatch(/seed|hash/i);
  });

  it("a claim from another version of Paya Sim gets the version message (its standard starts may differ)", () => {
    const out = unstandardClaim("line", claimOver([0], { engine: { mujoco: "3.3.7", runner: "paya-mlp/1" } }));
    expect(out).toEqual({ kind: "couldnt-verify", reason: "version", message: "Couldn't verify on this device. Made with an older version of Paya Sim, so results may differ." });
  });

  it("the Details say whether the claim came from the standard starts", () => {
    const robot = templateSpec("sensor-bot");
    const state = (seeds: number[]): ShareState => ({ v: 2, robot, env: "line", result: claimOver(seeds) });
    const row = (s: ShareState) => shareDetails(s).find((r) => r.term === "From the standard starts");
    expect(row(state(STANDARD))).toMatchObject({ value: "yes", group: "sharer" });
    expect(row(state(LUCKY))?.value).toBe("no, so this score can't be checked on this device");
    expect(row({ v: 2, robot, env: "playground", result: claimOver(LUCKY) })).toBeUndefined();
  });
});

describe("an honest re-run of a non-standard claim is never verified (critic #95)", () => {
  let mj: Mujoco;
  let mlp: Mlp;
  beforeAll(async () => {
    mj = await loadEngine();
    const loaded = loadPolicyWeights(weights, "safetensors", "model.safetensors");
    if (!loaded.ok) throw new Error(loaded.error);
    mlp = loaded.mlp;
  });
  const spec = templateSpec("sensor-bot");
  const req = (seeds: number[]): CheckRequest => ({ spec, env: "line", io, mlp, policyRobot: hashRobotSpec(spec), seeds });

  it("[7, 7] reproduces bit-for-bit here, yet it is not verified", () => {
    const run = checkClaim(mj, req([7, 7]));
    if (!run.ok) throw new Error(run.error);
    const claim = claimOver([7, 7], { traceHash: run.traceHash, score: run.score! });
    // The hashes match exactly (this is the attack), yet it is refused, with or without the world named.
    expect(checkOutcome(claim, run, "line")).toEqual({ kind: "couldnt-verify", reason: "not-standard", message: NOT_STANDARD_MSG });
    expect(checkOutcome(claim, run)).toEqual({ kind: "couldnt-verify", reason: "not-standard", message: NOT_STANDARD_MSG });
  });

  it("[7×8] and [6, 7] are refused whatever this device measured", () => {
    for (const seeds of [LUCKY, CHERRY]) {
      const claim = claimOver(seeds);
      const matching = { ok: true as const, traceHash: claim.traceHash, score: claim.score, runs: seeds.length };
      expect(checkOutcome(claim, matching, "line").kind).not.toBe("verified");
      expect(checkOutcome(claim, null, "line").kind).not.toBe("verified");
    }
  });

  it("without the world named, repeated starts or a list without seed 0 are still never verified", () => {
    for (const seeds of [LUCKY, CHERRY, [0, 0], [1], [0, 3, 3]]) {
      const claim = claimOver(seeds);
      const matching = { ok: true as const, traceHash: claim.traceHash, score: claim.score, runs: seeds.length };
      expect(checkOutcome(claim, matching)).toMatchObject({ kind: "couldnt-verify", reason: "not-standard" });
    }
    expect(seedsLookHonest(STANDARD)).toBe(true);
    expect(seedsLookHonest([0])).toBe(true);
    expect(seedsLookHonest([7, 7])).toBe(false);
    expect(seedsLookHonest([6, 7])).toBe(false);
  });

    it("the honest A5 claim over the standard starts still verifies with the world given", () => {
    const run = checkClaim(mj, req(a5.seeds));
    expect(checkOutcome(a5, run, "line")).toEqual({ kind: "verified", message: "Verified on this device: it did exactly what was claimed." });
  });
});
