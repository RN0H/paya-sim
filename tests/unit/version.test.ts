/**
 * A3: engine version handling. A claim records the MuJoCo build and policy
 * runner; when a link's versions differ from this site's, the verify step
 * says so in plain words instead of a generic "couldn't verify", and the
 * recipe still opens. Fixture links (tests/share/engine-links.json) carry
 * older, newer and different engines.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  compareEngine,
  currentEngine,
  engineNote,
  MUJOCO_VERSION,
  POLICY_RUNNER,
  verifyOutcome,
  type EngineMatch,
} from "../../src/share/version";
import { decodeShare, type ClaimedResult, type ShareState } from "../../src/share/link";
import { shareDetails } from "../../src/share/details";
import { sha256Hex } from "../../src/share/hash";
import { loadEngine } from "../../src/physics/engine";

interface EngineLink {
  name: string;
  expect: EngineMatch;
  compressed: string;
  state: ShareState;
}
const LINKS = (JSON.parse(readFileSync(new URL("../share/engine-links.json", import.meta.url), "utf8")) as { links: EngineLink[] }).links;
const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { dependencies: Record<string, string> };

const claim = (mujoco: string, runner: string, traceHash = sha256Hex("trace")): ClaimedResult => ({
  score: 1,
  traceHash,
  seeds: [1],
  engine: { mujoco, runner },
});

describe("this site's engine", () => {
  it("is the pinned MuJoCo build, and the WASM really is that build", async () => {
    expect(pkg.dependencies["@mujoco/mujoco"]).toBe(MUJOCO_VERSION);
    const mj = await loadEngine();
    expect(mj.mj_versionString()).toBe(MUJOCO_VERSION);
    expect(currentEngine()).toEqual({ mujoco: MUJOCO_VERSION, runner: POLICY_RUNNER });
  });
});

describe("compareEngine", () => {
  const here = { mujoco: "3.17.0", runner: "paya-mlp/2" };
  it.each([
    [{ mujoco: "3.17.0", runner: "paya-mlp/2" }, "same"],
    [{ mujoco: "3.3.7", runner: "paya-mlp/2" }, "older"], // numeric, not string, order
    [{ mujoco: "3.17", runner: "paya-mlp/2" }, "different"], // equal number, other spelling: not "older"
    [{ mujoco: "3.17.0", runner: "paya-mlp/02" }, "different"],
    [{ mujoco: "3.17.0", runner: "paya-mlp/1" }, "older"],
    [{ mujoco: "2.3.0", runner: "paya-mlp/1" }, "older"],
    [{ mujoco: "4.0.0", runner: "paya-mlp/2" }, "newer"],
    [{ mujoco: "3.17.0", runner: "paya-mlp/10" }, "newer"],
    [{ mujoco: "4.0.0", runner: "paya-mlp/1" }, "different"], // one older, one newer
    [{ mujoco: "3.17.0", runner: "onnx-wasm/1" }, "different"], // another runner
    [{ mujoco: "3.17.0-dev", runner: "paya-mlp/2" }, "different"], // can't be ordered
  ] as const)("%j is %s", (made, want) => {
    expect(compareEngine(made, here)).toBe(want);
  });

  it("ignores the runner when no policy drove the robot", () => {
    expect(compareEngine({ mujoco: "3.17.0", runner: "paya-mlp/1" }, here, false)).toBe("same");
    expect(compareEngine({ mujoco: "3.17.0", runner: "anything" }, here, false)).toBe("same");
    expect(compareEngine({ mujoco: "3.3.7", runner: "paya-mlp/9" }, here, false)).toBe("older");
  });

  it("has a plain sentence for every difference, and none when the same", () => {
    expect(engineNote("same")).toBeNull();
    expect(engineNote("older")).toBe("Made with an older version of Paya Sim, so results may differ.");
    expect(engineNote("newer")).toBe("Made with a newer version of Paya Sim, so results may differ.");
    expect(engineNote("different")).toBe("Made with a different version of Paya Sim, so results may differ.");
    for (const m of ["older", "newer", "different"] as const) expect(engineNote(m)).not.toMatch(/mujoco|runner|hash|engine/i);
  });
});

describe("verifyOutcome", () => {
  const here = currentEngine();
  it("verifies only an exact trace-hash match on the deterministic runner", () => {
    const c = claim(here.mujoco, here.runner);
    expect(verifyOutcome(c, { traceHash: c.traceHash, deterministic: true, usesPolicy: true }).kind).toBe("verified");
    expect(verifyOutcome(c, { traceHash: c.traceHash, deterministic: false, usesPolicy: true })).toMatchObject({ kind: "couldnt-verify", reason: "not-deterministic" });
    expect(verifyOutcome(c, { traceHash: sha256Hex("other"), deterministic: true, usesPolicy: true })).toMatchObject({ kind: "couldnt-verify", reason: "different-result" });
    expect(verifyOutcome(c, { traceHash: null, deterministic: true, usesPolicy: true }).kind).toBe("didnt-finish");
  });

  it("says it's a version difference, not a generic failure, when the engine differs", () => {
    const c = claim("3.3.7", here.runner);
    const out = verifyOutcome(c, { traceHash: sha256Hex("other"), deterministic: true, usesPolicy: true });
    expect(out).toEqual({ kind: "couldnt-verify", reason: "version", message: "Couldn't verify on this device. Made with an older version of Paya Sim, so results may differ." });
  });

  it("puts the version first, even for a policy that isn't on the deterministic runner", () => {
    const c = claim(here.mujoco, "onnx-wasm/1");
    const out = verifyOutcome(c, { traceHash: c.traceHash, deterministic: false, usesPolicy: true });
    expect(out).toEqual({ kind: "couldnt-verify", reason: "version", message: "Couldn't verify on this device. Made with a different version of Paya Sim, so results may differ." });
  });

  it("a program recipe isn't 'older' just because the policy runner moved on", () => {
    const c = claim(here.mujoco, "paya-mlp/0");
    expect(verifyOutcome(c, { traceHash: sha256Hex("other"), deterministic: true, usesPolicy: false })).toMatchObject({ reason: "different-result" });
  });

  it("still verifies a matching run made on another engine (an exact match is an exact match)", () => {
    const c = claim("3.3.7", here.runner);
    expect(verifyOutcome(c, { traceHash: c.traceHash, deterministic: true, usesPolicy: true }).kind).toBe("verified");
  });
});

describe("fixture links with another engine", () => {
  it("covers older, newer and different engines", () => {
    expect(new Set(LINKS.map((l) => l.expect))).toEqual(new Set(["older", "newer", "different"]));
  });

  for (const link of LINKS) {
    it(`${link.name}: opens unchanged, and says why it can't be checked exactly`, async () => {
      const r = await decodeShare(link.compressed);
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.state).toEqual(link.state);
      const claimed = r.state.result!;
      expect(compareEngine(claimed.engine, undefined, !!r.state.policy)).toBe(link.expect);
      const note = engineNote(link.expect)!;
      expect(shareDetails(r.state).find((row) => row.term === "Version")?.value).toBe(note);
      const out = verifyOutcome(claimed, { traceHash: sha256Hex("measured here"), deterministic: r.state.policy?.deterministic ?? true, usesPolicy: !!r.state.policy });
      expect(out).toEqual({ kind: "couldnt-verify", reason: "version", message: `Couldn't verify on this device. ${note}` });
    });
  }

  it("a claim made on this site's engine has no version note", () => {
    const s = { ...LINKS[0]!.state, result: { ...LINKS[0]!.state.result!, engine: currentEngine() } };
    expect(shareDetails(s).some((row) => row.term === "Version")).toBe(false);
  });
});
