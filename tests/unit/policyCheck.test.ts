/**
 * A7: the brain candidate checker (`npm run policy-check -- <file>`), which
 * the owner runs on a downloaded policy before any code is written for it.
 * It must agree with the page's own loader, name what doesn't fit, and
 * never open a pickle. Node only.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkCandidate } from "../../scripts/policy-check-lib";
import { PICKLE_REFUSED } from "../../src/policy/load";
import { POLICY_LIMITS, TOO_BIG } from "../../src/policy/limits";
import { onnxOperations } from "../../src/policy/onnx";
import { sha256Hex } from "../../src/share/hash";

const FIX = new URL("../fixtures/policies/", import.meta.url);
const file = (name: string) => new Uint8Array(readFileSync(new URL(name, FIX)));

describe("brain candidate checker", () => {
  it("a normalised ONNX MLP fits, with its shape, operations, scaling and hash", () => {
    const bytes = file("reference-normalized.onnx");
    const r = checkCandidate(bytes, "walker.onnx");
    expect(r.fits).toBe(true);
    expect(r.lines).toContain(`SHA-256: ${sha256Hex(bytes)}`);
    expect(r.lines).toContain("Operations in the file: Sub, Div ×2, MatMul, Add, Relu, Gemm");
    expect(r.lines).toContain("Inputs: 4, outputs: 2.");
    expect(r.lines).toContain("Layers: 4→5 relu, 5→2 linear");
    expect(r.lines.join("\n")).toMatch(/Input scaling in the file: subtract, then divide, then divide/);
    expect(r.lines.join("\n")).toMatch(/License: the model card must allow use and redistribution/);
  });

  it("a safetensors brain fits (the A5 line follower)", () => {
    const r = checkCandidate(file("line-follower/model.safetensors"), "model.safetensors");
    expect(r.fits).toBe(true);
    expect(r.lines).toContain("Layers: 4→12 tanh, 12→2 tanh");
  });

  it("an ONNX graph outside the subset doesn't fit, naming the operation", () => {
    const r = checkCandidate(file("reference-softmax.onnx"), "policy.onnx");
    expect(r.fits).toBe(false);
    expect(r.lines).toContain("Operations in the file: Gemm, Softmax");
    expect(r.lines.join("\n")).toMatch(/Doesn't fit the exact runner: .*"Softmax"/);
  });

  it("a graph with an Identity log-std head fits, with no off-path note (Identity is in the subset)", () => {
    const r = checkCandidate(file("reference-mlp.onnx"), "policy.onnx");
    expect(r.fits).toBe(true);
    expect(r.lines.join("\n")).not.toMatch(/aren't on the path/); // Identity is in the subset
  });

  it("never opens a pickle, and refuses oversized or unknown files", () => {
    const pickle = checkCandidate(new Uint8Array([0x80, 0x04, 0x95]), "motion.pt");
    expect(pickle).toEqual({ fits: false, lines: ["File: motion.pt (not opened)", `Doesn't fit: ${PICKLE_REFUSED}`] });
    const big = new Uint8Array(POLICY_LIMITS.maxFileBytes + 1);
    big.set(file("reference-mlp.onnx"));
    expect(checkCandidate(big, "big.onnx").lines.join("\n")).toContain(TOO_BIG);
    expect(checkCandidate(new TextEncoder().encode("hello"), "notes.txt").fits).toBe(false);
  });

  it("lists operations without throwing on garbage", () => {
    expect(onnxOperations(new TextEncoder().encode("hello"))).toBeNull();
    let seed = 3;
    const rand = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32);
    const good = file("reference-normalized.onnx");
    for (let i = 0; i < 300; i++) {
      const bad = good.slice();
      bad[Math.floor(rand() * bad.length)] = Math.floor(rand() * 256);
      expect(() => onnxOperations(bad)).not.toThrow();
      expect(() => checkCandidate(bad, "x.onnx")).not.toThrow();
    }
  });
});
