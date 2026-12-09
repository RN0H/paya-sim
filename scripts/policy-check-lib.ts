/**
 * The brain candidate checker (A7): does a downloaded policy file fit Paya's
 * exact runner (A4), so a phone can check its results? Used by
 * `scripts/policy-check.mjs` (`npm run policy-check -- <file>`), for the
 * owner to vet a candidate before any code is written for it.
 *
 * It runs the same loader the page runs (size limits, pickle refusal, the
 * ONNX MLP subset), then reports the network's shape, every operation the
 * file uses, and the checks only a person can do (the license). With
 * `--humanoid g1` it also tries a fitting brain on the G1 humanoid
 * (`trialOnHumanoid`). Pure: no DOM, no Three.js, no file system, never
 * throws.
 *
 * Everything printed passes through `printable()`: names and operations come
 * from the file, and a crafted one mustn't be able to move the cursor, hide
 * text or reverse a line on the owner's terminal (critic #127). The script
 * prints a verdict line last (`verdictLine`), after everything from the file.
 */
import type { Mujoco } from "../src/physics/engine";
import { brainWork, brainWorkProblem, MAX_BRAIN_WORK_PER_SECOND, TOO_MUCH_WORK } from "../src/policy/cost";
import { trialOnHumanoid, type HumanoidTrial } from "../src/policy/humanoidTrial";
import { isPickleName, loadPolicyWeights, PICKLE_REFUSED, sniffFormat } from "../src/policy/load";
import { inputSize, outputSize, parameterCount, type Mlp } from "../src/policy/mlp";
import { G1_MJLAB_IO, G1_TIMESTEP } from "../src/robot/humanoid";
import { onnxOperations, ONNX_MLP_OPS } from "../src/policy/onnx";
import { sha256Hex } from "../src/share/hash";
import type { WeightFormat } from "../src/share/link";

export { isPickleName };

export interface CandidateReport {
  /** The file fits the exact runner. */
  fits: boolean;
  /** Plain lines to print (already `printable()`). */
  lines: string[];
  /** The network, when it fits (for `trialReport`). */
  mlp?: Mlp;
}

/** Control characters (C0, DEL, C1), bidi controls, line and paragraph separators and zero-width characters: a terminal would act on them or hide them rather than show them. */
const UNPRINTABLE = /[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;

/** Text safe to print on one terminal line: each control or bidi character becomes a visible `\u{…}`. */
export function printable(text: string): string {
  return text.replace(UNPRINTABLE, (c) => `\\u{${c.codePointAt(0)!.toString(16)}}`);
}

/** Make every line printable. */
function finish(fits: boolean, lines: string[], mlp?: Mlp): CandidateReport {
  const out = lines.map(printable);
  return mlp ? { fits, lines: out, mlp } : { fits, lines: out };
}

const formatOf = (name: string): WeightFormat | null => (/\.onnx$/i.test(name) ? "onnx" : /\.safetensors$/i.test(name) ? "safetensors" : null);

/** Check one candidate brain file. `name` is its file name (for the format and the pickle check). */
export function checkCandidate(bytes: Uint8Array, name: string): CandidateReport {
  if (isPickleName(name)) return finish(false, [`File: ${name} (not opened)`, `Doesn't fit: ${PICKLE_REFUSED}`]);
  const lines: string[] = [`File: ${name} (${bytes.length.toLocaleString("en-US")} bytes)`];
  const format = formatOf(name) ?? sniffFormat(bytes);
  if (!format) return finish(false, [...lines, "Doesn't fit: we read .onnx and .safetensors files only."]);
  lines.push(`Format: ${format}`, `SHA-256: ${sha256Hex(bytes)}`);

  const ops = format === "onnx" ? onnxOperations(bytes) : null;
  if (ops) lines.push(`Operations in the file: ${ops.map(({ op, count }) => (count > 1 ? `${op} ×${count}` : op)).join(", ") || "none"}`);

  const r = loadPolicyWeights(bytes, format, name);
  if (!r.ok) {
    lines.push(`Doesn't fit the exact runner: ${r.error}`);
    lines.push("A phone couldn't check this brain's results. Look for an MLP export of the same policy (.onnx or .safetensors), or export one yourself.");
    return finish(false, lines);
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
  return finish(true, lines, mlp);
}

/** The last line printed for a file, after everything read from it. */
export function verdictLine(fits: boolean, upright?: boolean): string {
  const runner = fits ? "fits the exact runner" : "doesn't fit the exact runner";
  if (upright === undefined || !fits) return `Verdict: ${runner}.`;
  return `Verdict: ${runner}, and ${upright ? "kept the G1 humanoid up and walked it forward" : "didn't keep the G1 humanoid up and walking"}.`;
}

const m = (x: number) => `${x.toFixed(2)} m`;
const sec = (x: number) => `${x.toFixed(2)} s`;

function trialLine(label: string, t: HumanoidTrial): string {
  if (t.instabilities) return `${label}: the physics blew up (${t.instabilities} silent resets).`;
  if (t.error) return `${label}: stopped after ${sec(t.seconds)}: ${t.error}`;
  const where = `moved ${m(t.forward)} forward, ${m(Math.abs(t.sideways))} to the ${t.sideways >= 0 ? "left" : "right"}`;
  const finish = t.finishedAt === null ? "" : `, crossed the walkway's finish line at ${sec(t.finishedAt)}`;
  if (t.fellAt !== null) return `${label}: fell over after ${sec(t.fellAt)} (${where}${finish}).`;
  return `${label}: stayed up for all ${sec(t.seconds)} (${where}${finish}).`;
}

/**
 * Try a fitting brain on the G1 humanoid with mjlab's velocity-task contract
 * (`G1_MJLAB_IO`): 20 s told to stand still, and 20 s told to walk forward
 * at full speed (1 m/s). Lines are printable; `upright` is true when it stayed
 * up in both and, told to walk, crossed the walkway's finish line
 * (3 m).
 */
export function trialReport(mj: Mujoco, mlp: Mlp, seconds = 20): { upright: boolean; lines: string[] } {
  const lines = [`On the G1 humanoid (mjlab's velocity-task inputs: ${inputSize(mlp)} in, ${outputSize(mlp)} out):`];
  // #158: the page refuses a brain no phone could keep up with, so the trial does too.
  if (brainWorkProblem(mlp, G1_MJLAB_IO.controlHz, G1_TIMESTEP)) {
    const work = brainWork(mlp, G1_MJLAB_IO.controlHz, G1_TIMESTEP);
    lines.push(`  Doesn't fit: ${TOO_MUCH_WORK}`);
    lines.push(`  At ${G1_MJLAB_IO.controlHz} thoughts a second it needs ${(work / 1e6).toFixed(1)} million calculations per second of robot time; the most we run is ${MAX_BRAIN_WORK_PER_SECOND / 1e6} million.`);
    return { upright: false, lines: lines.map(printable) };
  }
  let upright = true;
  for (const [label, forward] of [["  Standing still", 0], ["  Walking forward", 1]] as const) {
    const r = trialOnHumanoid(mj, mlp, { forward, turn: 0 }, seconds);
    if (!r.ok) {
      lines.push(`  Doesn't fit the G1's inputs and outputs: ${r.errors.join(" ")}`);
      upright = false;
      break;
    }
    lines.push(trialLine(label, r.trial));
    if (r.trial.fellAt !== null || r.trial.instabilities || r.trial.error || r.trial.seconds < seconds - 1e-9) upright = false;
    // Told to walk, it must get somewhere: at least the walkway's finish line.
    if (forward > 0 && r.trial.finishedAt === null) upright = false;
  }
  lines.push(
    upright
      ? "  Kept the humanoid up in both, and walked it over the walkway's finish line. Next: check its model card's input order matches (src/robot/humanoid.ts, G1_MJLAB_IO) and its license."
      : `  If this is an mjlab G1 velocity policy, compare its model card's inputs with G1_MJLAB_IO (src/robot/humanoid.ts): ${G1_MJLAB_IO.observation.map((o) => `${o.source} ×${o.size}`).join(", ")}.`,
  );
  return { upright, lines: lines.map(printable) };
}
