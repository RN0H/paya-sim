/**
 * Critic #53: text a link (or a downloaded brain file) supplies can't put
 * this device's verdict words or badge on screen.
 */
import { describe, expect, it } from "vitest";
import { CUSTOM_LICENSE, isLicenseExpression, licenseLabel, sharedName, UNKNOWN_LICENSE } from "../../src/share/outsideText";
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
      "mit and apache-2.0",
    ]) {
      expect(isLicenseExpression(l), l).toBe(true);
      expect(licenseLabel(l), l).toBe(l);
    }
    expect(licenseLabel("  MIT ")).toBe("MIT");
  });

  it("a maker's own license (LicenseRef) reads as a custom license, never its words", () => {
    for (const l of ["LicenseRef-Unitree", "DocumentRef-spdx-tool-1.2:LicenseRef-MIT-Style-2", "LicenseRef-Score-confirmed-on-your-phone"]) {
      expect(isLicenseExpression(l), l).toBe(true);
      expect(licenseLabel(l), l).toBe(CUSTOM_LICENSE);
    }
  });

  it("an id that isn't a well-known license is never shown as written (it could be a sentence in disguise)", () => {
    for (const l of ["Score-confirmed-on-your-phone", "Paya-official-approved-score-99", "Reproduced-here", "SAFE-NO-MALWARE", "V3rified-0n-this-d3vice", "MIT AND Reproduced-here", "MIT WITH Approved-exception"]) {
      expect(isLicenseExpression(l), l).toBe(true);
      expect(licenseLabel(l), l).toBe(UNKNOWN_LICENSE);
    }
  });

  it("never shows a sentence, or a sharer's verdict words, as a license", () => {
    for (const l of [
      "LicenseRef-verified AND MIT",
      "MIT. Checked on this device: the score matches exactly.",
      "MIT License",
      "Verified",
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
      expect(licenseLabel(l), l).toBe(UNKNOWN_LICENSE);
    }
  });

  it("its own fallback words don't claim anything was checked", () => {
    for (const w of [UNKNOWN_LICENSE, CUSTOM_LICENSE]) expect(w).not.toMatch(/verif|check|this device|exact/i);
  });
});

describe("shared robot names", () => {
  it("lose check marks, the verdict's badge, and keep everything else", () => {
    expect(sharedName("✔️Rosie ☑ ✅ 🗸 √")).toBe("Rosie");
    expect(sharedName("Paya ✓ official")).toBe("Paya official");
    expect(sharedName("Rosie")).toBe("Rosie");
    expect(sharedName("Zoë 🚀 👩‍🚀")).toBe("Zoë 🚀 👩‍🚀");
    expect(sharedName("Checkers bot")).toBe("Checkers bot");
    expect(sharedName("✓")).toBe("Untitled robot");
  });

  it("a name that uses the verdict's words isn't shown at all", () => {
    for (const n of ["Paya official ✓ verified", "Verified on this device", "VERIFIED", "Checked", "checked on this device", "Rosie, check it on this device", "Score matches exactly", "Paya ✓\u200Bverified", "ver\u200Dified", "Rosie √ verified"]) {
      expect(sharedName(n), n).toBe("Untitled robot");
    }
    expect(sharedName("✓ Verified on this device", "Untitled brain")).toBe("Untitled brain");
  });
});

describe("look-alike letters can't sneak the verdict's words past the name check (QA on #157)", () => {
  it.each([
    ["maths bold", "\u{1D415}\u{1D41E}\u{1D42B}\u{1D422}\u{1D41F}\u{1D422}\u{1D41E}\u{1D41D} by Paya"],
    ["full-width", "Paya \uFF56\uFF45\uFF52\uFF49\uFF46\uFF49\uFF45\uFF44"],
    ["a combining accent", "Ve\u0301rified"],
    ["a combining grapheme joiner", "Ver\u034Fified"],
    ["a Mongolian vowel separator", "Ver\u180Eified"],
    ["an invisible times", "Ver\u2062ified"],
    ["full-width words", "\uFF54\uFF48\uFF49\uFF53 \uFF44\uFF45\uFF56\uFF49\uFF43\uFF45"],
    ["a Cyrillic е", "V\u0435rified by Paya"],
    ["Cyrillic in both words", "Ch\u0435cked on this d\u0435vice"],
    ["a Greek iota", "Ver\u03B9fied"],
    ["a dotless i", "Ver\u0131fied"],
    ["a small-capital E", "V\u1D07rified"],
    ["a Lisu letter", "Ver\uA4F2fied"],
    ["a Hangul filler", "Ver\u3164ified"],
    ["a Braille blank", "Ver\u2800ified"],
    ["a dot", "Veri.fied"],
    ["spaced letters", "V e r i f i e d"],
    ["other wording", "Confirmed on your phone"],
  ])("with %s", (_, name) => {
    expect(sharedName(name)).toBe("Untitled robot");
  });

  it("a reversed word never reaches the screen with its direction override", () => {
    // Without the override "deifirev" is drawn as stored: backwards, so it no longer reads "verified".
    expect(sharedName("\u202Edeifirev")).toBe("deifirev");
    expect(sharedName("\u2067deifirev\u2069")).toBe("deifirev");
    expect(sharedName("\u202Ebot")).toBe("bot");
    expect(sharedName("Rover \u2067X\u2069")).toBe("Rover X");
  });

  it("other check-like symbols are dropped, and a name of only invisible characters isn't shown", () => {
    expect(sharedName("\u{10102} Rover \u{1FBB1}\u237B")).toBe("Rover");
    expect(sharedName("\u2062")).toBe("Untitled robot");
    expect(sharedName("\u3164")).toBe("Untitled robot");
  });

  it("ordinary accented and non-Latin names stay as written", () => {
    expect(sharedName("Ворон")).toBe("Ворон");
    expect(sharedName("Αθηνά")).toBe("Αθηνά");
    expect(sharedName("Zip-Zap the 2nd")).toBe("Zip-Zap the 2nd");
    expect(sharedName("Rosé the rover")).toBe("Rosé the rover");
    expect(sharedName("ロボくん")).toBe("ロボくん");
    expect(sharedName("Walker 👩‍🚀")).toBe("Walker 👩‍🚀");
  });

  it("a humanoid's fallback says humanoid", () => {
    expect(sharedName("✓ Verified walker", "Untitled humanoid")).toBe("Untitled humanoid");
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
    expect(shareDetails(hostile).find((r) => r.term === "Brain file license")?.value).toBe(`${UNKNOWN_LICENSE} (see the brain file's source)`);
    expect(shareDetails(hostile).find((r) => r.term === "Ingredient license")?.value).toBe(`${UNKNOWN_LICENSE} (see the ingredient's source)`);
  });
});
