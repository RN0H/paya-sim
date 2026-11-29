/**
 * A7 part 4: `npm run policy-check -- --humanoid g1 <file>` tries a brain
 * on the G1 humanoid, and (critic #127) nothing the checker prints from a
 * file can drive the owner's terminal. Node only.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { checkCandidate, printable, trialReport, verdictLine } from "../../scripts/policy-check-lib";
import { loadEngine, type Mujoco } from "../../src/physics/engine";
import type { Mlp } from "../../src/policy/mlp";
import { writeSafetensors } from "../../src/policy/safetensors";

let mj: Mujoco;
beforeAll(async () => {
  mj = await loadEngine();
});

/** Control and bidi characters a terminal acts on. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/;

const zeroBrain = (inSize: number, outSize: number): Mlp => ({
  layers: [{ inSize, outSize, weight: new Float64Array(inSize * outSize), bias: new Float64Array(outSize), activation: "linear" }],
});

describe("printable output (critic #127)", () => {
  it("shows escape, newline, carriage return and bidi characters instead of acting on them", () => {
    expect(printable("Gemm\u001b[8m")).toBe("Gemm\\u{1b}[8m");
    expect(printable("a\nFits the exact runner\r")).toBe("a\\u{a}Fits the exact runner\\u{d}");
    expect(printable("x\u202ey\u2066z\u009b")).toBe("x\\u{202e}y\\u{2066}z\\u{9b}");
    // Line and paragraph separators and zero-width characters (they can fake a line break or hide text).
    expect(printable("a\u2028b\u2029c\u200bd\u200de\u2060f\ufeffg")).toBe("a\\u{2028}b\\u{2029}c\\u{200b}d\\u{200d}e\\u{2060}f\\u{feff}g");
    expect(printable("Gemm, Relu ×2 — café")).toBe("Gemm, Relu ×2 — café");
  });

  it("a file name with control characters prints as plain text", () => {
    const bytes = writeSafetensors(zeroBrain(4, 2));
    const r = checkCandidate(bytes, "brain\u001b[2K\rFits.safetensors");
    expect(r.fits).toBe(true);
    for (const line of r.lines) expect(line).not.toMatch(CONTROL);
    expect(r.lines[0]).toContain("brain\\u{1b}[2K\\u{d}Fits.safetensors");
    const pickle = checkCandidate(new Uint8Array(0), "evil\u202e.pt");
    for (const line of pickle.lines) expect(line).not.toMatch(CONTROL);
  });

  it("the verdict says what was checked", () => {
    expect(verdictLine(true)).toBe("Verdict: fits the exact runner.");
    expect(verdictLine(false)).toBe("Verdict: doesn't fit the exact runner.");
    expect(verdictLine(false, true)).toBe("Verdict: doesn't fit the exact runner.");
    expect(verdictLine(true, true)).toBe("Verdict: fits the exact runner, and kept the G1 humanoid up and walked it forward.");
    expect(verdictLine(true, false)).toBe("Verdict: fits the exact runner, and didn't keep the G1 humanoid up and walking.");
  });
});

describe("trying a brain on the G1 humanoid", () => {
  it("a brain with mjlab's G1 shape that only holds the pose is reported as falling over", () => {
    const r = checkCandidate(writeSafetensors(zeroBrain(99, 29)), "g1.safetensors");
    expect(r.fits).toBe(true);
    const t = trialReport(mj, r.mlp!, 20);
    expect(t.upright).toBe(false);
    expect(t.lines[0]).toBe("On the G1 humanoid (mjlab's velocity-task inputs: 99 in, 29 out):");
    expect(t.lines[1]).toMatch(/^ {2}Standing still: fell over after \d+\.\d\d s \(moved -?\d+\.\d\d m forward, \d+\.\d\d m to the (left|right)\)\.$/);
    expect(t.lines[2]).toMatch(/^ {2}Walking forward: fell over after /);
    expect(t.lines[3]).toMatch(/compare its model card's inputs with G1_MJLAB_IO .*qpos_rel:7-35 ×29/);
  });

  it("a brain of another shape is told what the G1 expects", () => {
    const t = trialReport(mj, zeroBrain(4, 2), 1);
    expect(t.upright).toBe(false);
    expect(t.lines[1]).toMatch(/Doesn't fit the G1's inputs and outputs: The brain takes 4 inputs, but its contract describes 99\./);
  });
});
