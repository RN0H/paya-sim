/**
 * #64 (critic): after "Verified on this device" every place agrees and the
 * verified number stays on screen. Pure wording: the bar's verdict line,
 * the hint's words for a shared brain, and the Details row for the claim.
 */
import { describe, expect, it } from "vitest";
import { sharedBrainCheckWords, sharedRunToast, shareDetails, verdictLine } from "../../src/share/details";
import { claimScorePhrase } from "../../src/policy/score";
import { hashRobotSpec, sha256Hex } from "../../src/share/hash";
import type { ShareState } from "../../src/share/link";
import { templateSpec } from "../../src/robot/templates";
import type { VerifyOutcome } from "../../src/share/version";

const recipe = (env = "line", score = 12.2632): ShareState => ({
  v: 2,
  robot: templateSpec("sensor-bot"),
  env,
  policy: {
    weights: { sha256: sha256Hex("w"), url: "https://huggingface.co/p/l/resolve/0123456789abcdef0123456789abcdef01234567/model.safetensors", format: "safetensors" },
    robot: hashRobotSpec(templateSpec("sensor-bot")),
    io: { observation: [{ source: "sensor:line_left", size: 1 }], action: { actuators: ["left", "right"], scale: [1, 1] }, controlHz: 50 },
    license: "MIT",
    deterministic: true,
  },
  result: { score, traceHash: sha256Hex("t"), seeds: [0, 1, 2, 3, 4, 5, 6, 7], engine: { mujoco: "3.17.0", runner: "paya-mlp/1" } },
});

const verified: VerifyOutcome = { kind: "verified", message: "Verified on this device: it did exactly what was claimed." };
const different: VerifyOutcome = { kind: "couldnt-verify", reason: "different-result", message: "Couldn't verify on this device: it ran differently from what was claimed." };
const unfinished: VerifyOutcome = { kind: "didnt-finish", message: "Didn't finish on this device, so the result wasn't checked." };

describe("the verdict line keeps what was verified (#64)", () => {
  it("a verified check says the number it verified, in one sentence", () => {
    expect(verdictLine(recipe(), verified)).toBe("Verified on this device: average lap time 12.26 s over 8 runs, exactly as claimed.");
  });

  it("names the walkway's score in its own words", () => {
    expect(verdictLine(recipe("walk", 7.5), verified)).toBe(
      "Verified on this device: average time to the finish line 7.50 s over 8 runs, exactly as claimed.",
    );
  });

  it("any other outcome is its plain message, never with a number that reads as verified", () => {
    expect(verdictLine(recipe(), different)).toBe(different.message);
    expect(verdictLine(recipe(), unfinished)).toBe(unfinished.message);
    for (const o of [different, unfinished]) expect(verdictLine(recipe(), o)).not.toMatch(/12\.26|Verified/);
  });

  it("a recipe without a claim falls back to the outcome's message", () => {
    const s = recipe();
    delete s.result;
    expect(verdictLine(s, verified)).toBe(verified.message);
  });

  it("the score phrase reads inside a sentence, with a neutral fallback for worlds without a score", () => {
    expect(claimScorePhrase("line", 12.2632, 1)).toBe("average lap time 12.26 s over 1 run");
    expect(claimScorePhrase("maze", 3, 2)).toBe("a score of 3.00 over 2 runs");
    expect(claimScorePhrase(undefined, Number.NaN, 2)).toBe("a score of NaN over 2 runs");
  });
});

describe("the hint agrees with the check (#64)", () => {
  it("says not checked yet until a check finishes, then what it found", () => {
    expect(sharedBrainCheckWords(null)).toBe(" (not checked on this device yet)");
    expect(sharedBrainCheckWords("didnt-finish")).toBe(" (not checked on this device yet)");
    expect(sharedBrainCheckWords("verified")).toBe(" · verified on this device");
    expect(sharedBrainCheckWords("couldnt-verify")).toBe(" (couldn't verify it on this device)");
  });
});

describe("the toast when the shared brain starts driving agrees too (#64)", () => {
  it("is unchanged before a check (or after one that didn't finish)", () => {
    for (const v of [null, "didnt-finish"] as const) {
      expect(sharedRunToast(false, v)).toBe("Its brain is driving. This is the shared run; it hasn't been checked on this device yet.");
      expect(sharedRunToast(true, v)).toBe(
        "Its brain is driving. Steer it with the arrows; left alone, this is the shared run. It hasn't been checked on this device yet.",
      );
    }
  });

  it("says what the check found once it has", () => {
    expect(sharedRunToast(false, "verified")).toBe("Its brain is driving. This is the shared run. It was verified on this device.");
    expect(sharedRunToast(true, "verified")).toBe(
      "Its brain is driving. Steer it with the arrows; left alone, this is the shared run. It was verified on this device.",
    );
    expect(sharedRunToast(false, "couldnt-verify")).toBe("Its brain is driving. This is the shared run. It couldn't be verified on this device.");
    for (const v of ["verified", "couldnt-verify"] as const) for (const st of [true, false]) expect(sharedRunToast(st, v)).not.toMatch(/hasn't been checked/);
  });
});

describe("Details after a check (#64)", () => {
  const claimed = (s: ShareState, checked?: boolean) => shareDetails(s, checked).find((r) => r.term === "Claimed score")!;

  it("before a check the claimed score says it isn't checked yet (unchanged)", () => {
    expect(claimed(recipe()).value).toBe("Average lap time: 12.26 s over 8 runs (not checked on this device yet)");
  });

  it("after a check it no longer says 'not checked'; it points at what this device found", () => {
    const row = claimed(recipe(), true);
    expect(row.value).toBe("Average lap time: 12.26 s over 8 runs; what this device found is under “Checked on this device”");
    expect(row.value).not.toMatch(/not checked/);
    // Still the sharer's row: a check never moves the link's words into the device's group.
    expect(row.group).toBe("sharer");
    expect(shareDetails(recipe(), true).every((r) => r.group === "sharer")).toBe(true);
  });

  it("the other rows don't change after a check", () => {
    const before = shareDetails(recipe()).filter((r) => r.term !== "Claimed score");
    const after = shareDetails(recipe(), true).filter((r) => r.term !== "Claimed score");
    expect(after).toEqual(before);
  });
});
