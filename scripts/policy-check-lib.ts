/**
 * The brain candidate checker (A7): does a downloaded policy file fit Paya's
 * exact runner (A4), so a phone can check its results? Used by
 * `scripts/policy-check.mjs` (`npm run policy-check -- <file>`), for the
 * owner to vet a candidate before any code is written for it.
 *
 * It runs the same loader the page runs (size limits, pickle refusal, the
 * ONNX MLP subset), then reports the network's shape, every operation the
 * file uses, and the checks only a person can do (the license). Pure: no
 * DOM, no Three.js, no file system, never throws.
 */
import { isPickleName, loadPolicyWeights, PICKLE_REFUSED, sniffFormat } from "../src/policy/load";
import { parameterCount } from "../src/policy/mlp";
import { onnxOperations, ONNX_MLP_OPS } from "../src/policy/onnx";
import { sha256Hex } from "../src/share/hash";
import type { WeightFormat } from "../src/share/link";

export { isPickleName };

export interface CandidateReport {
  /** The file fits the exact runner. */
  fits: boolean;
  /** Plain lines to print. */
  lines: string[];
}

const formatOf = (name: string): WeightFormat | null => (/\.onnx$/i.test(name) ? "onnx" : /\.safetensors$/i.test(name) ? "safetensors" : null);

/** Check one candidate brain file. `name` is its file name (for the format and the pickle check). */
export function checkCandidate(bytes: Uint8Array, name: string): CandidateReport {
  if (isPickleName(name)) return { fits: false, lines: [`File: ${name} (not opened)`, `Doesn't fit: ${PICKLE_REFUSED}`] };
  const lines: string[] = [`File: ${name} (${bytes.length.toLocaleString("en-US")} bytes)`];
  const format = formatOf(name) ?? sniffFormat(bytes);
  if (!format) return { fits: false, lines: [...lines, "Doesn't fit: we read .onnx and .safetensors files only."] };
  lines.push(`Format: ${format}`, `SHA-256: ${sha256Hex(bytes)}`);

  const ops = format === "onnx" ? onnxOperations(bytes) : null;
  if (ops) lines.push(`Operations in the file: ${ops.map(({ op, count }) => (count > 1 ? `${op} ×${count}` : op)).join(", ") || "none"}`);

  const r = loadPolicyWeights(bytes, format, name);
  if (!r.ok) {
    lines.push(`Doesn't fit the exact runner: ${r.error}`);
    lines.push("A phone couldn't check this brain's results. Look for an MLP export of the same policy (.onnx or .safetensors), or export one yourself.");
    return { fits: false, lines };
  }
  const { mlp } = r;
  lines.push(`Fits the exact runner: ${mlp.layers.length} layers, ${parameterCount(mlp).toLocaleString("en-US")} numbers.`);
  lines.push(`Inputs: ${mlp.layers[0]!.inSize}, outputs: ${mlp.layers[mlp.layers.length - 1]!.outSize}.`);
  lines.push(`Layers: ${mlp.layers.map((l) => `${l.inSize}→${l.outSize} ${l.activation}${l.alpha !== undefined ? ` (alpha ${l.alpha})` : ""}`).join(", ")}`);
  if (mlp.input?.length) lines.push(`Input scaling in the file: ${mlp.input.map((s) => (s.op === "sub" ? "subtract" : "divide")).join(", then ")} (runs before the first layer; leave normalization out of io.json).`);
  if (ops && ops.some(({ op }) => !ONNX_MLP_OPS.includes(op))) {
    lines.push("Note: some operations above aren't on the path to the file's first output (for example a separate noise or log-std head). They are ignored: we run only that first output, so check it is the action.");
  }
  lines.push(
    "Still for you to check:",
    "  - License: the model card must allow use and redistribution. Write it down for the PR and the recipe's license field.",
    "  - Inputs: list what each input number is (in order) so io.json can describe them with our observation sources.",
    "No WebGPU needed: Paya runs it on its own runner in plain JavaScript (ground rule 7).",
  );
  return { fits: true, lines };
}
