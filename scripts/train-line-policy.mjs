#!/usr/bin/env node
/**
 * A5: train the Sensor bot to follow the line track, and measure its claim.
 *
 *   node scripts/train-line-policy.mjs                 # train (seed 5) into out/line-follower/
 *   node scripts/train-line-policy.mjs --seed 7 --generations 80 --out /tmp/lf
 *   node scripts/train-line-policy.mjs --write-fixture # train into tests/fixtures/policies/line-follower/ (protected)
 *   node scripts/train-line-policy.mjs --check         # re-run the checked-in weights; exit 1 unless the claim reproduces exactly
 *   node scripts/train-line-policy.mjs --policy-ref <hf-user>/<repo> <commit>
 *                                                      # print the recipe's policy reference for the uploaded file
 *
 * The checked-in files are PROTECTED test data (see CLAUDE.md): retrain
 * only for an intended change, in its own commit, and explain why in the PR.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const FIXTURE_DIR = join(root, "tests/fixtures/policies/line-follower");
const { module: lib } = await runnerImport("/scripts/line-policy-lib.ts");

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback;
};
const json = (x) => JSON.stringify(x, null, 1) + "\n";

if (flag("--check")) {
  const dir = resolve(opt("--dir", FIXTURE_DIR));
  const weights = new Uint8Array(readFileSync(join(dir, lib.FILES.weights)));
  const io = JSON.parse(readFileSync(join(dir, lib.FILES.io), "utf8"));
  const claimed = JSON.parse(readFileSync(join(dir, lib.FILES.claim), "utf8"));
  const { run, claim } = await lib.evaluate(weights, io, claimed.seeds);
  for (const r of run.runs) console.log(`seed ${r.seed}: ${r.lap} in ${r.time.toFixed(3)} s, ${r.traceHash}`);
  const same = claim.score === claimed.score && claim.traceHash === claimed.traceHash && JSON.stringify(claim.engine) === JSON.stringify(claimed.engine);
  console.log(`claimed:  score ${claimed.score}  trace ${claimed.traceHash}`);
  console.log(`measured: score ${claim.score}  trace ${claim.traceHash}`);
  console.log(same ? "check: the claim reproduces exactly" : "check: MISMATCH");
  process.exit(same ? 0 : 1);
}

if (flag("--policy-ref")) {
  const i = args.indexOf("--policy-ref");
  const repo = args[i + 1];
  const rev = args[i + 2];
  if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo) || !rev || !/^[0-9a-f]{40}$/.test(rev)) {
    console.error("usage: --policy-ref <hf-user>/<repo> <full 40-character commit hash>");
    process.exit(2);
  }
  const weights = new Uint8Array(readFileSync(join(FIXTURE_DIR, lib.FILES.weights)));
  const ref = lib.policyRef(weights, `https://huggingface.co/${repo}/resolve/${rev}/${lib.FILES.weights}`);
  process.stdout.write(json(ref));
  process.exit(0);
}

const config = {
  ...lib.DEFAULT_CONFIG,
  seed: Number(opt("--seed", lib.DEFAULT_CONFIG.seed)),
  generations: Number(opt("--generations", lib.DEFAULT_CONFIG.generations)),
};
if (flag("--write-fixture") && args.includes("--out")) {
  console.error("use either --write-fixture or --out, not both");
  process.exit(2);
}
const out = flag("--write-fixture") ? FIXTURE_DIR : resolve(opt("--out", join(root, "out/line-follower")));
console.log(`training: seed ${config.seed}, ${config.generations} generations, ${lib.parameters()} weights`);
const trained = await lib.train(config, (line) => console.log(line));
const weights = lib.writeWeights(trained.mlp, config);
const { run, claim } = await lib.evaluate(weights);
for (const r of run.runs) console.log(`seed ${r.seed}: ${r.lap} in ${r.time.toFixed(3)} s`);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, lib.FILES.weights), weights);
writeFileSync(join(out, lib.FILES.io), json(lib.IO));
writeFileSync(join(out, lib.FILES.claim), json(claim));
writeFileSync(join(out, "README.md"), lib.modelCard(weights, claim, config, trained.seconds));
console.log(`trained in ${trained.seconds.toFixed(0)} s; average lap ${claim.score.toFixed(3)} s; trace ${claim.traceHash}`);
console.log(`wrote ${out}`);
process.exit(0);
