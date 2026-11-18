#!/usr/bin/env node
/**
 * Writes the A4 fixture policy (tests/fixtures/policies/) and its golden
 * data (tests/policy/golden.json):
 *
 *   node scripts/policy-fixtures.mjs
 *
 * Both are PROTECTED test data (see CLAUDE.md): regenerate only for an
 * intended change to the runner (and bump POLICY_RUNNER with it), in its
 * own commit, and explain why in the PR.
 */
import { writeFileSync } from "node:fs";
import { runnerImport } from "vite";

const { module: lib } = await runnerImport("/scripts/policy-fixtures-lib.ts");
const out = await lib.generate();
const dir = new URL("../tests/fixtures/policies/", import.meta.url);
writeFileSync(new URL("fixture.safetensors", dir), out.safetensors);
writeFileSync(new URL("fixture.onnx", dir), out.onnx);
writeFileSync(new URL("fixture.io.json", dir), JSON.stringify(out.io, null, 1) + "\n");
const g = out.golden;
const lines = [
  "{",
  ` "activations": {\n${Object.entries(g.activations).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n },`,
  ` "outputs": [\n${g.outputs.map((o) => `  ${JSON.stringify(o)}`).join(",\n")}\n ],`,
  ` "rollouts": [\n${g.rollouts.map((r) => `  ${JSON.stringify(r)}`).join(",\n")}\n ]`,
  "}",
];
const text = lines.join("\n") + "\n";
JSON.parse(text);
writeFileSync(new URL("../tests/policy/golden.json", import.meta.url), text);
console.log("wrote tests/fixtures/policies/fixture.{safetensors,onnx,io.json} and tests/policy/golden.json");
for (const r of g.rollouts) console.log(`seed ${r.seed}: ${r.traceHash} (${r.steps} steps)`);
process.exit(0);
