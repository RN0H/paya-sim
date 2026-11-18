/**
 * Builds the A4 fixture policy files and their golden data (see
 * tests/policy/fixture.ts). Used by scripts/policy-fixtures.mjs.
 */
import { LINE_TRACK } from "../src/envs/line";
import { loadEngine } from "../src/physics/engine";
import { fexp, fexpm1, felu, fsigmoid, ftanh } from "../src/policy/fmath";
import { forward } from "../src/policy/mlp";
import { writeOnnx } from "../src/policy/onnx";
import { rollout } from "../src/policy/rollout";
import { writeSafetensors } from "../src/policy/safetensors";
import { templateSpec } from "../src/robot/templates";
import { ACTIVATION_POINTS, FIXTURE_IO, fixtureMlp, GOLDEN_INPUTS } from "../tests/policy/fixture";
import { ROLLOUT, bits } from "../tests/policy/golden";

export async function generate() {
  const mlp = fixtureMlp();
  const safetensors = writeSafetensors(mlp, { "paya.fixture": "A4 fixture policy (untrained)" });
  // Mix both ONNX layer styles: Gemm for even layers, MatMul + Add for odd ones.
  const onnx = writeOnnx(mlp, (i) => (i % 2 === 0 ? "gemm" : "matmul"));
  const fns = { exp: fexp, expm1: fexpm1, tanh: ftanh, sigmoid: fsigmoid, elu: (x: number) => felu(x) };
  const activations = Object.fromEntries(Object.entries(fns).map(([name, fn]) => [name, ACTIVATION_POINTS.map((x) => bits(fn(x)))]));
  const outputs = GOLDEN_INPUTS.map((x) => Array.from(forward(mlp, x), bits));
  const mj = await loadEngine();
  const rollouts = ROLLOUT.seeds.map((seed) => {
    const r = rollout(mj, { spec: templateSpec("sensor-bot"), env: LINE_TRACK, mlp, io: FIXTURE_IO, seed, seconds: ROLLOUT.seconds, stopWhenDone: false });
    if (!r.ok) throw new Error(r.errors.join(" "));
    if (r.result.instabilities !== 0) throw new Error("fixture rollout went unstable");
    return { seed, traceHash: r.result.traceHash, steps: r.result.steps, final: r.result.final.map(bits) };
  });
  return { safetensors, onnx, io: FIXTURE_IO, golden: { activations, outputs, rollouts } };
}
