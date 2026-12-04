/**
 * Critic #41: claims record Paya Sim's physics generation (the parts
 * catalogue, compiler and built-in worlds), not just MuJoCo and the policy
 * runner. A claim made on other physics then says "made with an older/newer
 * version of Paya Sim" instead of blaming the sharer ("it ran differently").
 * The world fingerprint is pinned per generation, so physics can't change
 * without a bump.
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import {
  scenePhysics,
  scoringRules,
  worldFingerprint,
  fingerprintRobots,
} from "../../src/envs/fingerprint";
import { bodyScene, envScene, findEnv } from "../../src/envs";
import { defaultHumanoid } from "../../src/robot/humanoidSpec";
import { templateSpec } from "../../src/robot/templates";
import {
  CASTERS,
  CHASSIS,
  MOTORS,
  SENSORS,
  WHEELS,
} from "../../src/robot/parts";
import { hashJson, sha256Hex } from "../../src/share/hash";
import {
  compareEngine,
  currentEngine,
  FIRST_WORLD,
  MUJOCO_VERSION,
  POLICY_RUNNER,
  verifyOutcome,
  WORLD_GENERATION,
  worldOf,
  type EngineVersion,
} from "../../src/share/version";
import {
  decodeShare,
  encodeShare,
  type ClaimedResult,
  type ShareState,
} from "../../src/share/link";
import { shareDetails } from "../../src/share/details";

const FINGERPRINTS = (
  JSON.parse(
    readFileSync(
      new URL("../share/world-fingerprints.json", import.meta.url),
      "utf8",
    ),
  ) as { generations: Record<string, Record<string, string>> }
).generations;

let mj: Mujoco;
beforeAll(async () => {
  mj = await loadEngine();
});

function physicsOf(xml: string): string {
  const sim = new Sim(mj, xml);
  try {
    return hashJson(scenePhysics(sim));
  } finally {
    sim.dispose();
  }
}

describe("the world fingerprint", () => {
  it("matches this generation scene by scene (physics changed? bump WORLD_GENERATION)", () => {
    const { scenes } = worldFingerprint(mj);
    const pinned = FINGERPRINTS[WORLD_GENERATION] ?? {};
    const changed = Object.keys(pinned).filter((k) => scenes[k] !== pinned[k]);
    expect(
      changed,
      `Paya Sim's physics changed in ${changed.length} scene(s), so old claims can't reproduce on it. Bump WORLD_GENERATION in src/share/version.ts and add the new generation's scenes to tests/share/world-fingerprints.json (never edit an existing generation).`,
    ).toEqual([]);
    const added = Object.keys(scenes).filter((k) => !(k in pinned));
    expect(
      added,
      `New scenes (a new part or world): add them to ${WORLD_GENERATION} in tests/share/world-fingerprints.json; old claims aren't affected.`,
    ).toEqual([]);
    expect(Object.keys(scenes).length).toBeGreaterThan(10);
    expect(scenes).toHaveProperty("scoring");
  });

  it("is the same every time it's computed", () => {
    expect(worldFingerprint(mj).hash).toBe(worldFingerprint(mj).hash);
  });

  it("changes when a shape becomes invisible to the sensors (rays skip fully transparent geoms)", () => {
    const built = envScene(findEnv("line"), templateSpec("sensor-bot"));
    if (!built.ok) throw new Error(built.errors.join(" "));
    const hidden = built.xml.replace(
      /rgba="([\d.]+) ([\d.]+) ([\d.]+) 1"/,
      'rgba="$1 $2 $3 0"',
    );
    expect(hidden).not.toBe(built.xml);
    expect(physicsOf(hidden)).not.toBe(physicsOf(built.xml));
  });

  it("covers the humanoid's tendons too (fields MuJoCo has are counted by default)", () => {
    const built = bodyScene(findEnv("walk"), defaultHumanoid());
    if (!built.ok) throw new Error(built.errors.join(" "));
    const tweaked = built.xml.replace(
      'range="-1e2 0.13708"',
      'range="-1e2 0.2"',
    );
    expect(tweaked).not.toBe(built.xml);
    expect(physicsOf(tweaked)).not.toBe(physicsOf(built.xml));
  });

  it("covers what each score means", () => {
    expect(scoringRules()).toMatchObject({
      line: { seeds: [0, 1, 2, 3, 4, 5, 6, 7], unit: "s", better: "lower" },
      walk: { command: { forward: 1, turn: 0 } },
    });
  });

  it("covers every part in the catalogue", () => {
    const labels = fingerprintRobots().map((r) => r.label);
    for (const p of [...CHASSIS, ...WHEELS, ...MOTORS, ...CASTERS, ...SENSORS])
      expect(labels.some((l) => l.endsWith(`:${p.id}`))).toBe(true);
  });

  it("changes when physics changes (a wheel's grip)", () => {
    const built = envScene(findEnv("line"), templateSpec("sensor-bot"));
    if (!built.ok) throw new Error(built.errors.join(" "));
    const tweaked = built.xml.replace(/friction="1\.2 /, 'friction="1.21 ');
    expect(tweaked).not.toBe(built.xml);
    expect(physicsOf(tweaked)).not.toBe(physicsOf(built.xml));
  });

  it("doesn't change for colours or how the model is written", () => {
    const built = envScene(findEnv("line"), templateSpec("sensor-bot"));
    if (!built.ok) throw new Error(built.errors.join(" "));
    const recoloured = built.xml
      .replace(/rgba="[^"]*"/g, 'rgba="0.5 0.2 0.8 1"')
      .replace(/\n/g, "\n  ");
    expect(recoloured).not.toBe(built.xml);
    expect(physicsOf(recoloured)).toBe(physicsOf(built.xml));
  });

  it("lists this generation and the first, with well-formed fingerprints", () => {
    for (const gen of Object.values(FINGERPRINTS))
      for (const h of Object.values(gen)) expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(Object.keys(FINGERPRINTS)).toContain(WORLD_GENERATION);
    expect(Object.keys(FINGERPRINTS)).toContain(FIRST_WORLD);
  });
});

describe("claims and the world generation", () => {
  const here = (world?: string): EngineVersion => ({
    mujoco: MUJOCO_VERSION,
    runner: POLICY_RUNNER,
    ...(world ? { world } : {}),
  });

  it("a claim that doesn't say was made on the first generation", () => {
    expect(worldOf({ mujoco: "3.17.0", runner: "paya-mlp/1" })).toBe(
      FIRST_WORLD,
    );
    expect(worldOf(here("paya-world/3"))).toBe("paya-world/3");
    expect(compareEngine(here(), here(FIRST_WORLD))).toBe("same");
  });

  it("this site records its generation in every claim it makes (left out while it's the first)", () => {
    expect(worldOf(currentEngine())).toBe(WORLD_GENERATION);
    if (WORLD_GENERATION === FIRST_WORLD)
      expect("world" in currentEngine()).toBe(false);
  });

  it.each([
    [here("paya-world/1"), here("paya-world/2"), "older"],
    [here(), here("paya-world/2"), "older"],
    [here("paya-world/3"), here("paya-world/2"), "newer"],
    [here("other-world/2"), here("paya-world/2"), "different"],
    [
      { mujoco: "3.3.7", runner: POLICY_RUNNER, world: "paya-world/3" },
      here("paya-world/2"),
      "different",
    ], // one older, one newer
    [{ mujoco: "3.3.7", runner: POLICY_RUNNER }, here("paya-world/2"), "older"],
  ] as const)("made %j, here %j: %s", (made, site, want) => {
    expect(compareEngine(made, site)).toBe(want);
  });

  it("matters for program recipes too (it's the physics every recipe runs on)", () => {
    expect(compareEngine(here(), here("paya-world/2"), false)).toBe("older");
  });

  it("a claim made on other physics says so, instead of 'it ran differently' (the issue's repro)", () => {
    const claim: ClaimedResult = {
      score: 12.25975,
      traceHash: sha256Hex("claimed"),
      seeds: [0, 1, 2],
      engine: here(),
    };
    const out = verifyOutcome(
      claim,
      {
        traceHash: sha256Hex("measured on retuned wheels"),
        deterministic: true,
        usesPolicy: true,
        score: 12.2195,
      },
      here("paya-world/2"),
    );
    expect(out).toEqual({
      kind: "couldnt-verify",
      reason: "version",
      message:
        "Couldn't verify on this device. Made with an older version of Paya Sim, so results may differ.",
    });
    // An exact match still verifies: the physics didn't move for this robot.
    expect(
      verifyOutcome(
        claim,
        {
          traceHash: claim.traceHash,
          deterministic: true,
          usesPolicy: true,
          score: claim.score,
        },
        here("paya-world/2"),
      ).kind,
    ).toBe("verified");
  });
});

describe("links carry the world generation", () => {
  const state = (engine: ClaimedResult["engine"]): ShareState => ({
    v: 2,
    robot: templateSpec("sensor-bot"),
    env: "line",
    result: {
      score: 12.25975,
      traceHash: sha256Hex("t"),
      seeds: [0, 1],
      engine,
    },
  });

  it("round-trips a claim's generation, and shows it under Details", async () => {
    const s = state({
      mujoco: "3.17.0",
      runner: "paya-mlp/1",
      world: "paya-world/2",
    });
    const back = await decodeShare(await encodeShare(s));
    expect(back.ok && back.state).toEqual(s);
    expect(shareDetails(s).find((r) => r.term === "Engine")?.value).toBe(
      "MuJoCo 3.17.0, runner paya-mlp/1, parts and worlds version 2",
    );
  });

  it("a claim without one opens exactly as before (no world added)", async () => {
    const s = state({ mujoco: "3.17.0", runner: "paya-mlp/1" });
    const back = await decodeShare(await encodeShare(s));
    expect(back.ok && back.state).toEqual(s);
    expect(back.ok && "world" in back.state.result!.engine).toBe(false);
  });

  it("refuses a generation that isn't a plain label, like the other versions", async () => {
    for (const world of ["", "a b", 3, "x".repeat(65), "verified​"]) {
      const s = state({
        mujoco: "3.17.0",
        runner: "paya-mlp/1",
        world: world as string,
      });
      expect((await decodeShare(await encodeShare(s))).ok).toBe(false);
    }
  });

  it("Details never shows a generation label that reads like a verdict", () => {
    const s = state({
      mujoco: "3.17.0",
      runner: "paya-mlp/1",
      world: "verified/1",
    });
    expect(shareDetails(s).find((r) => r.term === "Engine")?.value).toBe(
      "MuJoCo 3.17.0, runner paya-mlp/1, parts and worlds a version label we don't recognise",
    );
  });
});
