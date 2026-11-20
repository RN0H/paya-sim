/**
 * A3: the Details rows behind an opened recipe: hashes, policy file,
 * license, claimed result and engine, in plain words.
 */
import { describe, expect, it } from "vitest";
import { shareDetails } from "../../src/share/details";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import type { ShareState } from "../../src/share/link";
import { templateSpec } from "../../src/robot/templates";

const URL_ = "https://huggingface.co/paya/line-rover/resolve/0123456789abcdef0123456789abcdef01234567/policy.safetensors";
const full = (): ShareState => ({
  v: 2,
  robot: templateSpec("sensor-bot"),
  env: "line",
  policy: {
    weights: { sha256: sha256Hex("w"), url: URL_, format: "safetensors" },
    robot: hashRobotSpec(templateSpec("sensor-bot")),
    io: { observation: [{ source: "sensor:line_left", size: 1 }, { source: "sensor:line_right", size: 1 }], action: { actuators: ["left", "right"], scale: [1, 1] }, controlHz: 50 },
    license: "MIT",
    deterministic: true,
  },
  result: { score: 0.9, traceHash: sha256Hex("t"), seeds: [1, 2], engine: { mujoco: "3.3.7", runner: "paya-mlp/1" } },
  ingredients: [{ sha256: sha256Hex("i"), url: "https://huggingface.co/x/y/resolve/main/part.json", format: "paya-ingredient", license: "CC0-1.0" }],
});
const row = (s: ShareState, term: string) => shareDetails(s).find((r) => r.term === term);

describe("share details", () => {
  it("a scene with no robot, policy or claim has nothing to show", () => {
    expect(shareDetails({ v: 2, scene: "arm" })).toEqual([]);
  });

  it("shows every fingerprint, the policy's source and license, and the claim with its engine", () => {
    const s = full();
    expect(row(s, "Robot fingerprint (hash)")).toMatchObject({ value: hashRobotSpec(s.robot!), code: true });
    expect(row(s, "Brain file (policy) fingerprint")?.value).toBe(sha256Hex("w"));
    expect(row(s, "Brain file source")).toMatchObject({ value: URL_, href: URL_ });
    expect(row(s, "Brain file license")?.value).toBe("MIT");
    expect(row(s, "Made for")?.value).toBe("this robot's body");
    expect(row(s, "Can be checked exactly")?.value).toMatch(/^yes/);
    expect(row(s, "Claimed score")?.value).toBe("Average lap time: 0.90 s over 2 runs (not checked on this device yet)");
    expect(row(s, "Exact claimed value")?.value).toBe("0.9");
    expect(row(s, "Measured over")?.value).toBe("2 runs (seeds 1, 2)");
    expect(row(s, "Run fingerprint (trace hash)")?.value).toBe(sha256Hex("t"));
    expect(row(s, "Engine")?.value).toBe("MuJoCo 3.3.7, runner paya-mlp/1");
    expect(row(s, "Ingredient (part) fingerprint")?.value).toBe(sha256Hex("i"));
    expect(row(s, "Ingredient license")?.value).toBe("CC0-1.0");
  });

  it("says plainly when the policy was made for a different body", () => {
    const s = { ...full(), robot: templateSpec("scout") };
    expect(row(s, "Made for")?.value).toMatch(/different body/);
  });

  it("numbers ingredients when there are several", () => {
    const s = full();
    s.ingredients = [s.ingredients![0]!, { ...s.ingredients![0]!, license: "MIT" }];
    expect(row(s, "Ingredient 2 license")?.value).toBe("MIT");
  });
});
