/**
 * Reads an MLP from an ONNX file, if the graph is a plain MLP: a chain of
 * `Gemm`, or `MatMul` + `Add`, each optionally followed by one of `Relu`,
 * `Tanh`, `Elu`, `Sigmoid` (plus `Identity`, which does nothing). The chain
 * may start with a few `Sub` / `Div` by constants (an exported input
 * normaliser, `(obs - mean) / std`), which run as the network's fixed input
 * steps (`Mlp.input`), in the same order. Anything
 * else is refused with a readable reason, never approximated. The weights
 * then run on our own deterministic forward pass (src/policy/mlp.ts), not
 * on ONNX Runtime.
 *
 * Only the path to the graph's first output is used, so an exported
 * actor-critic or a stochastic policy with a second "std" output runs its
 * mean action. Pure: no DOM, no Three.js.
 */
import { halfToNumber } from "./fmath";
import { POLICY_LIMITS, TOO_MANY_ENTRIES, TOO_MANY_LAYERS, TOO_MANY_PARAMETERS, TOO_WIDE } from "./limits";
import { checkMlp, MAX_INPUT_STEPS, type Activation, type DenseLayer, type InputStep, type Mlp } from "./mlp";
import { fields, packedVarints, ProtoError, ProtoWriter, text, WIRE_I32, WIRE_I64, WIRE_LEN, WIRE_VARINT, type Field } from "./protobuf";
import type { LoadResult } from "./safetensors";

export const NOT_ONNX = "This file isn't a readable ONNX brain file.";
/** The ONNX operations the exact runner reads. */
export const ONNX_MLP_OPS: readonly string[] = ["Gemm", "MatMul", "Add", "Relu", "Tanh", "Elu", "Sigmoid", "Identity", "Sub", "Div"];
export const NOT_AN_MLP = `This ONNX brain isn't a simple layered network (an MLP), so we can't run it exactly. We run: ${ONNX_MLP_OPS.join(", ")} (Sub and Div only to scale the input, before the first layer).`;
const BAD_INPUT_SCALING = `This ONNX brain scales its input in a way we can't run exactly. Before its first layer we can subtract or divide by fixed numbers (Sub, Div): one number, or one per input, at most ${MAX_INPUT_STEPS} times.`;

class Refuse extends Error {}

interface Tensor {
  name: string;
  dims: number[];
  /** ONNX TensorProto.DataType: 1 float, 10 float16, 11 double. */
  type: number;
  raw: Uint8Array | null;
  /** Typed fields (float_data / double_data / int32_data). */
  values: Field[];
}

interface Node {
  op: string;
  domain: string;
  inputs: string[];
  outputs: string[];
  attrs: Map<string, Field[]>;
}

function parseTensor(buf: Uint8Array): Tensor {
  const t: Tensor = { name: "", dims: [], type: 0, raw: null, values: [] };
  for (const f of fields(buf)) {
    if (f.field === 1) t.dims.push(...packedVarints(f));
    else if (f.field === 2) t.type = f.int;
    else if (f.field === 8) t.name = text(f);
    else if (f.field === 9) t.raw = f.bytes;
    else if (f.field === 4 || f.field === 5 || f.field === 10) t.values.push(f);
    else if (f.field === 13 || (f.field === 14 && f.int !== 0)) throw new Refuse("This ONNX brain keeps its weights in a separate file, which we don't load. Export it as a single file.");
  }
  return t;
}

function parseNode(buf: Uint8Array): Node {
  const n: Node = { op: "", domain: "", inputs: [], outputs: [], attrs: new Map() };
  for (const f of fields(buf)) {
    if (f.field === 1) n.inputs.push(text(f));
    else if (f.field === 2) n.outputs.push(text(f));
    else if (f.field === 4) n.op = text(f);
    else if (f.field === 7) n.domain = text(f);
    else if (f.field === 5) {
      let name = "";
      const parts: Field[] = [];
      for (const a of fields(f.bytes)) {
        if (a.field === 1) name = text(a);
        else if (a.field === 21) throw new Refuse(NOT_AN_MLP); // reference attribute (inside functions)
        else parts.push(a);
      }
      n.attrs.set(name, parts);
    }
  }
  return n;
}

function attrInt(n: Node, name: string, fallback: number): number {
  const a = n.attrs.get(name)?.find((f) => f.field === 3);
  return a ? a.int : fallback;
}
function attrFloat(n: Node, name: string, fallback: number): number {
  const a = n.attrs.get(name)?.find((f) => f.field === 2 && f.wire === WIRE_I32);
  return a ? new DataView(a.bytes.buffer, a.bytes.byteOffset, 4).getFloat32(0, true) : fallback;
}

const count = (dims: number[]) => dims.reduce((a, b) => a * b, 1);

/** A tensor's numbers as float64 (exact widening). */
function values(t: Tensor): Float64Array {
  const n = count(t.dims);
  const width = t.type === 1 ? 4 : t.type === 11 ? 8 : t.type === 10 ? 2 : 0;
  if (!width) throw new Refuse("This ONNX brain stores its weights in a number type we don't read (we read float32, float64 and float16).");
  const out = new Float64Array(n);
  if (t.raw) {
    if (t.raw.length !== n * width) throw new ProtoError("raw size");
    const v = new DataView(t.raw.buffer, t.raw.byteOffset, t.raw.byteLength);
    for (let i = 0; i < n; i++) out[i] = width === 4 ? v.getFloat32(4 * i, true) : width === 8 ? v.getFloat64(8 * i, true) : halfToNumber(v.getUint16(2 * i, true));
    return out;
  }
  // Typed fields: float_data (4, packed or fixed32), double_data (10, packed or fixed64), int32_data (5, float16 bits).
  let i = 0;
  const push = (x: number) => {
    if (i >= n) throw new ProtoError("too many values");
    out[i++] = x;
  };
  for (const f of t.values) {
    if (t.type === 1 && f.field === 4) {
      const b = f.bytes;
      if ((f.wire !== WIRE_LEN && f.wire !== WIRE_I32) || b.length % 4) throw new ProtoError("float_data");
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
      for (let k = 0; k < b.length; k += 4) push(v.getFloat32(k, true));
    } else if (t.type === 11 && f.field === 10) {
      const b = f.bytes;
      if ((f.wire !== WIRE_LEN && f.wire !== WIRE_I64) || b.length % 8) throw new ProtoError("double_data");
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
      for (let k = 0; k < b.length; k += 8) push(v.getFloat64(k, true));
    } else if (t.type === 10 && f.field === 5) {
      for (const bits of packedVarints(f)) push(halfToNumber(bits & 0xffff));
    }
  }
  if (i !== n) throw new ProtoError("value count");
  return out;
}

/** A ValueInfo's TypeProto → tensor_type → shape: its last dimension's number, if it has one. */
function lastDim(typeProto: Uint8Array): number | undefined {
  let last: number | undefined;
  for (const t of fields(typeProto)) {
    if (t.field !== 1 || t.wire !== WIRE_LEN) continue;
    for (const tt of fields(t.bytes)) {
      if (tt.field !== 2 || tt.wire !== WIRE_LEN) continue;
      for (const d of fields(tt.bytes)) {
        if (d.field !== 1 || d.wire !== WIRE_LEN) continue;
        last = undefined;
        for (const v of fields(d.bytes)) if (v.field === 1 && v.wire === WIRE_VARINT) last = v.int;
      }
    }
  }
  return last;
}

/** Parse an ONNX MLP. Never throws. */
export function readOnnx(bytes: Uint8Array): LoadResult {
  try {
    return parse(bytes);
  } catch (e) {
    return { ok: false, error: e instanceof Refuse ? e.message : NOT_ONNX };
  }
}

function parse(bytes: Uint8Array): LoadResult {
  let graph: Uint8Array | null = null;
  for (const f of fields(bytes)) if (f.field === 7 && f.wire === WIRE_LEN) graph = f.bytes;
  if (!graph) return { ok: false, error: NOT_ONNX };

  const nodes: Node[] = [];
  const inits = new Map<string, Tensor>();
  const inputs: string[] = [];
  const outputs: string[] = [];
  /** Inputs' declared last dimension, where the file gives a number. */
  const declaredWidth = new Map<string, number>();
  let entries = 0;
  for (const f of fields(graph)) {
    if (f.field === 1 || f.field === 5 || f.field === 11 || f.field === 12) {
      if (++entries > POLICY_LIMITS.maxEntries) throw new Refuse(TOO_MANY_ENTRIES);
    }
    if (f.field === 1) nodes.push(parseNode(f.bytes));
    else if (f.field === 5) {
      const t = parseTensor(f.bytes);
      inits.set(t.name, t);
    } else if (f.field === 11 || f.field === 12) {
      let name = "";
      let width: number | undefined;
      for (const v of fields(f.bytes)) {
        if (v.field === 1) name = text(v);
        else if (v.field === 2 && v.wire === WIRE_LEN) width = lastDim(v.bytes);
      }
      (f.field === 11 ? inputs : outputs).push(name);
      if (f.field === 11 && width !== undefined) declaredWidth.set(name, width);
    } else if (f.field === 15) throw new Refuse(NOT_AN_MLP);
  }

  const dynamicInputs = inputs.filter((n) => !inits.has(n));
  if (dynamicInputs.length !== 1) return { ok: false, error: "This ONNX brain must take exactly one input (the observation)." };
  const input = dynamicInputs[0]!;
  const inputWidth = declaredWidth.get(input);
  const output = outputs[0];
  if (output === undefined) return { ok: false, error: NOT_ONNX };

  const producer = new Map<string, Node>();
  for (const n of nodes) for (const o of n.outputs) if (o) producer.set(o, n);

  // Walk back from the first output to the input: a chain, one dynamic input per node.
  const chain: { node: Node; at: number }[] = [];
  for (let cur = output; cur !== input; ) {
    if (chain.length > POLICY_LIMITS.maxEntries) throw new Refuse(NOT_AN_MLP);
    const node = producer.get(cur);
    if (!node) throw new Refuse(NOT_AN_MLP);
    if (node.domain !== "" && node.domain !== "ai.onnx") throw new Refuse(`This ONNX brain uses a custom operation ("${node.op.slice(0, 40)}"), which we can't run exactly.`);
    if (!ONNX_MLP_OPS.includes(node.op)) throw new Refuse(`This ONNX brain uses "${node.op.slice(0, 40)}", which isn't part of a simple layered network (an MLP). We run: ${ONNX_MLP_OPS.join(", ")}.`);
    const dyn = node.inputs.map((name, at) => ({ name, at })).filter(({ name }) => name !== "" && !inits.has(name));
    if (dyn.length !== 1) throw new Refuse(NOT_AN_MLP);
    chain.push({ node, at: dyn[0]!.at });
    cur = dyn[0]!.name;
  }
  chain.reverse();

  // Fold the chain into dense layers, checking sizes before reading any numbers.
  interface Pending {
    w: Tensor;
    /** w is [in, out] (MatMul, Gemm without transB) rather than [out, in]. */
    transposed: boolean;
    bias: Tensor | null;
  }
  const plan: { p: Pending; activation: Activation; alpha?: number }[] = [];
  let pending: Pending | null = null;
  let params = 0;
  const pre: { op: InputStep["op"]; t: Tensor }[] = [];
  const flush = (activation: Activation, alpha?: number) => {
    if (!pending) throw new Refuse(NOT_AN_MLP);
    plan.push(alpha === undefined ? { p: pending, activation } : { p: pending, activation, alpha });
    pending = null;
  };
  const weight = (name: string | undefined): Tensor => {
    const t = name === undefined ? undefined : inits.get(name);
    if (!t || t.dims.length !== 2) throw new Refuse(NOT_AN_MLP);
    const [a, b] = t.dims as [number, number];
    if (a > POLICY_LIMITS.maxWidth || b > POLICY_LIMITS.maxWidth) throw new Refuse(TOO_WIDE);
    params += a * b;
    if (params > POLICY_LIMITS.maxParameters) throw new Refuse(TOO_MANY_PARAMETERS);
    return t;
  };
  const biasOf = (name: string | undefined, p: Pending): Tensor => {
    const t = name === undefined ? undefined : inits.get(name);
    const out = p.transposed ? p.w.dims[1]! : p.w.dims[0]!;
    if (!t || !((t.dims.length === 1 && t.dims[0] === out) || (t.dims.length === 2 && t.dims[0] === 1 && t.dims[1] === out))) throw new Refuse(NOT_AN_MLP);
    params += out;
    return t;
  };

  for (const { node, at } of chain) {
    switch (node.op) {
      case "Identity":
        break;
      case "Sub":
      case "Div": {
        // Only `x - c` / `x / c` with a constant c, before any layer.
        if (at !== 0 || pending || plan.length) throw new Refuse(BAD_INPUT_SCALING);
        const t = node.inputs[1] ? inits.get(node.inputs[1]) : undefined;
        if (!t) throw new Refuse(BAD_INPUT_SCALING);
        const n = count(t.dims);
        if (t.dims.length > 2 || (t.dims.length === 2 && t.dims[0] !== 1) || n < 1 || n > POLICY_LIMITS.maxWidth) throw new Refuse(BAD_INPUT_SCALING);
        if (pre.length >= MAX_INPUT_STEPS) throw new Refuse(BAD_INPUT_SCALING);
        pre.push({ op: node.op === "Sub" ? "sub" : "div", t });
        break;
      }
      case "MatMul": {
        if (at !== 0) throw new Refuse(NOT_AN_MLP);
        if (pending) flush("linear");
        pending = { w: weight(node.inputs[1]), transposed: true, bias: null };
        break;
      }
      case "Gemm": {
        if (at !== 0 || attrInt(node, "transA", 0) !== 0 || attrFloat(node, "alpha", 1) !== 1 || attrFloat(node, "beta", 1) !== 1) throw new Refuse(NOT_AN_MLP);
        if (pending) flush("linear");
        const p: Pending = { w: weight(node.inputs[1]), transposed: attrInt(node, "transB", 0) === 0, bias: null };
        if (node.inputs[2]) p.bias = biasOf(node.inputs[2], p);
        pending = p;
        break;
      }
      case "Add": {
        if (!pending || pending.bias) throw new Refuse(NOT_AN_MLP);
        pending.bias = biasOf(node.inputs[1 - at], pending);
        break;
      }
      case "Elu":
        flush("elu", attrFloat(node, "alpha", 1));
        break;
      default:
        flush(node.op.toLowerCase() as Activation);
    }
  }
  if (pending) flush("linear");
  if (plan.length === 0) throw new Refuse(NOT_AN_MLP);
  if (plan.length > POLICY_LIMITS.maxLayers) throw new Refuse(TOO_MANY_LAYERS);

  const layers: DenseLayer[] = plan.map(({ p, activation, alpha }) => {
    const [a, b] = p.w.dims as [number, number];
    const [inSize, outSize] = p.transposed ? [a, b] : [b, a];
    const raw = values(p.w);
    let weight = raw;
    if (p.transposed) {
      weight = new Float64Array(raw.length);
      for (let i = 0; i < inSize; i++) for (let o = 0; o < outSize; o++) weight[o * inSize + i] = raw[i * outSize + o]!;
    }
    const layer: DenseLayer = { inSize, outSize, weight, bias: p.bias ? values(p.bias) : new Float64Array(outSize), activation };
    if (activation === "elu" && alpha !== undefined && alpha !== 1) layer.alpha = alpha;
    return layer;
  });
  const mlp: Mlp = { layers };
  if (pre.length) {
    const width = layers[0]!.inSize;
    // Sub / Div broadcast: an observation declared narrower than the first layer would be widened by
    // ONNX Runtime, but not by us. Refuse rather than read it differently.
    if (inputWidth !== undefined && inputWidth !== width) throw new Refuse(BAD_INPUT_SCALING);
    params += pre.length * width;
    if (params > POLICY_LIMITS.maxParameters) throw new Refuse(TOO_MANY_PARAMETERS);
    mlp.input = pre.map(({ op, t }) => {
      const v = values(t);
      if (v.length !== 1 && v.length !== width) throw new Refuse(BAD_INPUT_SCALING);
      return { op, value: v.length === width ? v : new Float64Array(width).fill(v[0]!) };
    });
  }
  const problems = checkMlp(mlp);
  return problems.length ? { ok: false, error: problems[0]! } : { ok: true, mlp };
}

// ---- writing (fixtures and tests) -------------------------------------------------------

const ONNX_OP: Record<Activation, string | null> = { linear: null, relu: "Relu", tanh: "Tanh", elu: "Elu", sigmoid: "Sigmoid" };

function valueInfo(name: string, width: number): ProtoWriter {
  const dim = (n: number) => new ProtoWriter().int(1, n);
  const shape = new ProtoWriter().message(1, dim(1)).message(1, dim(width));
  const tensorType = new ProtoWriter().int(1, 1).message(2, shape);
  return new ProtoWriter().string(1, name).message(2, new ProtoWriter().message(1, tensorType));
}

function floatTensor(name: string, dims: number[], data: ArrayLike<number>): ProtoWriter {
  const raw = new Uint8Array(4 * data.length);
  const v = new DataView(raw.buffer);
  for (let i = 0; i < data.length; i++) v.setFloat32(4 * i, data[i]!, true);
  const t = new ProtoWriter();
  for (const d of dims) t.int(1, d);
  return t.int(2, 1).string(8, name).bytes(9, raw);
}

/**
 * Write an MLP as ONNX (float32, opset 13): its input steps as `Sub` / `Div`,
 * then layer i is a `Gemm` (transB=1) when `style(i)` is "gemm", else
 * `MatMul` + `Add`. For fixtures and tests.
 */
export function writeOnnx(mlp: Mlp, style: (layer: number) => "gemm" | "matmul" = () => "gemm"): Uint8Array {
  const graph = new ProtoWriter().string(2, "paya_mlp");
  const nodes: ProtoWriter[] = [];
  const inits: ProtoWriter[] = [];
  let cur = "obs";
  let k = 0;
  const node = (op: string, inputs: string[], attrs: ProtoWriter[] = []): string => {
    const out = `t${k++}`;
    const n = new ProtoWriter();
    for (const i of inputs) n.string(1, i);
    n.string(2, out).string(3, `${op.toLowerCase()}_${k}`).string(4, op);
    for (const a of attrs) n.message(5, a);
    nodes.push(n);
    return out;
  };
  (mlp.input ?? []).forEach((s, i) => {
    inits.push(floatTensor(`c${i}`, [s.value.length], s.value));
    cur = node(s.op === "sub" ? "Sub" : "Div", [cur, `c${i}`]);
  });
  mlp.layers.forEach((l, i) => {
    if (style(i) === "gemm") {
      inits.push(floatTensor(`W${i}`, [l.outSize, l.inSize], l.weight), floatTensor(`b${i}`, [l.outSize], l.bias));
      cur = node("Gemm", [cur, `W${i}`, `b${i}`], [new ProtoWriter().string(1, "transB").int(20, 2).int(3, 1)]);
    } else {
      const wt = new Float64Array(l.weight.length);
      for (let o = 0; o < l.outSize; o++) for (let j = 0; j < l.inSize; j++) wt[j * l.outSize + o] = l.weight[o * l.inSize + j]!;
      inits.push(floatTensor(`W${i}`, [l.inSize, l.outSize], wt), floatTensor(`b${i}`, [l.outSize], l.bias));
      cur = node("Add", [node("MatMul", [cur, `W${i}`]), `b${i}`]);
    }
    const op = ONNX_OP[l.activation];
    if (op) cur = node(op, [cur], l.activation === "elu" && l.alpha !== undefined ? [new ProtoWriter().string(1, "alpha").int(20, 1).float(2, l.alpha)] : []);
  });
  // Name the last tensor "action".
  nodes.push(new ProtoWriter().string(1, cur).string(2, "action").string(3, "out").string(4, "Identity"));
  for (const n of nodes) graph.message(1, n);
  for (const t of inits) graph.message(5, t);
  graph.message(11, valueInfo("obs", mlp.layers[0]!.inSize));
  graph.message(12, valueInfo("action", mlp.layers[mlp.layers.length - 1]!.outSize));
  return new ProtoWriter()
    .int(1, 8) // ir_version
    .string(2, "paya-sim")
    .message(7, graph)
    .message(8, new ProtoWriter().string(1, "").int(2, 13))
    .finish();
}

// ---- describing (the candidate checker, scripts/policy-check.mjs) --------------------

/**
 * Every operation an ONNX file's graph uses, with how often, in first-seen
 * order (custom domains as `domain:Op`), or null when it isn't readable
 * ONNX. Reads names only, never numbers. Never throws.
 */
export function onnxOperations(bytes: Uint8Array): { op: string; count: number }[] | null {
  try {
    let graph: Uint8Array | null = null;
    for (const f of fields(bytes)) if (f.field === 7 && f.wire === WIRE_LEN) graph = f.bytes;
    if (!graph) return null;
    const seen = new Map<string, number>();
    let n = 0;
    for (const f of fields(graph)) {
      if (f.field !== 1 || f.wire !== WIRE_LEN) continue;
      if (++n > POLICY_LIMITS.maxEntries) break;
      let op = "";
      let domain = "";
      for (const a of fields(f.bytes)) {
        if (a.field === 4) op = text(a).slice(0, 40);
        else if (a.field === 7) domain = text(a).slice(0, 40);
      }
      const key = domain && domain !== "ai.onnx" ? `${domain}:${op}` : op;
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    return [...seen].map(([op, count]) => ({ op, count }));
  } catch {
    return null;
  }
}
