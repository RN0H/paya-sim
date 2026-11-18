/**
 * A4: the deterministic policy runner. Fixed activations match Math.*
 * within their documented error and reproduce golden bit patterns; the
 * safetensors and ONNX versions of the fixture policy load to the same
 * network and give identical (golden) outputs; ONNX files written by the
 * official `onnx` package load and agree with ONNX Runtime; pickles,
 * oversized files and non-MLP graphs are refused with a message; a full
 * rollout gives the golden trace hash. Node only.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { LINE_TRACK } from "../../src/envs/line";
import { loadEngine, Sim, type Mujoco } from "../../src/physics/engine";
import { PolicyDriver, stepsPerPolicyTick, TraceHasher, BAD_OUTPUT } from "../../src/policy/driver";
import { fexp, fexpm1, felu, fsigmoid, ftanh, halfToNumber } from "../../src/policy/fmath";
import { bindPolicy } from "../../src/policy/io";
import { POLICY_LIMITS, TOO_BIG, TOO_MANY_LAYERS, TOO_MANY_PARAMETERS, TOO_WIDE } from "../../src/policy/limits";
import { loadPolicyWeights, NOT_A_POLICY, PICKLE_REFUSED } from "../../src/policy/load";
import { forward, parameterCount, type Mlp } from "../../src/policy/mlp";
import { readOnnx, writeOnnx } from "../../src/policy/onnx";
import { isSeed, rollout, seedPose } from "../../src/policy/rollout";
import { MLP_METADATA_KEY, readSafetensors, writeSafetensors } from "../../src/policy/safetensors";
import { envScene } from "../../src/envs";
import { SUMO } from "../../src/envs/sumo";
import { ROBOT_BODY } from "../../src/robot/compile";
import { templateSpec } from "../../src/robot/templates";
import type { PolicyIO } from "../../src/share/link";
import { ACTIVATION_POINTS, FIXTURE_IO, fixtureMlp, GOLDEN_INPUTS } from "../policy/fixture";
import { bits, ROLLOUT } from "../policy/golden";

const FIX = new URL("../fixtures/policies/", import.meta.url);
const file = (name: string) => new Uint8Array(readFileSync(new URL(name, FIX)));
const golden = JSON.parse(readFileSync(new URL("../policy/golden.json", import.meta.url), "utf8")) as {
  activations: Record<string, string[]>;
  outputs: string[][];
  rollouts: { seed: number; traceHash: string; steps: number; final: string[] }[];
};

function load(bytes: Uint8Array, format: "safetensors" | "onnx", name = ""): Mlp {
  const r = loadPolicyWeights(bytes, format, name);
  if (!r.ok) throw new Error(r.error);
  return r.mlp;
}

let mj: Mujoco;
const sims: Sim[] = [];
beforeAll(async () => {
  mj = await loadEngine();
});
afterEach(() => {
  while (sims.length) sims.pop()!.dispose();
});

describe("fixed math", () => {
  /** Dense samples over [lo, hi] plus a few awkward values. */
  const samples = (lo: number, hi: number, n = 200_000) => Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / n + 1e-9 * (i % 7));

  it("matches Math.* within the documented error (fmath.ts)", () => {
    let exp = 0;
    for (const x of samples(-708, 709)) exp = Math.max(exp, Math.abs(fexp(x) - Math.exp(x)) / Math.exp(x));
    let expm1 = 0;
    let tanh = 0;
    let sig = 0;
    for (const x of [...samples(-50, 50), ...Array.from({ length: 2000 }, (_, i) => (i % 2 ? 1 : -1) * 1e-12 * i * i)]) {
      const r = Math.expm1(x);
      if (r !== 0) expm1 = Math.max(expm1, Math.abs(fexpm1(x) - r) / Math.abs(r));
      tanh = Math.max(tanh, Math.abs(ftanh(x) - Math.tanh(x)));
      sig = Math.max(sig, Math.abs(fsigmoid(x) - 1 / (1 + Math.exp(-x))));
    }
    expect(exp).toBeLessThan(4e-16);
    expect(expm1).toBeLessThan(8e-16);
    expect(tanh).toBeLessThan(3e-16);
    expect(sig).toBeLessThan(3e-16);
  });

  it("handles the edges: overflow, underflow, NaN, saturation, signs", () => {
    expect(fexp(710)).toBe(Infinity);
    expect(fexp(-746)).toBe(0);
    expect(fexp(0)).toBe(1);
    expect(fexp(-745)).toBeGreaterThan(0); // subnormal, not flushed
    for (const f of [fexp, fexpm1, ftanh, fsigmoid, felu]) expect(f(NaN)).toBeNaN();
    expect(ftanh(1e6)).toBe(1);
    expect(ftanh(-1e6)).toBe(-1);
    expect(fexpm1(-1000)).toBe(-1);
    expect(fsigmoid(-1000)).toBe(0);
    expect(fsigmoid(1000)).toBe(1);
    for (const x of ACTIVATION_POINTS) expect(ftanh(-x)).toBe(-ftanh(x) || 0);
    expect(felu(2)).toBe(2);
    expect(felu(-1, 0.5)).toBe(0.5 * fexpm1(-1));
  });

  it("reproduces the golden bit patterns exactly", () => {
    const fns: Record<string, (x: number) => number> = { exp: fexp, expm1: fexpm1, tanh: ftanh, sigmoid: fsigmoid, elu: (x) => felu(x) };
    for (const [name, fn] of Object.entries(fns)) {
      expect(ACTIVATION_POINTS.map((x) => bits(fn(x))), name).toEqual(golden.activations[name]);
    }
  });

  it("converts float16 exactly", () => {
    expect(halfToNumber(0x3c00)).toBe(1);
    expect(halfToNumber(0xc000)).toBe(-2);
    expect(halfToNumber(0x7bff)).toBe(65504);
    expect(halfToNumber(0x0001)).toBe(2 ** -24);
    expect(halfToNumber(0x7c00)).toBe(Infinity);
    expect(halfToNumber(0x7e00)).toBeNaN();
  });

  it("no transcendental or approximate Math.* in the runner (they can differ between browsers)", () => {
    const dir = new URL("../../src/policy/", import.meta.url);
    for (const name of readdirSync(dir)) {
      const src = readFileSync(join(dir.pathname, name), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(src, name).not.toMatch(/Math\.(exp|expm1|log|log1p|log2|log10|pow|sqrt|cbrt|hypot|sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|asinh|acosh|atanh|random|fround)\b/);
      expect(src, `${name} uses ** (Math.pow)`).not.toMatch(/\*\*/);
    }
  });

  it("nothing in the runner uses WebGPU or ONNX Runtime (ground rule 7: iPhones run it on plain WASM/JS)", () => {
    const dir = new URL("../../src/policy/", import.meta.url);
    for (const name of readdirSync(dir)) {
      const src = readFileSync(join(dir.pathname, name), "utf8");
      expect(src, name).not.toMatch(/navigator\.gpu|webgpu|onnxruntime|\bort\b/i);
    }
  });
});

describe("loading weights", () => {
  it("the safetensors and ONNX fixtures load to the same network as the fixture's definition", () => {
    const want = fixtureMlp();
    for (const mlp of [load(file("fixture.safetensors"), "safetensors"), load(file("fixture.onnx"), "onnx")]) {
      expect(mlp.layers.map((l) => [l.inSize, l.outSize, l.activation])).toEqual(want.layers.map((l) => [l.inSize, l.outSize, l.activation]));
      mlp.layers.forEach((l, i) => {
        expect(Array.from(l.weight)).toEqual(Array.from(want.layers[i]!.weight));
        expect(Array.from(l.bias)).toEqual(Array.from(want.layers[i]!.bias));
      });
    }
  });

  it("both loaders give identical outputs, matching the golden vectors bit for bit", () => {
    const st = load(file("fixture.safetensors"), "safetensors");
    const ox = load(file("fixture.onnx"), "onnx");
    GOLDEN_INPUTS.forEach((x, i) => {
      const a = Array.from(forward(st, x), bits);
      expect(a).toEqual(Array.from(forward(ox, x), bits));
      expect(a, `input ${i}`).toEqual(golden.outputs[i]);
    });
  });

  it("reads an ONNX file made by the official onnx package and agrees with ONNX Runtime", () => {
    const mlp = load(file("reference-mlp.onnx"), "onnx");
    expect(mlp.layers.map((l) => l.activation)).toEqual(["elu", "tanh", "linear"]);
    expect(mlp.layers[0]!.alpha).toBe(0.5);
    expect(mlp.layers.map((l) => [l.inSize, l.outSize])).toEqual([[4, 8], [8, 6], [6, 3]]);
    const ref = JSON.parse(readFileSync(new URL("reference-mlp.ort.json", FIX), "utf8")) as { inputs: number[][]; outputs: number[][] };
    ref.inputs.forEach((x, i) => {
      const y = forward(mlp, x);
      // ONNX Runtime computes in float32; we compute in float64.
      ref.outputs[i]!.forEach((v, k) => expect(Math.abs(y[k]! - v)).toBeLessThan(1e-5));
    });
  });

  it("refuses graphs that aren't a plain MLP, naming the operation", () => {
    const r = readOnnx(file("reference-softmax.onnx"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/"Softmax".*We run: Gemm, MatMul/);
  });

  it("round-trips through both writers, every activation and ELU alpha", () => {
    const mlp = fixtureMlp();
    mlp.layers[1]!.alpha = 0.25;
    const st = readSafetensors(writeSafetensors(mlp));
    const ox = readOnnx(writeOnnx(mlp, (i) => (i % 2 ? "gemm" : "matmul")));
    for (const r of [st, ox]) {
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.mlp.layers[1]!.alpha).toBe(0.25);
        expect(Array.from(forward(r.mlp, GOLDEN_INPUTS[1]!))).toEqual(Array.from(forward(mlp, GOLDEN_INPUTS[1]!)));
      }
    }
  });

  /** A safetensors file with its JSON header text edited (the data is kept byte for byte). */
  function editHeader(bytes: Uint8Array, edit: (header: string) => string): Uint8Array {
    const len = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
    const head = new TextEncoder().encode(edit(new TextDecoder().decode(bytes.subarray(8, 8 + len))));
    const out = new Uint8Array(8 + head.length + bytes.length - 8 - len);
    new DataView(out.buffer).setUint32(0, head.length, true);
    out.set(head, 8);
    out.set(bytes.subarray(8 + len), 8 + head.length);
    return out;
  }

  it("a safetensors file without the layer layout is refused instead of guessed", () => {
    const broken = editHeader(writeSafetensors(fixtureMlp()), (h) => h.replace(MLP_METADATA_KEY, "paya.xxx"));
    expect(readSafetensors(editHeader(writeSafetensors(fixtureMlp()), (h) => h)).ok).toBe(true);
    const r = readSafetensors(broken);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/doesn't say how its layers connect/);
  });

  it("an unknown activation is refused by name", () => {
    const r = readSafetensors(editHeader(writeSafetensors(fixtureMlp()), (h) => h.replace('\\"tanh\\"', '\\"gelu\\"')));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/"gelu".*Supported: linear, relu, tanh, elu, sigmoid/);
  });

  it("refuses pickles by name and by content, with a plain message", () => {
    const st = file("fixture.safetensors");
    for (const name of ["policy.pt", "model.pth", "agent.pkl", "https://huggingface.co/x/y/resolve/abc/pytorch_model.bin?download=1"]) {
      expect(loadPolicyWeights(st, "safetensors", name)).toEqual({ ok: false, error: PICKLE_REFUSED });
    }
    const hex = (h: string) => Uint8Array.from(h.match(/../g)!.map((b) => parseInt(b, 16)));
    const pickle4 = hex("80049514000000000000007d948c0161945d94473ff000000000000061732e");
    const pickle0 = hex("286470300a56610a70310a49310a732e");
    const torchZip = hex("504b0304140000000800");
    for (const bytes of [pickle4, pickle0, torchZip]) {
      for (const format of ["safetensors", "onnx"] as const) expect(loadPolicyWeights(bytes, format, "weights.safetensors")).toEqual({ ok: false, error: PICKLE_REFUSED });
    }
    expect(PICKLE_REFUSED).toMatch(/can run hidden code/);
  });

  it("reads F64, F16 and BF16 safetensors exactly", () => {
    // One layer, 2 inputs → 1 output: weight [1, 2] and bias [1], stored in each dtype.
    const make = (dtype: string, width: number, put: (v: DataView, at: number, x: number) => void) => {
      const vals = [1.5, -0.25, 0.125];
      const header = JSON.stringify({
        w: { dtype, shape: [1, 2], data_offsets: [0, 2 * width] },
        b: { dtype, shape: [1], data_offsets: [2 * width, 3 * width] },
        __metadata__: { [MLP_METADATA_KEY]: JSON.stringify({ layers: [{ weight: "w", bias: "b", activation: "linear" }] }) },
      });
      const head = new TextEncoder().encode(header);
      const out = new Uint8Array(8 + head.length + 3 * width);
      const v = new DataView(out.buffer);
      v.setUint32(0, head.length, true);
      out.set(head, 8);
      vals.forEach((x, i) => put(v, 8 + head.length + i * width, x));
      return out;
    };
    const files = [
      make("F64", 8, (v, at, x) => v.setFloat64(at, x, true)),
      make("F32", 4, (v, at, x) => v.setFloat32(at, x, true)),
      // float16 / bfloat16 bit patterns of 1.5, -0.25, 0.125
      make("F16", 2, (v, at, x) => v.setUint16(at, ({ 1.5: 0x3e00, "-0.25": 0xb400, 0.125: 0x3000 } as Record<string, number>)[String(x)]!, true)),
      make("BF16", 2, (v, at, x) => v.setUint16(at, ({ 1.5: 0x3fc0, "-0.25": 0xbe80, 0.125: 0x3e00 } as Record<string, number>)[String(x)]!, true)),
    ];
    for (const f of files) {
      const r = readSafetensors(f);
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(Array.from(r.mlp.layers[0]!.weight)).toEqual([1.5, -0.25]);
        expect(Array.from(r.mlp.layers[0]!.bias)).toEqual([0.125]);
      }
    }
  });

  it("refuses an oversized file before reading it", () => {
    const big = new Uint8Array(POLICY_LIMITS.maxFileBytes + 1);
    big.set(file("fixture.safetensors"));
    expect(loadPolicyWeights(big, "safetensors")).toEqual({ ok: false, error: TOO_BIG });
  });

  it("enforces layer, width and parameter limits in both formats", () => {
    const layer = (inSize: number, outSize: number) => ({ inSize, outSize, weight: new Float64Array(inSize * outSize), bias: new Float64Array(outSize), activation: "relu" as const });
    const deep: Mlp = { layers: Array.from({ length: POLICY_LIMITS.maxLayers + 1 }, () => layer(1, 1)) };
    const wide: Mlp = { layers: [layer(1, POLICY_LIMITS.maxWidth + 1)] };
    const heavy: Mlp = { layers: [layer(1000, 1000), layer(1000, 2)] };
    expect(parameterCount(heavy)).toBeGreaterThan(POLICY_LIMITS.maxParameters);
    for (const [mlp, error] of [[deep, TOO_MANY_LAYERS], [wide, TOO_WIDE], [heavy, TOO_MANY_PARAMETERS]] as const) {
      expect(readSafetensors(writeSafetensors(mlp))).toEqual({ ok: false, error });
      expect(readOnnx(writeOnnx(mlp))).toEqual({ ok: false, error });
    }
  });

  it("a format that doesn't match the recipe, or garbage, is refused", () => {
    expect(loadPolicyWeights(file("fixture.onnx"), "safetensors")).toEqual({ ok: false, error: expect.stringMatching(/ONNX file, but the recipe says it's safetensors/) });
    expect(loadPolicyWeights(new TextEncoder().encode("hello world"), "onnx")).toEqual({ ok: false, error: NOT_A_POLICY });
    expect(loadPolicyWeights(new Uint8Array(0), "onnx")).toEqual({ ok: false, error: NOT_A_POLICY });
  });

  it("never throws on truncated, corrupted or random input (fuzz)", () => {
    let seed = 99;
    const rand = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32);
    for (const [name, format] of [["fixture.safetensors", "safetensors"], ["fixture.onnx", "onnx"], ["reference-mlp.onnx", "onnx"]] as const) {
      const good = file(name);
      for (let n = 0; n < good.length; n += 7) expect(() => loadPolicyWeights(good.subarray(0, n), format)).not.toThrow();
      for (let i = 0; i < 400; i++) {
        const bad = good.slice();
        for (let k = 0; k < 1 + Math.floor(rand() * 4); k++) bad[Math.floor(rand() * bad.length)] = Math.floor(rand() * 256);
        const r = loadPolicyWeights(bad, format);
        if (r.ok) expect(r.mlp.layers.every((l) => l.weight.every(Number.isFinite))).toBe(true);
      }
    }
    for (let i = 0; i < 500; i++) {
      const bytes = Uint8Array.from({ length: Math.floor(rand() * 300) }, () => Math.floor(rand() * 256));
      if (i % 2) bytes[0] = 0x08;
      for (const format of ["safetensors", "onnx"] as const) expect(() => loadPolicyWeights(bytes, format)).not.toThrow();
    }
  });
});

describe("observation builder and action mapper", () => {
  function sensorBot(): Sim {
    const built = envScene(LINE_TRACK, templateSpec("sensor-bot"));
    if (!built.ok) throw new Error(built.errors.join(" "));
    const sim = new Sim(mj, built.xml);
    sims.push(sim);
    return sim;
  }

  it("reads sensors, joint ranges, the previous action and time, then normalises", () => {
    const sim = sensorBot();
    sim.advance(0.1);
    const io: PolicyIO = {
      observation: [
        { source: "sensor:line_left", size: 1 },
        { source: "qpos:0-2", size: 3 },
        { source: "qvel:1", size: 1 },
        { source: "prev_action", size: 2 },
        { source: "time", size: 1 },
      ],
      normalization: { mean: [0, 0, 0, 0, 0, 0.5, 0, 0], std: [1, 1, 1, 1, 1, 2, 1, 1] },
      action: { actuators: ["left", "right"], scale: [10, 20], offset: [1, 0] },
      controlHz: 50,
    };
    const mlp: Mlp = { layers: [{ inSize: 8, outSize: 2, weight: new Float64Array(16), bias: new Float64Array(2), activation: "linear" }] };
    const bound = bindPolicy(sim, io, mlp);
    expect(bound.ok).toBe(true);
    if (!bound.ok) return;
    const x = bound.binding.observe(sim, Float64Array.of(1.5, -1));
    expect(x[0]).toBe(sim.readSensor("line_left"));
    expect(Array.from(x.slice(1, 4))).toEqual([sim.data.qpos[0], sim.data.qpos[1], sim.data.qpos[2]]);
    expect(x[4]).toBe(sim.data.qvel[1]);
    expect(x[5]).toBe((1.5 - 0.5) / 2);
    expect(x[6]).toBe(-1);
    expect(x[7]).toBe(sim.time);
    expect(bound.binding.act(sim, Float64Array.of(0.5, -0.25))).toBe(true);
    expect(sim.data.ctrl[sim.actuatorId("left")]).toBe(6);
    expect(sim.data.ctrl[sim.actuatorId("right")]).toBe(-5);
    expect(bound.binding.act(sim, Float64Array.of(NaN, 0))).toBe(false);
    expect(sim.data.ctrl[sim.actuatorId("left")]).toBe(6); // nothing written
  });

  it("explains every mismatch between the contract, the robot and the network", () => {
    const sim = sensorBot();
    const mlp: Mlp = { layers: [{ inSize: 3, outSize: 3, weight: new Float64Array(9), bias: new Float64Array(3), activation: "linear" }] };
    const io: PolicyIO = {
      observation: [
        { source: "sensor:camera", size: 1 },
        { source: "sensor:distance", size: 2 },
        { source: "qpos:5-200", size: 196 },
        { source: "gravity", size: 3 },
      ],
      action: { actuators: ["left", "arm"], scale: [1], offset: [0, 0] },
      controlHz: 50,
    };
    const r = bindPolicy(sim, io, mlp);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const text = r.errors.join("\n");
    expect(text).toMatch(/no sensor called "camera"/);
    expect(text).toMatch(/"distance" gives 1 number, but the brain expects 2/);
    expect(text).toMatch(/reads joint positions 5–200 \(qpos\), but this robot only has/);
    expect(text).toMatch(/"gravity", which we don't know how to provide/);
    expect(text).toMatch(/no motor called "arm"/);
    expect(text).toMatch(/gives 3 outputs, but its contract drives 2 motors/);
    expect(text).toMatch(/output scaling doesn't match/);
  });

  it("joint numbers count from the robot, not from props in the environment (sumo's box)", () => {
    const built = envScene(SUMO, templateSpec("sensor-bot"));
    if (!built.ok) throw new Error(built.errors.join(" "));
    const sim = new Sim(mj, built.xml);
    sims.push(sim);
    expect(sim.model.nq).toBeGreaterThan(9); // the box has a free joint too
    const io: PolicyIO = { observation: [{ source: "qpos:0-2", size: 3 }, { source: "qvel:0", size: 1 }], action: { actuators: ["left", "right"], scale: [1, 1] }, controlHz: 50 };
    const mlp: Mlp = { layers: [{ inSize: 4, outSize: 2, weight: new Float64Array(8), bias: new Float64Array(2), activation: "linear" }] };
    const bound = bindPolicy(sim, io, mlp);
    if (!bound.ok) throw new Error(bound.errors.join());
    sim.advance(0.05);
    sim.mj.mj_forward(sim.model, sim.data); // xpos is from the start of the last step; bring it up to date with qpos
    const x = bound.binding.observe(sim, new Float64Array(2));
    const id = sim.bodyId(ROBOT_BODY);
    expect(Math.abs(x[0]! - sim.data.xpos[3 * id]!)).toBeLessThan(1e-9);
    expect(Math.abs(x[1]! - sim.data.xpos[3 * id + 1]!)).toBeLessThan(1e-9);
    expect(Math.abs(x[2]! - sim.data.xpos[3 * id + 2]!)).toBeLessThan(1e-9);
  });

  it("the fixture contract binds to the Sensor bot", () => {
    expect(bindPolicy(sensorBot(), FIXTURE_IO, fixtureMlp()).ok).toBe(true);
  });
});

describe("policy driver", () => {
  it("steps the policy at its control rate, holding the command in between", () => {
    expect(stepsPerPolicyTick(50, 0.002)).toBe(10);
    expect(stepsPerPolicyTick(30, 0.002)).toBe(17);
    expect(stepsPerPolicyTick(5000, 0.002)).toBe(1);
    const built = envScene(LINE_TRACK, templateSpec("sensor-bot"));
    if (!built.ok) throw new Error();
    const sim = new Sim(mj, built.xml);
    sims.push(sim);
    const mlp = fixtureMlp();
    const bound = bindPolicy(sim, FIXTURE_IO, mlp);
    if (!bound.ok) throw new Error(bound.errors.join());
    const driver = new PolicyDriver(sim, mlp, bound.binding, 50);
    for (let i = 0; i < 100; i++) {
      expect(driver.beforeStep()).toBe(true);
      sim.step();
    }
    expect(driver.ticks).toBe(10);
    expect(driver.state).toBe("running");
    const out = driver.lastOutput;
    expect(sim.data.ctrl[0]).toBe(out[0]! * 12 + 6);
  });

  it("stops with a plain message (and zeroes the motors) when the network outputs NaN or infinity", () => {
    const built = envScene(LINE_TRACK, templateSpec("sensor-bot"));
    if (!built.ok) throw new Error();
    const sim = new Sim(mj, built.xml);
    sims.push(sim);
    const mlp: Mlp = { layers: [{ inSize: 1, outSize: 2, weight: Float64Array.of(1e300, 1), bias: new Float64Array(2), activation: "linear" }] };
    const io: PolicyIO = { observation: [{ source: "qpos:2", size: 1 }], normalization: { mean: [0], std: [1e-300] }, action: { actuators: ["left", "right"], scale: [1, 1] }, controlHz: 50 };
    const bound = bindPolicy(sim, io, mlp);
    if (!bound.ok) throw new Error(bound.errors.join());
    const driver = new PolicyDriver(sim, mlp, bound.binding, 50);
    sim.data.ctrl[0] = 3;
    driver.beforeStep();
    expect(driver.state).toBe("failed");
    expect(driver.error).toBe(BAD_OUTPUT);
    expect(Array.from(sim.data.ctrl)).toEqual([0, 0]);
  });
});

describe("rollout and trace hash", () => {
  const run = (mlp: Mlp, seed: number) => {
    const r = rollout(mj, { spec: templateSpec(ROLLOUT.template), env: LINE_TRACK, mlp, io: FIXTURE_IO, seed, seconds: ROLLOUT.seconds, stopWhenDone: false });
    if (!r.ok) throw new Error(r.errors.join(" "));
    return r.result;
  };

  it("gives the golden trace hash for every seed, from both file formats, with zero instability", () => {
    const st = load(file("fixture.safetensors"), "safetensors");
    const ox = load(file("fixture.onnx"), "onnx");
    for (const g of golden.rollouts) {
      const a = run(st, g.seed);
      const b = run(ox, g.seed);
      expect(a.instabilities).toBe(0);
      expect(a.error).toBeNull();
      expect(a.steps).toBe(g.steps);
      expect(a.traceHash, `seed ${g.seed}`).toBe(g.traceHash);
      expect(b.traceHash).toBe(g.traceHash);
      expect(a.final.map(bits)).toEqual(g.final);
    }
  });

  it("the robot actually moves, and different seeds start (and end) differently", () => {
    const mlp = fixtureMlp();
    const [a, b] = [run(mlp, 0), run(mlp, 1)];
    const start = LINE_TRACK.start;
    expect(Math.hypot(a.final[0] - start.x, a.final[1] - start.y)).toBeGreaterThan(0.2);
    expect(a.traceHash).not.toBe(b.traceHash);
  });

  it("seed poses are deterministic, small, and seed 0 is the start itself", () => {
    const start = LINE_TRACK.start;
    expect(seedPose(start, 0)).toEqual(start);
    expect(seedPose(start, 7)).toEqual(seedPose(start, 7));
    for (let s = 1; s < 200; s++) {
      const p = seedPose(start, s);
      expect(Math.abs(p.x - start.x)).toBeLessThanOrEqual(0.01 + 1e-12);
      expect(Math.abs(p.y - start.y)).toBeLessThanOrEqual(0.01 + 1e-12);
      expect(Math.abs(p.yaw - start.yaw)).toBeLessThanOrEqual(0.05 + 1e-12);
    }
    expect(isSeed(-1) || isSeed(1.5) || isSeed(2 ** 32)).toBe(false);
    expect(() => seedPose(start, -1)).toThrow();
  });

  it("a one-bit change anywhere in the state changes the trace hash", () => {
    const built = envScene(LINE_TRACK, templateSpec("sensor-bot"));
    if (!built.ok) throw new Error();
    const sim = new Sim(mj, built.xml);
    sims.push(sim);
    const a = new TraceHasher(sim);
    a.record(sim);
    const b = new TraceHasher(sim);
    const v = new DataView(new ArrayBuffer(8));
    v.setFloat64(0, sim.data.qvel[3]!);
    v.setBigUint64(0, v.getBigUint64(0) ^ 1n);
    sim.data.qvel[3] = v.getFloat64(0);
    b.record(sim);
    expect(a.hex()).not.toBe(b.hex());
    expect(a.steps).toBe(1);
  });

  it("a bad seed is reported, not thrown; a trace hash can be read twice but not extended", () => {
    const r = rollout(mj, { spec: templateSpec("sensor-bot"), env: LINE_TRACK, mlp: fixtureMlp(), io: FIXTURE_IO, seed: -3, seconds: 1 });
    expect(r).toEqual({ ok: false, errors: [expect.stringMatching(/isn't a seed/)] });
    const built = envScene(LINE_TRACK, templateSpec("sensor-bot"));
    if (!built.ok) throw new Error();
    const sim = new Sim(mj, built.xml);
    sims.push(sim);
    const t = new TraceHasher(sim);
    t.record(sim);
    expect(t.hex()).toBe(t.hex());
    expect(() => t.record(sim)).toThrow();
  });

  it("a contract that doesn't fit the robot is reported, not run", () => {
    const r = rollout(mj, { spec: templateSpec("hauler"), env: LINE_TRACK, mlp: fixtureMlp(), io: FIXTURE_IO, seed: 0, seconds: 1 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toMatch(/no sensor called "line_left"/);
  });
});
