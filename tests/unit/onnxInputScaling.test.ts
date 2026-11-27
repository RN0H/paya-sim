/**
 * A7: ONNX brains whose graph starts with an exported input normaliser,
 * `(obs - mean) / std` as `Sub` / `Div` by constants (critic #75, the
 * candidate humanoid policies carry one). They run as the network's fixed
 * input steps (`Mlp.input`), one float64 operation per number per step, in
 * the file's order, so the result is the same on every device. Anything
 * else that looks like scaling is refused with a plain reason. Node only.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadPolicyWeights } from "../../src/policy/load";
import { checkMlp, forward, MAX_INPUT_STEPS, parameterCount, type Mlp } from "../../src/policy/mlp";
import { readOnnx, writeOnnx } from "../../src/policy/onnx";
import { writeSafetensors } from "../../src/policy/safetensors";
import { bindPolicy } from "../../src/policy/io";
import { ProtoWriter } from "../../src/policy/protobuf";
import { loadEngine, Sim } from "../../src/physics/engine";
import { envScene } from "../../src/envs";
import { LINE_TRACK } from "../../src/envs/line";
import { templateSpec } from "../../src/robot/templates";
import { FIXTURE_IO } from "../policy/fixture";
import { fixtureMlp, GOLDEN_INPUTS } from "../policy/fixture";

const FIX = new URL("../fixtures/policies/", import.meta.url);
const file = (name: string) => new Uint8Array(readFileSync(new URL(name, FIX)));

function load(bytes: Uint8Array): Mlp {
  const r = readOnnx(bytes);
  if (!r.ok) throw new Error(r.error);
  return r.mlp;
}

/** The fixture network with input steps in front of it. */
function scaled(steps: Mlp["input"]): Mlp {
  const mlp = fixtureMlp();
  if (steps) mlp.input = steps;
  return mlp;
}
const width = fixtureMlp().layers[0]!.inSize;
const vec = (f: (i: number) => number) => Float64Array.from({ length: width }, (_, i) => f(i));

/** A tiny ONNX graph: nodes as [op, inputs, output], float32 constants, the observation "obs" declared [1, obsWidth]. */
function graph(nodes: [string, string[], string][], consts: Record<string, { dims: number[]; data: number[] }>, obsWidth: number, out: string): Uint8Array {
  const g = new ProtoWriter().string(2, "g");
  for (const [op, ins, o] of nodes) {
    const n = new ProtoWriter();
    for (const i of ins) n.string(1, i);
    g.message(1, n.string(2, o).string(4, op));
  }
  for (const [name, { dims, data }] of Object.entries(consts)) {
    const raw = new Uint8Array(4 * data.length);
    data.forEach((x, i) => new DataView(raw.buffer).setFloat32(4 * i, x, true));
    const t = new ProtoWriter();
    for (const d of dims) t.int(1, d);
    g.message(5, t.int(2, 1).string(8, name).bytes(9, raw));
  }
  const info = (name: string, width: number) => {
    const shape = new ProtoWriter().message(1, new ProtoWriter().int(1, 1)).message(1, new ProtoWriter().int(1, width));
    return new ProtoWriter().string(1, name).message(2, new ProtoWriter().message(1, new ProtoWriter().int(1, 1).message(2, shape)));
  };
  g.message(11, info("obs", obsWidth)).message(12, info(out, 1));
  return new ProtoWriter().int(1, 8).message(7, g).message(8, new ProtoWriter().string(1, "").int(2, 13)).finish();
}
const W = { dims: [2, 1], data: [0.5, -0.25] }; // MatMul weight: 2 inputs -> 1 output
const C2 = { dims: [2], data: [1, 2] };

describe("ONNX input scaling (Sub / Div before the first layer)", () => {
  it("reads a normaliser made by the official onnx package and agrees with ONNX Runtime", () => {
    const mlp = load(file("reference-normalized.onnx"));
    expect(mlp.input?.map((s) => s.op)).toEqual(["sub", "div", "div"]);
    // The scalar Div (by 2) is spread over every input.
    expect(Array.from(mlp.input![2]!.value)).toEqual([2, 2, 2, 2]);
    expect(mlp.layers.map((l) => [l.inSize, l.outSize, l.activation])).toEqual([[4, 5, "relu"], [5, 2, "linear"]]);
    const ref = JSON.parse(readFileSync(new URL("reference-normalized.ort.json", FIX), "utf8")) as { inputs: number[][]; outputs: number[][] };
    ref.inputs.forEach((x, i) => {
      const y = forward(mlp, x);
      // ONNX Runtime computes in float32; we compute in float64.
      ref.outputs[i]!.forEach((v, k) => expect(Math.abs(y[k]! - v), `input ${i}, output ${k}`).toBeLessThan(1e-5));
    });
  });

  it("runs the steps exactly: x - c, then x / c, in the file's order, before the layers", () => {
    const mlp = load(file("reference-normalized.onnx"));
    const plain: Mlp = { layers: mlp.layers };
    for (const x of [[0.3, -1.7, 2.25, 9], [0, 0, 0, 0], [-1e6, 1e-9, 3, -0.5]]) {
      const by = Float64Array.from(x);
      for (const s of mlp.input!) for (let i = 0; i < by.length; i++) by[i] = s.op === "sub" ? by[i]! - s.value[i]! : by[i]! / s.value[i]!;
      expect(Array.from(forward(mlp, x))).toEqual(Array.from(forward(plain, by)));
    }
    // Same bytes in, same bits out, every time.
    expect(Array.from(forward(load(file("reference-normalized.onnx")), [1, 2, 3, 4]))).toEqual(Array.from(forward(mlp, [1, 2, 3, 4])));
  });

  it("round-trips through our ONNX writer, and counts the scaling numbers as parameters", () => {
    const mlp = scaled([
      { op: "sub", value: vec((i) => i / 8 - 0.25) },
      { op: "div", value: vec((i) => 0.5 + i / 4) },
    ]);
    const back = load(writeOnnx(mlp, (i) => (i % 2 ? "gemm" : "matmul")));
    expect(back.input?.map((s) => [s.op, Array.from(s.value)])).toEqual(mlp.input!.map((s) => [s.op, Array.from(s.value)]));
    for (const x of GOLDEN_INPUTS) expect(Array.from(forward(back, x))).toEqual(Array.from(forward(mlp, x)));
    expect(parameterCount(mlp)).toBe(parameterCount(fixtureMlp()) + 2 * width);
    // A network without steps reads back without any (the A4 fixtures are unchanged).
    expect(load(file("fixture.onnx")).input).toBeUndefined();
    expect(loadPolicyWeights(file("fixture.safetensors"), "safetensors")).toMatchObject({ ok: true, mlp: { layers: expect.any(Array) } });
  });

  it("refuses a Sub or Div after the first layer, naming the rule", () => {
    const r = readOnnx(file("reference-sub-midway.onnx"));
    expect(r).toEqual({ ok: false, error: expect.stringMatching(/scales its input in a way we can't run exactly. Before its first layer we can subtract or divide by fixed numbers/) });
  });

  it("refuses scaling it can't run exactly: division by zero, wrong length, too many steps, not finite", () => {
    const zero = readOnnx(writeOnnx(scaled([{ op: "div", value: vec((i) => (i === 1 ? 0 : 1)) }])));
    expect(zero).toEqual({ ok: false, error: expect.stringMatching(/division by zero/) });
    const nan = readOnnx(writeOnnx(scaled([{ op: "sub", value: vec((i) => (i === 0 ? Number.NaN : 1)) }])));
    expect(nan).toEqual({ ok: false, error: expect.stringMatching(/unusable numbers/) });
    const short = readOnnx(writeOnnx(scaled([{ op: "sub", value: new Float64Array(width - 1) }])));
    expect(short).toEqual({ ok: false, error: expect.stringMatching(/scales its input in a way/) });
    const many = readOnnx(writeOnnx(scaled(Array.from({ length: MAX_INPUT_STEPS + 1 }, () => ({ op: "div" as const, value: vec(() => 2) })))));
    expect(many).toEqual({ ok: false, error: expect.stringMatching(/scales its input in a way/) });
    // The same rules hold for a network built in code.
    expect(checkMlp(scaled([{ op: "div", value: vec(() => 0) }]))).toEqual([expect.stringMatching(/division by zero/)]);
    expect(checkMlp(scaled([{ op: "sub", value: new Float64Array(1) }]))).toEqual([expect.stringMatching(/doesn't match its inputs/)]);
  });

  it("only scales by constants: a Sub whose second operand isn't a stored number is refused", () => {
    const mlp = scaled([{ op: "sub", value: vec(() => 1) }]);
    const bytes = writeOnnx(mlp);
    const text = new TextDecoder("latin1").decode(bytes);
    // Find the Sub node's second input ("c0" as field 1) and point it at the observation.
    const sub = text.indexOf("\n\u0003obs\n\u0002c0");
    expect(sub).toBeGreaterThanOrEqual(0);
    const edited = bytes.slice();
    const i = sub + "\n\u0003obs\n\u0002".length;
    edited[i] = "o".charCodeAt(0);
    edited[i + 1] = "b".charCodeAt(0);
    // "ob" is a second live value, not a stored constant (same length, so the protobuf stays valid).
    expect(readOnnx(edited)).toEqual({ ok: false, error: expect.stringMatching(/isn't a simple layered network/) });
  });

  it("refuses every other placement or shape of Sub / Div", () => {
    const cases: [string, Uint8Array][] = [
      ["c - x (constant first)", graph([["Sub", ["c", "obs"], "a"], ["MatMul", ["a", "W"], "y"]], { c: C2, W }, 2, "y")],
      ["c / x (constant first)", graph([["Div", ["c", "obs"], "a"], ["MatMul", ["a", "W"], "y"]], { c: C2, W }, 2, "y")],
      ["a [2, n] constant", graph([["Sub", ["obs", "c"], "a"], ["MatMul", ["a", "W"], "y"]], { c: { dims: [2, 2], data: [1, 2, 3, 4] }, W }, 2, "y")],
      ["between MatMul and Add", graph([["MatMul", ["obs", "W"], "a"], ["Sub", ["a", "c"], "b"], ["Add", ["b", "bias"], "y"]], { W, c: { dims: [1], data: [1] }, bias: { dims: [1], data: [0] } }, 2, "y")],
      ["after an activation", graph([["MatMul", ["obs", "W"], "a"], ["Relu", ["a"], "b"], ["Div", ["b", "c"], "y"]], { W, c: { dims: [1], data: [2] } }, 2, "y")],
      ["a narrower declared observation, widened by broadcasting", graph([["Sub", ["obs", "c"], "a"], ["MatMul", ["a", "W"], "y"]], { c: C2, W }, 1, "y")],
    ];
    for (const [what, bytes] of cases) expect(readOnnx(bytes), what).toEqual({ ok: false, error: expect.stringMatching(/scales its input in a way we can't run exactly/) });
    // The same graph with the right declared width is fine.
    const ok = readOnnx(graph([["Sub", ["obs", "c"], "a"], ["MatMul", ["a", "W"], "y"]], { c: C2, W }, 2, "y"));
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(Array.from(forward(ok.mlp, [3, 4]))).toEqual([(3 - 1) * 0.5 + (4 - 2) * -0.25]);
  });

  it("a brain that scales inside its file can't be scaled again by its contract", async () => {
    const mj = await loadEngine();
    const built = envScene(LINE_TRACK, templateSpec("sensor-bot"));
    if (!built.ok) throw new Error(built.errors.join(" "));
    const sim = new Sim(mj, built.xml);
    try {
      const mlp = scaled([{ op: "div", value: vec(() => 2) }]);
      const twice = bindPolicy(sim, { ...FIXTURE_IO, normalization: { mean: Array(width).fill(0), std: Array(width).fill(1) } }, mlp);
      expect(twice).toEqual({ ok: false, errors: [expect.stringMatching(/already scales its inputs.*remove "normalization"/)] });
      expect(bindPolicy(sim, (({ normalization: _n, ...rest }) => rest)(FIXTURE_IO), mlp).ok).toBe(true);
    } finally {
      sim.dispose();
    }
  });

  it("safetensors brains keep their normalisation in the contract, not in the file", () => {
    expect(() => writeSafetensors(scaled([{ op: "sub", value: vec(() => 1) }]))).toThrow(/io contract/);
  });

  it("never throws on truncated or corrupted normaliser files (fuzz)", () => {
    let seed = 7;
    const rand = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32);
    const good = file("reference-normalized.onnx");
    for (let n = 0; n < good.length; n += 5) expect(() => loadPolicyWeights(good.subarray(0, n), "onnx")).not.toThrow();
    for (let i = 0; i < 400; i++) {
      const bad = good.slice();
      for (let k = 0; k < 1 + Math.floor(rand() * 4); k++) bad[Math.floor(rand() * bad.length)] = Math.floor(rand() * 256);
      const r = loadPolicyWeights(bad, "onnx");
      if (r.ok) {
        expect(checkMlp(r.mlp)).toEqual([]);
        expect(forward(r.mlp, [0.1, 0.2, 0.3, 0.4]).length).toBe(r.mlp.layers[r.mlp.layers.length - 1]!.outSize);
      }
    }
  });
});
