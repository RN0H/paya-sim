/**
 * A7 part 5: a humanoid in a recipe. The link format's `humanoid` slot (a
 * third kind of robot beside `robot` and `scene`), its validation, its body
 * fingerprint (golden), whether a brain fits it, and that a brain's runs,
 * claims and checks work on it exactly as on a rover (golden trace hashes,
 * so the browser can be held to Node's bits). Node only.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { findEnv } from "../../src/envs";
import { WALK_START, WALKWAY } from "../../src/envs/walk";
import { loadEngine, type Mujoco } from "../../src/physics/engine";
import { measureClaim } from "../../src/policy/claim";
import { madeForThisBody } from "../../src/policy/fit";
import { testBrain } from "../../src/policy/humanoidTrial";
import { startLivePolicy, OTHER_BODY } from "../../src/policy/live";
import { rollout } from "../../src/policy/rollout";
import { checkClaim } from "../../src/policy/verify";
import { compileHumanoid, G1_MJLAB_IO, HUMANOID_CREDITS } from "../../src/robot/humanoid";
import { defaultHumanoid, humanoidScene, isHumanoidSpec, validateHumanoidSpec } from "../../src/robot/humanoidSpec";
import { templateSpec } from "../../src/robot/templates";
import { Sim } from "../../src/physics/engine";
import { shareDetails } from "../../src/share/details";
import { hashBody, hashHumanoidSpec, hashRobotSpec } from "../../src/share/hash";
import { decodeShare, encodeShare, parseState, type PolicyRef, type ShareState } from "../../src/share/link";
import { recipeMjz } from "../../src/share/mjz";

let mj: Mujoco;
beforeAll(async () => {
  mj = await loadEngine();
});

const G1 = defaultHumanoid("Walker");
const FILE = "a".repeat(64);
const brainFor = (robot: string): PolicyRef => ({
  weights: { sha256: FILE, url: "https://huggingface.co/someone/g1-walk/resolve/0123456789abcdef0123456789abcdef01234567/policy.onnx", format: "onnx" },
  robot,
  io: G1_MJLAB_IO,
  license: "Apache-2.0",
  deterministic: true,
});

describe("a humanoid's description", () => {
  it("accepts the G1 with a name, and keeps only the fields it knows", () => {
    const r = validateHumanoidSpec({ ...G1, extra: "ignored" });
    expect(r).toEqual({ ok: true, spec: { kind: "humanoid", version: 1, body: "g1", name: "Walker" } });
    expect(isHumanoidSpec(G1)).toBe(true);
    expect(isHumanoidSpec(templateSpec("scout"))).toBe(false);
  });

  it("refuses unknown bodies, versions and bad names in plain words, and never throws", () => {
    const bad = (x: unknown) => {
      const r = validateHumanoidSpec(x);
      expect(r.ok).toBe(false);
      return r.ok ? [] : r.errors;
    };
    expect(bad({ ...G1, body: "atlas" }).join(" ")).toContain('There\'s no humanoid body called "atlas". Choices: "g1" (G1).');
    expect(bad({ ...G1, version: 2 }).join(" ")).toContain("only version 1 is supported");
    expect(bad({ ...G1, name: "" })).toEqual(["Give the robot a name."]);
    expect(bad({ ...G1, name: "a\nb" }).join(" ")).toContain("hidden or broken character");
    expect(bad({ ...G1, kind: undefined }).join(" ")).toContain("isn't a humanoid");
    // Nothing long or odd from a link is repeated back (critic #70).
    expect(bad({ ...G1, body: "x".repeat(5000) })).toEqual(['There\'s no humanoid body like that. Choices: "g1" (G1).']);
    expect(bad({ ...G1, body: ["x".repeat(5000)] })).toEqual(['There\'s no humanoid body like that. Choices: "g1" (G1).']);
    expect(bad({ ...G1, version: "9".repeat(5000) })).toEqual(["This humanoid was saved in another format, but only version 1 is supported."]);
    expect(bad({ ...G1, version: 2 })).toEqual(["This humanoid was saved in format version 2, but only version 1 is supported."]);
    for (const x of [null, 3, "g1", [], { __proto__: { kind: "humanoid", version: 1, body: "g1", name: "x" } }]) bad(x);
    const trap = new Proxy({}, { get: () => { throw new Error("no"); }, has: () => { throw new Error("no"); }, getOwnPropertyDescriptor: () => { throw new Error("no"); } });
    expect(bad(trap)).toEqual(["This robot description couldn't be read."]);
  });

  it("goes on the walkway only, for now (in plain words)", () => {
    expect(humanoidScene(WALKWAY, G1).ok).toBe(true);
    expect(humanoidScene(findEnv("maze"), G1)).toEqual({ ok: false, errors: ['A humanoid can only go on the walkway for now, not in "Maze".'] });
  });

  it("is built standing at the walkway's start, named as the recipe names it", () => {
    const built = humanoidScene(WALKWAY, { ...G1, name: 'Bo "& <b>' });
    expect(built.ok).toBe(true);
    const sim = new Sim(mj, built.ok ? built.xml : "");
    try {
      expect(sim.modelName).toBe('Bo "& <b>');
      expect(sim.model.nu).toBe(29);
      expect(sim.model.ngeom).toBeGreaterThan(30);
    } finally {
      sim.dispose();
    }
  });
});

describe("a humanoid's body fingerprint", () => {
  it("is stable (golden), ignores the name, covers the model itself, and never matches a rover's", () => {
    expect(hashHumanoidSpec(G1)).toBe(GOLDEN_G1_BODY);
    expect(hashHumanoidSpec({ ...G1, name: "Other" })).toBe(GOLDEN_G1_BODY);
    expect(hashBody(G1)).toBe(GOLDEN_G1_BODY);
    expect(hashBody(templateSpec("scout"))).toBe(hashRobotSpec(templateSpec("scout")));
    expect(hashHumanoidSpec({ ...G1, version: 2 as 1 })).not.toBe(GOLDEN_G1_BODY);
    for (const t of ["scout", "hauler", "sensor-bot"]) expect(hashRobotSpec(templateSpec(t))).not.toBe(GOLDEN_G1_BODY);
  });

  it("decides whether a brain fits: a G1 brain fits any G1, never a rover, and a rover's never fits the G1", () => {
    const g1Brain = brainFor(hashHumanoidSpec(G1));
    expect(madeForThisBody(g1Brain, { ...G1, name: "Renamed" })).toBe(true);
    expect(madeForThisBody(g1Brain, templateSpec("scout"))).toBe(false);
    expect(madeForThisBody(brainFor(hashRobotSpec(templateSpec("scout"))), G1)).toBe(false);
  });
});

describe("a humanoid recipe link", () => {
  const recipe = (over: Partial<ShareState> = {}): ShareState => ({
    v: 2,
    humanoid: G1,
    env: "walk",
    policy: brainFor(hashHumanoidSpec(G1)),
    result: { score: 7.5, traceHash: "b".repeat(64), seeds: [0, 1, 2], engine: { mujoco: "3.17.0", runner: "paya-runner/1" } },
    ...over,
  });

  it("round-trips with a brain and a claim, compressed and plain, and stays short enough to send", async () => {
    for (const compress of [true, false]) {
      const payload = await encodeShare(recipe(), { compress });
      expect(await decodeShare(payload)).toEqual({ ok: true, state: recipe() });
      if (compress) expect(`http://192.168.1.20:4173/pai-sim/#s=${payload}`.length).toBeLessThan(2000);
    }
    // Without a brain, and as the parent of a remix.
    const bare: ShareState = { v: 2, humanoid: G1, env: "walk" };
    expect(await decodeShare(await encodeShare(bare))).toEqual({ ok: true, state: bare });
    const remix: ShareState = { ...recipe({ humanoid: { ...G1, name: "Mine" } }), parent: bare };
    expect(await decodeShare(await encodeShare(remix))).toEqual({ ok: true, state: remix });
  });

  it("refuses a humanoid somewhere it can't go, with a program or home-made parts, or beside another robot", () => {
    const err = (x: unknown) => {
      const r = parseState(x);
      return r.ok ? null : r.error;
    };
    expect(err(recipe({ env: "maze" }))).toBe("This link puts a humanoid somewhere it can't go yet: humanoids only go on the walkway for now.");
    expect(err({ ...recipe(), env: undefined })).toBe("This link puts a humanoid somewhere it can't go yet: humanoids only go on the walkway for now.");
    expect(err(recipe({ program: { language: "javascript", code: "x" } }))).toBe("This link gives a humanoid a program, and humanoids can't run programs yet.");
    expect(err({ ...recipe(), ingredients: [] })).toBe("This link fits home-made parts to a humanoid, and humanoids can't carry them yet.");
    expect(err({ ...recipe(), humanoid: { ...G1, body: "atlas" } })).toMatch(/^The humanoid in this link can't be built: There's no humanoid body called "atlas"/);
    expect(err({ ...recipe(), robot: templateSpec("scout") })).toMatch(/^This link is broken/);
    expect(err({ ...recipe(), scene: "hello" })).toMatch(/^This link is broken/);
  });

  it("is not a thing in v1 links: a v1 link's humanoid field is ignored like any unknown field", () => {
    expect(parseState({ v: 1, scene: "hello", humanoid: G1 })).toEqual({ ok: true, state: { v: 1, scene: "hello" } });
    expect(parseState({ v: 1, humanoid: G1, env: "walk" }).ok).toBe(false);
  });

  it("names the body's source and licenses in Details, and whether the brain was made for it", () => {
    const rows = shareDetails(recipe());
    const at = (term: string) => rows.find((r) => r.term === term)?.value;
    expect(at("Body (where it comes from)")).toBe(HUMANOID_CREDITS.g1);
    expect(at("Body (where it comes from)")).toContain("BSD-3-Clause");
    expect(at("Body (where it comes from)")).toContain("Apache-2.0");
    expect(at("Robot fingerprint (hash)")).toBe(GOLDEN_G1_BODY);
    expect(at("Made for")).toBe("this robot's body");
    expect(shareDetails(recipe({ policy: brainFor(hashRobotSpec(templateSpec("scout"))) })).find((r) => r.term === "Made for")?.value).toBe(
      "a different body (it won't drive this one)",
    );
  });

  it("exports to a .mjz as the humanoid on the walkway", () => {
    const out = recipeMjz({ humanoid: G1, env: "walk" });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.fileName).toBe("walker.mjz");
    expect(out.xml).toContain('<mujoco model="Walker">');
    expect(out.xml).toContain('name="walk_finish_left"');
  });
});

describe("a brain on a humanoid recipe", () => {
  const io = G1_MJLAB_IO;

  it("rolls out exactly like the headless humanoid trial (same physics, same brain path) and gives golden trace hashes", () => {
    const r = rollout(mj, { spec: G1, env: WALKWAY, mlp: testBrain(), io, seed: 0, seconds: 2, steer: () => ({ forward: 1, turn: 0 }) });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.result.instabilities).toBe(0);
    expect(r.result.error).toBeNull();
    expect(r.result.steps).toBe(400);
    // The same model as the headless trial (`npm run policy-check -- --humanoid g1`) tries brains on, apart from its name.
    const built = humanoidScene(WALKWAY, G1);
    expect(built.ok && built.xml).toBe(compileHumanoid("g1", { pose: WALK_START, world: WALKWAY.world, modelName: "Walker" }));
    expect(r.result.traceHash).toBe(GOLDEN_ROLLOUT_SEED0);
    const seeded = rollout(mj, { spec: G1, env: WALKWAY, mlp: testBrain(), io, seed: 7, seconds: 2 });
    expect(seeded.ok && seeded.result.traceHash).toBe(GOLDEN_ROLLOUT_SEED7);
  });

  it("measures and checks a claim the same way as on a rover: a brain that lets it fall has no score, and the check reproduces the trace", () => {
    const seeds = [0, 1];
    const claim = measureClaim(mj, { spec: G1, env: WALKWAY, mlp: testBrain(), io, seeds });
    expect(claim.ok).toBe(true);
    if (!claim.ok) return;
    expect(claim.result.score).toBeNull(); // it falls: no finish, no claim
    expect(claim.result.claim).toBeNull();
    expect(claim.result.runs.map((r) => r.lap)).toEqual(["off", "off"]); // "off": fell over or left the lane
    expect(claim.result.traceHash).toBe(GOLDEN_CLAIM_TRACE);
    const check = checkClaim(mj, { spec: { ...G1, name: "Renamed" }, env: "walk", io, mlp: testBrain(), policyRobot: hashHumanoidSpec(G1), seeds });
    expect(check).toEqual({ ok: true, traceHash: claim.result.traceHash, score: null, runs: 2 });
    // A rover's brain is never run on the humanoid, and the humanoid's never on a rover.
    expect(checkClaim(mj, { spec: G1, env: "walk", io, mlp: testBrain(), policyRobot: hashRobotSpec(templateSpec("scout")), seeds })).toEqual({ ok: false, error: OTHER_BODY });
  });

  it("drives the humanoid live, and refuses a brain made for another body", () => {
    const built = humanoidScene(WALKWAY, G1);
    const sim = new Sim(mj, built.ok ? built.xml : "");
    try {
      expect(startLivePolicy(sim, G1, brainFor(hashRobotSpec(templateSpec("scout"))), testBrain())).toEqual({ ok: false, errors: [OTHER_BODY] });
      const started = startLivePolicy(sim, G1, brainFor(hashHumanoidSpec(G1)), testBrain());
      expect(started.ok).toBe(true);
      if (started.ok) expect(started.run.steerable).toBe(true);
    } finally {
      sim.dispose();
    }
  });
});

const GOLDEN_G1_BODY = "97bcd2b2720f6aa191c2d06fb38231ada5567b04cff869e6a9aa3193b783ce08";
const GOLDEN_ROLLOUT_SEED0 = "577517413e81dff8c9b8ab6da09ebbf5564487a6a4c636a967aa5439266d7ab4";
const GOLDEN_ROLLOUT_SEED7 = "7acf12bc9489a782e0a24b7cd6696824d2ca438d9bb9a9bfbea9c9cf31d30a39";
const GOLDEN_CLAIM_TRACE = "4e428967b71a356765cef5f25f680ae8dc0da00f03dd5904dc84a282260a1f86";
