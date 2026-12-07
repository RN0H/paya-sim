/**
 * Reads an MLP from a safetensors file: an 8-byte little-endian header
 * length, a JSON header naming each tensor's dtype, shape and byte range,
 * then the raw numbers. No code runs while reading it (unlike pickle).
 *
 * A safetensors file is just named tensors: it doesn't say how they connect
 * or which activation follows each layer. We never guess that. The file must
 * say it in its metadata, under `"paya.mlp"`, as a JSON string:
 *
 *   {"layers": [{"weight": "pi.0.weight", "bias": "pi.0.bias", "activation": "tanh"},
 *               {"weight": "pi.2.weight", "bias": "pi.2.bias", "activation": "linear"}]}
 *
 * Each weight is `[out, in]` (PyTorch's `nn.Linear` layout), each bias
 * `[out]` (optional: zeros when left out); `activation` is one of
 * `ACTIVATIONS`, with an optional `alpha` for `elu`. Tensors the layers
 * don't name (an optimiser's state, a value head, a log-std) are ignored,
 * which is how a stochastic policy runs its mean action.
 *
 * Pure: no DOM, no Three.js.
 */
import { halfToNumber } from "./fmath";
import { POLICY_LIMITS, TOO_MANY_ENTRIES, TOO_MANY_LAYERS, TOO_MANY_PARAMETERS, TOO_WIDE } from "./limits";
import { ACTIVATIONS, checkMlp, type Activation, type DenseLayer, type Mlp } from "./mlp";

export type LoadResult = { ok: true; mlp: Mlp } | { ok: false; error: string };

/** The metadata key that describes the network. */
export const MLP_METADATA_KEY = "paya.mlp";

export const NOT_SAFETENSORS = "This file isn't a readable safetensors brain file.";
export const NO_LAYOUT = `This safetensors file doesn't say how its layers connect. Its maker needs to add a "${MLP_METADATA_KEY}" entry to its metadata (described in src/policy/safetensors.ts) so we don't have to guess.`;

const DTYPES: Record<string, number> = { F64: 8, F32: 4, F16: 2, BF16: 2 };

interface TensorInfo {
  dtype: string;
  shape: number[];
  begin: number;
  end: number;
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const own = (o: Record<string, unknown>, k: string): unknown => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const isCount = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;

function readTensor(view: DataView, base: number, t: TensorInfo): Float64Array {
  const n = t.shape.reduce((a, b) => a * b, 1);
  const out = new Float64Array(n);
  const at = base + t.begin;
  for (let i = 0; i < n; i++) {
    switch (t.dtype) {
      case "F64":
        out[i] = view.getFloat64(at + 8 * i, true);
        break;
      case "F32":
        out[i] = view.getFloat32(at + 4 * i, true);
        break;
      case "F16":
        out[i] = halfToNumber(view.getUint16(at + 2 * i, true));
        break;
      default: {
        // BF16: the top half of a float32.
        const f = new DataView(new ArrayBuffer(4));
        f.setUint32(0, view.getUint16(at + 2 * i, true) << 16);
        out[i] = f.getFloat32(0);
      }
    }
  }
  return out;
}

/** Parse a safetensors MLP. Never throws; sizes are checked before anything big is read. */
export function readSafetensors(bytes: Uint8Array): LoadResult {
  try {
    return parse(bytes);
  } catch {
    return { ok: false, error: NOT_SAFETENSORS };
  }
}

function parse(bytes: Uint8Array): LoadResult {
  if (bytes.length < 10) return { ok: false, error: NOT_SAFETENSORS };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const lenLo = view.getUint32(0, true);
  const lenHi = view.getUint32(4, true);
  if (lenHi !== 0 || lenLo > POLICY_LIMITS.maxHeaderBytes || 8 + lenLo > bytes.length || bytes[8] !== 0x7b /* { */) return { ok: false, error: NOT_SAFETENSORS };
  const header: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(8, 8 + lenLo)));
  if (!isObject(header)) return { ok: false, error: NOT_SAFETENSORS };
  const base = 8 + lenLo;
  const dataLen = bytes.length - base;

  const entries = Object.keys(header);
  if (entries.length > POLICY_LIMITS.maxEntries) return { ok: false, error: TOO_MANY_ENTRIES };
  const tensors = new Map<string, TensorInfo>();
  let metadata: Record<string, unknown> = {};
  for (const name of entries) {
    const v = header[name];
    if (name === "__metadata__") {
      if (!isObject(v)) return { ok: false, error: NOT_SAFETENSORS };
      metadata = v;
      continue;
    }
    if (!isObject(v)) return { ok: false, error: NOT_SAFETENSORS };
    const dtype = own(v, "dtype");
    const shape = own(v, "shape");
    const offsets = own(v, "data_offsets");
    if (typeof dtype !== "string" || !Array.isArray(shape) || !shape.every(isCount) || shape.length > 8) return { ok: false, error: NOT_SAFETENSORS };
    if (!Array.isArray(offsets) || offsets.length !== 2 || !isCount(offsets[0]) || !isCount(offsets[1])) return { ok: false, error: NOT_SAFETENSORS };
    const [begin, end] = offsets as [number, number];
    if (begin > end || end > dataLen) return { ok: false, error: NOT_SAFETENSORS };
    tensors.set(name, { dtype, shape: shape as number[], begin, end });
  }

  const layout = own(metadata, MLP_METADATA_KEY);
  if (typeof layout !== "string") return { ok: false, error: NO_LAYOUT };
  let spec: unknown;
  try {
    spec = JSON.parse(layout);
  } catch {
    return { ok: false, error: `The "${MLP_METADATA_KEY}" entry in this file's metadata isn't valid JSON.` };
  }
  const specLayers = isObject(spec) ? own(spec, "layers") : undefined;
  if (!Array.isArray(specLayers) || specLayers.length === 0) return { ok: false, error: `The "${MLP_METADATA_KEY}" entry must list the layers.` };
  if (specLayers.length > POLICY_LIMITS.maxLayers) return { ok: false, error: TOO_MANY_LAYERS };

  // Check every named tensor's shape and size before reading any numbers.
  const plan: { w: TensorInfo; b: TensorInfo | null; activation: Activation; alpha?: number; out: number; in: number }[] = [];
  let params = 0;
  for (const [i, raw] of specLayers.entries()) {
    const n = i + 1;
    if (!isObject(raw)) return { ok: false, error: `Layer ${n} in "${MLP_METADATA_KEY}" isn't described properly.` };
    const wName = own(raw, "weight");
    const bName = own(raw, "bias");
    const activation = own(raw, "activation");
    const alpha = own(raw, "alpha");
    if (typeof activation !== "string" || !(ACTIVATIONS as readonly string[]).includes(activation)) {
      return { ok: false, error: `Layer ${n} uses the activation "${String(activation).slice(0, 40)}", which we don't support. Supported: ${ACTIVATIONS.join(", ")}.` };
    }
    if (alpha !== undefined && (activation !== "elu" || typeof alpha !== "number" || !Number.isFinite(alpha))) return { ok: false, error: `Layer ${n} has an unusable "alpha".` };
    const w = typeof wName === "string" ? tensors.get(wName) : undefined;
    if (!w) return { ok: false, error: `Layer ${n}'s weights aren't in the file.` };
    const b = bName === undefined ? null : typeof bName === "string" ? (tensors.get(bName) ?? undefined) : undefined;
    if (b === undefined) return { ok: false, error: `Layer ${n}'s bias isn't in the file.` };
    if (w.shape.length !== 2) return { ok: false, error: `Layer ${n}'s weights must be a 2D table [outputs, inputs].` };
    const [out, inp] = w.shape as [number, number];
    if (out > POLICY_LIMITS.maxWidth || inp > POLICY_LIMITS.maxWidth) return { ok: false, error: TOO_WIDE };
    params += out * inp + out;
    if (params > POLICY_LIMITS.maxParameters) return { ok: false, error: TOO_MANY_PARAMETERS };
    if (b && (b.shape.length !== 1 || b.shape[0] !== out)) return { ok: false, error: `Layer ${n}'s bias doesn't match its weights.` };
    for (const t of b ? [w, b] : [w]) {
      const size = DTYPES[t.dtype];
      if (size === undefined) return { ok: false, error: `Layer ${n} stores its numbers in a format we don't read (${t.dtype.slice(0, 12)}; we read F32, F64, F16 and BF16).` };
      if (t.end - t.begin !== size * t.shape.reduce((a, c) => a * c, 1)) return { ok: false, error: NOT_SAFETENSORS };
    }
    const step = { w, b, activation: activation as Activation, out, in: inp };
    plan.push(alpha === undefined ? step : { ...step, alpha: alpha as number });
  }

  const layers: DenseLayer[] = plan.map((p) => {
    const layer: DenseLayer = {
      inSize: p.in,
      outSize: p.out,
      weight: readTensor(view, base, p.w),
      bias: p.b ? readTensor(view, base, p.b) : new Float64Array(p.out),
      activation: p.activation,
    };
    if (p.alpha !== undefined) layer.alpha = p.alpha;
    return layer;
  });
  const mlp = { layers };
  const problems = checkMlp(mlp);
  return problems.length ? { ok: false, error: problems[0]! } : { ok: true, mlp };
}

/** Write an MLP as safetensors (float32), with its `paya.mlp` layout. For tests, fixtures and the A5 training script. */
export function writeSafetensors(mlp: Mlp, extraMetadata: Record<string, string> = {}): Uint8Array {
  if (mlp.input?.length) throw new Error("writeSafetensors: safetensors brains have no input scaling steps; put the normalisation in the io contract");
  const header: Record<string, unknown> = {};
  const chunks: Float64Array[] = [];
  let offset = 0;
  const add = (name: string, shape: number[], values: Float64Array) => {
    header[name] = { dtype: "F32", shape, data_offsets: [offset, offset + 4 * values.length] };
    offset += 4 * values.length;
    chunks.push(values);
  };
  const layout = mlp.layers.map((l, i) => {
    add(`layers.${i}.weight`, [l.outSize, l.inSize], l.weight);
    add(`layers.${i}.bias`, [l.outSize], l.bias);
    const entry: Record<string, unknown> = { weight: `layers.${i}.weight`, bias: `layers.${i}.bias`, activation: l.activation };
    if (l.alpha !== undefined) entry.alpha = l.alpha;
    return entry;
  });
  header.__metadata__ = { ...extraMetadata, [MLP_METADATA_KEY]: JSON.stringify({ layers: layout }) };
  let head = new TextEncoder().encode(JSON.stringify(header));
  // Pad the header with spaces so the data starts 8-byte aligned, as the reference writer does.
  const pad = (8 - ((8 + head.length) % 8)) % 8;
  if (pad) head = new TextEncoder().encode(JSON.stringify(header) + " ".repeat(pad));
  const out = new Uint8Array(8 + head.length + offset);
  const view = new DataView(out.buffer);
  view.setUint32(0, head.length, true);
  out.set(head, 8);
  let at = 8 + head.length;
  for (const c of chunks) {
    for (let i = 0; i < c.length; i++, at += 4) view.setFloat32(at, c[i]!, true);
  }
  return out;
}
