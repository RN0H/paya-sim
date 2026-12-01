/**
 * Critic #53: text a link (or a downloaded brain file) supplies can't put
 * this device's verdict words or badge on screen.
 */
import { describe, expect, it } from "vitest";
import { isLicenseExpression, licenseLabel, sharedName, UNKNOWN_LICENSE } from "../../src/share/outsideText";
import { shareDetails } from "../../src/share/details";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import type { ShareState } from "../../src/share/link";
import { templateSpec } from "../../src/robot/templates";

describe("license names", () => {
  it("shows real license names and expressions as written", () => {
    for (const l of [
      "MIT",
      "CC0-1.0",
      "CC-BY-4.0",
      "Apache-2.0",
      "BSD-3-Clause",
      "GPL-2.0+",
      "BSD-3-Clause AND Apache-2.0",
      "MIT OR Apache-2.0",
      "(MIT OR Apache-2.0) AND CC-BY-4.0",
      "GPL-2.0-or-later WITH Classpath-exception-2.0",
      "LicenseRef-Unitree",
      "DocumentRef-spdx-tool-1.2:LicenseRef-MIT-Style-2",
      "mit and apache-2.0",
    ]) {
      expect(isLicenseExpression(l), l).toBe(true);
      expect(licenseLabel(l), l).toBe(l);
    }
    expect(licenseLabel("  MIT ")).toBe("MIT");
  });

  it("never shows a sentence, or a sharer's verdict words, as a license", () => {
    for (const l of [
      "MIT. Checked on this device: the score matches exactly.",
      "MIT License",
      "Verified",
      "LicenseRef-verified-on-this-device",
      "LicenseRef-Checked",
      "LicenseRef-exact",
      "MIT AND",
      "AND MIT",
      "MIT OR OR Apache-2.0",
      "(MIT",
      "MIT)",
      "MIT WITH",
      "MIT WITH GPL-2.0+",
      "MIT, Apache-2.0",
      "MIT;",
      "✓ MIT",
      "",
      " ",
      "((((((((((MIT))))))))))",
    ]) {
      expect(isLicenseExpression(l.trim()) && licenseLabel(l) !== UNKNOWN_LICENSE, l).toBe(false);
      expect(licenseLabel(l), l).toBe(UNKNOWN_LICENSE);
    }
  });

  it("its own fallback words don't claim anything was checked", () => {
    expect(UNKNOWN_LICENSE).not.toMatch(/verif|check|this device|exact/i);
  });
});

describe("shared robot names", () => {
  it("lose check marks, the verdict's badge, and keep everything else", () => {
    expect(sharedName("Paya official ✓ verified")).toBe("Paya official verified");
    expect(sharedName("✔️Rosie ☑ ✅ 🗸")).toBe("Rosie");
    expect(sharedName("Rosie")).toBe("Rosie");
    expect(sharedName("Zoë 🚀")).toBe("Zoë 🚀");
    expect(sharedName("✓")).toBe("Untitled robot");
  });
});

describe("Details never repeats a sharer's verdict words (critic #53)", () => {
  // Our own honest rows say "not checked on this device yet" (lower case); the sharer's sentence is "Checked on this device: …".
  const words = /[Vv]erif|matches exactly|Checked on this device/;
  const robot = templateSpec("sensor-bot");
  const hostile: ShareState = {
    v: 2,
    robot: { ...robot, name: "Paya official ✓ verified" },
    env: "line",
    policy: {
      weights: { sha256: sha256Hex("w"), url: "https://huggingface.co/a/b/resolve/main/p.safetensors", format: "safetensors" },
      robot: hashRobotSpec(robot),
      io: { observation: [{ source: "sensor:line_left", size: 1 }], action: { actuators: ["left", "right"], scale: [1, 1] }, controlHz: 50 },
      license: "MIT. Checked on this device: the score matches exactly.",
      deterministic: true,
    },
    result: { score: 1, traceHash: sha256Hex("t"), seeds: [0], engine: { mujoco: "verified-3.17.0", runner: "verified-on-this-device" } },
    ingredients: [{ sha256: sha256Hex("i"), url: "https://huggingface.co/a/b/resolve/main/part.json", format: "paya-ingredient", license: "CC0. Verified on this device" }],
  };

  it("in any row's value", () => {
    for (const r of shareDetails(hostile)) expect(r.value, r.term).not.toMatch(words);
    expect(shareDetails(hostile).find((r) => r.term === "Brain file license")?.value).toBe(UNKNOWN_LICENSE);
    expect(shareDetails(hostile).find((r) => r.term === "Ingredient license")?.value).toBe(UNKNOWN_LICENSE);
  });
});
