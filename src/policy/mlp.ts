/**
 * The policy network: a small multilayer perceptron (dense layers, each
 * followed by an activation), and its forward pass.
 *
 * The forward pass is the determinism contract: every output is
 * `bias[o] + w[o][0]*x[0] + w[o][1]*x[1] + ...`, summed left to right in
 * float64 (JavaScript has no fused multiply-add, so each step rounds the
 * same way everywhere), then the activation from src/policy/fmath.ts.
 * Weights stored as float32 or float16 are widened to float64 exactly.
 *
 * A network may start with fixed input scaling steps (`input`), as ONNX
 * exports carry a normaliser: `x[i] - c[i]` or `x[i] / c[i]`, one rounded
 * float64 operation per number per step, in the file's order.
 *
 * Pure: no DOM, no Three.js.
 */
import { felu, fsigmoid, ftanh } from "./fmath";

export const ACTIVATIONS = ["linear", "relu", "tanh", "elu", "sigmoid"] as const;
export type Activation = (typeof ACTIVATIONS)[number];

export interface DenseLayer {
  inSize: number;
  outSize: number;
  /** Row-major `[outSize][inSize]` (PyTorch's `nn.Linear.weight` layout). */
  weight: Float64Array;
  /** `[outSize]`. */
  bias: Float64Array;
  activation: Activation;
  /** ELU's alpha (only for `elu`; 1 by default). */
  alpha?: number;
}

/** One fixed input scaling step: subtract or divide by a constant per input. */
export interface InputStep {
  op: "sub" | "div";
  /** `[inSize]` of the first layer. */
  value: Float64Array;
}

/** Most input scaling steps a network may have. */
export const MAX_INPUT_STEPS = 4;

export interface Mlp {
  layers: DenseLayer[];
  /** Fixed scaling applied to the input before the first layer (ONNX `Sub` / `Div`). */
  input?: InputStep[];
}

export const inputSize = (mlp: Mlp): number => mlp.layers[0]?.inSize ?? 0;
export const outputSize = (mlp: Mlp): number => mlp.layers[mlp.layers.length - 1]?.outSize ?? 0;
export const parameterCount = (mlp: Mlp): number =>
  mlp.layers.reduce((n, l) => n + l.weight.length + l.bias.length, 0) + (mlp.input ?? []).reduce((n, s) => n + s.value.length, 0);

/** Problems with a network's shape or numbers, in plain words (empty when it's fine). */
export function checkMlp(mlp: Mlp): string[] {
  const errors: string[] = [];
  if (mlp.layers.length === 0) errors.push("The brain file has no layers.");
  mlp.layers.forEach((l, i) => {
    const n = i + 1;
    if (l.weight.length !== l.inSize * l.outSize || l.bias.length !== l.outSize || l.inSize < 1 || l.outSize < 1) errors.push(`Layer ${n} has weights of the wrong size.`);
    if (i > 0 && mlp.layers[i - 1]!.outSize !== l.inSize) errors.push(`Layer ${n} expects ${l.inSize} inputs but layer ${i} gives ${mlp.layers[i - 1]!.outSize}.`);
    if (!ACTIVATIONS.includes(l.activation)) errors.push(`Layer ${n} uses an activation we don't support.`);
    if (l.alpha !== undefined && !(Number.isFinite(l.alpha) && l.activation === "elu")) errors.push(`Layer ${n} has an unusable activation setting.`);
    if (!l.weight.every(Number.isFinite) || !l.bias.every(Number.isFinite)) errors.push(`Layer ${n} contains unusable numbers (not a number, or infinitely big).`);
  });
  const steps = mlp.input ?? [];
  if (steps.length > MAX_INPUT_STEPS) errors.push(`The brain scales its inputs in too many steps: the most we run is ${MAX_INPUT_STEPS}.`);
  steps.forEach((s) => {
    if ((s.op !== "sub" && s.op !== "div") || s.value.length !== inputSize(mlp)) errors.push("The brain's input scaling doesn't match its inputs.");
    else if (!s.value.every(Number.isFinite) || (s.op === "div" && !s.value.every((v) => v !== 0))) errors.push("The brain's input scaling contains unusable numbers (not a number, infinitely big, or a division by zero).");
  });
  return errors;
}

function activate(l: DenseLayer, x: number): number {
  switch (l.activation) {
    case "linear":
      return x;
    case "relu":
      return x > 0 ? x : 0;
    case "tanh":
      return ftanh(x);
    case "elu":
      return felu(x, l.alpha ?? 1);
    case "sigmoid":
      return fsigmoid(x);
  }
}

/** Run the network on one input vector. Same input, same bits out, on every device. */
export function forward(mlp: Mlp, input: ArrayLike<number>): Float64Array {
  if (input.length !== inputSize(mlp)) throw new Error(`forward: expected ${inputSize(mlp)} inputs, got ${input.length}`);
  let x = Float64Array.from(input);
  for (const s of mlp.input ?? []) {
    const c = s.value;
    if (s.op === "sub") for (let i = 0; i < x.length; i++) x[i] = x[i]! - c[i]!;
    else for (let i = 0; i < x.length; i++) x[i] = x[i]! / c[i]!;
  }
  for (const l of mlp.layers) {
    const y = new Float64Array(l.outSize);
    for (let o = 0; o < l.outSize; o++) {
      let acc = l.bias[o]!;
      const row = o * l.inSize;
      for (let i = 0; i < l.inSize; i++) acc += l.weight[row + i]! * x[i]!;
      y[o] = activate(l, acc);
    }
    x = y;
  }
  return x;
}
