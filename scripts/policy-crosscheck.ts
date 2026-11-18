/**
 * Re-runs the A4 golden rollouts (tests/policy/golden.json) in whatever
 * JavaScript engine runs this file, and prints whether every trace hash
 * matches. Useful on engines the e2e can't reach, e.g. JavaScriptCore
 * (Safari's engine) through Bun:
 *
 *   bun scripts/policy-crosscheck.ts
 *
 * Exits 1 on any mismatch.
 */
import { readFileSync } from "node:fs";
import { LINE_TRACK } from "../src/envs/line";
import { loadEngine } from "../src/physics/engine";
import { loadPolicyWeights } from "../src/policy/load";
import { forward } from "../src/policy/mlp";
import { rollout } from "../src/policy/rollout";
import { templateSpec } from "../src/robot/templates";
import { FIXTURE_IO, GOLDEN_INPUTS } from "../tests/policy/fixture";
import { bits, ROLLOUT } from "../tests/policy/golden";

const root = new URL("../", import.meta.url);
const golden = JSON.parse(readFileSync(new URL("tests/policy/golden.json", root), "utf8"));
const engine = typeof (globalThis as { Bun?: unknown }).Bun !== "undefined" ? "Bun (JavaScriptCore)" : `Node ${process.version} (V8)`;
let bad = 0;
const mj = await loadEngine();
for (const [file, format] of [["fixture.safetensors", "safetensors"], ["fixture.onnx", "onnx"]] as const) {
  const r = loadPolicyWeights(new Uint8Array(readFileSync(new URL(`tests/fixtures/policies/${file}`, root))), format);
  if (!r.ok) throw new Error(r.error);
  GOLDEN_INPUTS.forEach((x, i) => {
    const same = JSON.stringify(Array.from(forward(r.mlp, x), bits)) === JSON.stringify(golden.outputs[i]);
    if (!same) bad++;
    console.log(`${file} outputs ${i}: ${same ? "same" : "DIFFERENT"}`);
  });
  for (const g of golden.rollouts) {
    const out = rollout(mj, { spec: templateSpec(ROLLOUT.template), env: LINE_TRACK, mlp: r.mlp, io: FIXTURE_IO, seed: g.seed, seconds: ROLLOUT.seconds, stopWhenDone: false });
    const hash = out.ok ? out.result.traceHash : out.errors.join(" ");
    if (hash !== g.traceHash) bad++;
    console.log(`${file} seed ${g.seed}: ${hash === g.traceHash ? "same" : "DIFFERENT"} ${hash}`);
  }
}
console.log(`${engine}: ${bad === 0 ? "every output and trace hash matches Node's golden data" : `${bad} mismatches`}`);
process.exit(bad === 0 ? 0 : 1);
